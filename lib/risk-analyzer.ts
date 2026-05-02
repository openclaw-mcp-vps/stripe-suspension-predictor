import { z } from "zod";

export const transactionSchema = z.object({
  id: z.string(),
  amount: z.number(),
  currency: z.string().default("usd"),
  status: z.enum(["succeeded", "refunded", "disputed", "failed"]),
  createdAt: z.string(),
  customerCountry: z.string().optional(),
  paymentMethod: z.string().optional()
});

export const analyzeRiskPayloadSchema = z.object({
  processor: z.enum(["stripe", "paypal"]),
  companyName: z.string().min(2),
  monthlyVolume: z.number().nonnegative(),
  transactions: z.array(transactionSchema).min(10),
  disputeCount30d: z.number().int().nonnegative(),
  refundCount30d: z.number().int().nonnegative(),
  chargebackCount90d: z.number().int().nonnegative(),
  avgTicketSize: z.number().positive(),
  newCustomerRate: z.number().min(0).max(1),
  topCountryConcentration: z.number().min(0).max(1),
  failedPaymentRate: z.number().min(0).max(1)
});

export type AnalyzeRiskPayload = z.infer<typeof analyzeRiskPayloadSchema>;

export type RiskFactor = {
  key: string;
  label: string;
  score: number;
  severity: "low" | "medium" | "high";
  detail: string;
};

export type RiskAssessment = {
  riskScore: number;
  riskBand: "low" | "moderate" | "high" | "critical";
  confidence: number;
  factors: RiskFactor[];
  recommendations: string[];
  metrics: {
    disputeRate: number;
    refundRate: number;
    chargebackRate: number;
    volatilityIndex: number;
  };
  chartData: Array<{ day: string; netVolume: number; refunds: number; disputes: number }>;
};

function sigmoid(value: number) {
  return 1 / (1 + Math.exp(-value));
}

function severity(score: number): "low" | "medium" | "high" {
  if (score < 35) return "low";
  if (score < 70) return "medium";
  return "high";
}

export function buildRiskAssessment(payload: AnalyzeRiskPayload): RiskAssessment {
  const txCount = payload.transactions.length;
  const disputeRate = txCount === 0 ? 0 : payload.disputeCount30d / txCount;
  const refundRate = txCount === 0 ? 0 : payload.refundCount30d / txCount;
  const chargebackRate = txCount === 0 ? 0 : payload.chargebackCount90d / txCount;

  const amounts = payload.transactions.map((txn) => txn.amount);
  const avg = amounts.reduce((sum, amount) => sum + amount, 0) / txCount;
  const variance =
    amounts.reduce((sum, amount) => sum + Math.pow(amount - avg, 2), 0) / Math.max(txCount - 1, 1);
  const volatilityIndex = Math.min(1, Math.sqrt(variance) / Math.max(avg, 1));

  const weightedSignal =
    disputeRate * 3.4 +
    refundRate * 2.2 +
    chargebackRate * 3.8 +
    payload.failedPaymentRate * 1.5 +
    payload.newCustomerRate * 1.2 +
    payload.topCountryConcentration * 1.1 +
    volatilityIndex * 1.5;

  const riskScore = Math.min(100, Math.max(0, Math.round(sigmoid(weightedSignal * 3.2 - 2.1) * 100)));

  const factors: RiskFactor[] = [
    {
      key: "dispute-rate",
      label: "Dispute Velocity",
      score: Math.min(100, Math.round((disputeRate / 0.0075) * 100)),
      severity: severity((disputeRate / 0.0075) * 100),
      detail: `${(disputeRate * 100).toFixed(2)}% of recent transactions are disputed. Card processors typically intervene above 0.75%.`
    },
    {
      key: "refund-rate",
      label: "Refund Pressure",
      score: Math.min(100, Math.round((refundRate / 0.08) * 100)),
      severity: severity((refundRate / 0.08) * 100),
      detail: `${(refundRate * 100).toFixed(2)}% refund rate in the last 30 days. Sustained refund pressure reduces processor trust.`
    },
    {
      key: "chargeback-history",
      label: "Chargeback History",
      score: Math.min(100, Math.round((chargebackRate / 0.015) * 100)),
      severity: severity((chargebackRate / 0.015) * 100),
      detail: `${payload.chargebackCount90d} chargebacks over 90 days indicates elevated enforcement risk during audit cycles.`
    },
    {
      key: "customer-mix",
      label: "Customer Concentration",
      score: Math.min(100, Math.round((payload.newCustomerRate * 0.6 + payload.topCountryConcentration * 0.4) * 100)),
      severity: severity((payload.newCustomerRate * 0.6 + payload.topCountryConcentration * 0.4) * 100),
      detail: `${(payload.newCustomerRate * 100).toFixed(0)}% new-customer mix and ${(payload.topCountryConcentration * 100).toFixed(0)}% country concentration can trigger fraud review.`
    },
    {
      key: "payment-failures",
      label: "Failed Payment Drift",
      score: Math.min(100, Math.round((payload.failedPaymentRate / 0.12) * 100)),
      severity: severity((payload.failedPaymentRate / 0.12) * 100),
      detail: `${(payload.failedPaymentRate * 100).toFixed(1)}% failed payment rate indicates card testing or checkout quality issues.`
    }
  ];

  const recommendations = [
    disputeRate > 0.0075
      ? "Escalate support outreach within 24 hours for every high-ticket complaint and preempt disputes with manual refunds."
      : "Keep current dispute runbook active and continue weekly dispute reason audits.",
    refundRate > 0.08
      ? "Tighten product expectation setting on checkout and confirmation emails to reduce avoidable refunds."
      : "Maintain refund SLA under 8 hours to avoid chargeback conversion.",
    payload.topCountryConcentration > 0.7
      ? "Add stepped verification for high-risk geographies and diversify acquisition channels across regions."
      : "Geographic concentration is stable; continue monitoring by campaign.",
    payload.failedPaymentRate > 0.12
      ? "Add bot-detection and velocity limits to checkout to mitigate card-testing bursts."
      : "Payment failure baseline is healthy; monitor for abrupt weekly drift.",
    "Publish a monthly processor-risk report to document mitigation activity before any compliance inquiry."
  ];

  const chartData = payload.transactions
    .slice(-30)
    .map((txn) => {
      const day = txn.createdAt.slice(5, 10);
      return {
        day,
        netVolume: txn.status === "failed" ? 0 : txn.amount,
        refunds: txn.status === "refunded" ? txn.amount : 0,
        disputes: txn.status === "disputed" ? txn.amount : 0
      };
    })
    .reduce<Array<{ day: string; netVolume: number; refunds: number; disputes: number }>>((acc, row) => {
      const existing = acc.find((item) => item.day === row.day);
      if (!existing) {
        acc.push({ ...row });
        return acc;
      }

      existing.netVolume += row.netVolume;
      existing.refunds += row.refunds;
      existing.disputes += row.disputes;
      return acc;
    }, []);

  const riskBand: RiskAssessment["riskBand"] =
    riskScore >= 80 ? "critical" : riskScore >= 60 ? "high" : riskScore >= 35 ? "moderate" : "low";

  const confidence = Math.min(97, Math.max(62, Math.round(70 + txCount / 3 - volatilityIndex * 10)));

  return {
    riskScore,
    riskBand,
    confidence,
    factors,
    recommendations,
    metrics: {
      disputeRate,
      refundRate,
      chargebackRate,
      volatilityIndex
    },
    chartData
  };
}
