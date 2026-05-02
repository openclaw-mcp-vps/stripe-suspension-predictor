import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAlerts, sendRiskAlertEmail } from "@/lib/alert-system";
import { fetchPayPalTransactionSnapshot } from "@/lib/paypal-client";
import {
  analyzeRiskPayloadSchema,
  buildRiskAssessment,
  type AnalyzeRiskPayload,
  type RiskAssessment
} from "@/lib/risk-analyzer";
import { fetchStripeBalanceSnapshot } from "@/lib/stripe-client";

const liveBaseSchema = {
  companyName: z.string().min(2),
  monthlyVolume: z.number().nonnegative(),
  avgTicketSize: z.number().positive().optional(),
  newCustomerRate: z.number().min(0).max(1).optional(),
  topCountryConcentration: z.number().min(0).max(1).optional(),
  failedPaymentRate: z.number().min(0).max(1).optional()
};

const liveStripeSchema = z.object({
  provider: z.literal("stripe"),
  ...liveBaseSchema
});

const livePayPalSchema = z.object({
  provider: z.literal("paypal"),
  ...liveBaseSchema
});

const liveSyncSchema = z.discriminatedUnion("provider", [liveStripeSchema, livePayPalSchema]);

const requestSchema = z
  .object({
    notify: z.boolean().optional().default(false),
    payload: analyzeRiskPayloadSchema.optional(),
    liveSync: liveSyncSchema.optional()
  })
  .refine((value) => value.payload || value.liveSync, {
    message: "Request must include either payload or liveSync"
  });

type LiveSyncInput = z.infer<typeof liveSyncSchema>;
type AnalyzerTransaction = AnalyzeRiskPayload["transactions"][number];

function buildPayloadFromTransactions(params: {
  processor: "stripe" | "paypal";
  companyName: string;
  monthlyVolume: number;
  transactions: AnalyzerTransaction[];
  overrides: Pick<LiveSyncInput, "avgTicketSize" | "newCustomerRate" | "topCountryConcentration" | "failedPaymentRate">;
}) {
  const now = Date.now();
  const day30 = 30 * 24 * 60 * 60 * 1000;
  const day90 = 90 * 24 * 60 * 60 * 1000;

  const transactions = params.transactions;

  if (transactions.length < 10) {
    throw new Error(`Not enough ${params.processor} transaction history. Provide at least 10 records for analysis.`);
  }

  const txCount = transactions.length;
  const disputeCount30d = transactions.filter(
    (txn) => txn.status === "disputed" && now - new Date(txn.createdAt).getTime() <= day30
  ).length;
  const refundCount30d = transactions.filter(
    (txn) => txn.status === "refunded" && now - new Date(txn.createdAt).getTime() <= day30
  ).length;
  const chargebackCount90d = transactions.filter(
    (txn) => txn.status === "disputed" && now - new Date(txn.createdAt).getTime() <= day90
  ).length;

  const successfulAmounts = transactions.filter((txn) => txn.status === "succeeded").map((txn) => txn.amount);
  const avgTicketSize =
    params.overrides.avgTicketSize ??
    (successfulAmounts.length
      ? successfulAmounts.reduce((sum, amount) => sum + amount, 0) / successfulAmounts.length
      : 1);

  const failedPaymentRate =
    params.overrides.failedPaymentRate ?? transactions.filter((txn) => txn.status === "failed").length / txCount;

  const countries = transactions.map((txn) => txn.customerCountry).filter(Boolean) as string[];
  const counts = countries.reduce<Record<string, number>>((acc, country) => {
    acc[country] = (acc[country] ?? 0) + 1;
    return acc;
  }, {});
  const topCountryCount = Math.max(...Object.values(counts), 1);
  const topCountryConcentration =
    params.overrides.topCountryConcentration ?? (countries.length === 0 ? 0.5 : topCountryCount / countries.length);

  const uniqueCustomerProxy = new Set(transactions.map((txn) => txn.id.slice(0, 14))).size;
  const newCustomerRate = params.overrides.newCustomerRate ?? Math.min(1, uniqueCustomerProxy / txCount);

  return {
    processor: params.processor,
    companyName: params.companyName,
    monthlyVolume: params.monthlyVolume,
    transactions,
    disputeCount30d,
    refundCount30d,
    chargebackCount90d,
    avgTicketSize,
    newCustomerRate,
    topCountryConcentration,
    failedPaymentRate
  } satisfies AnalyzeRiskPayload;
}

function mapStripeTransactions(snapshot: Awaited<ReturnType<typeof fetchStripeBalanceSnapshot>>): AnalyzerTransaction[] {
  return snapshot.charges.data.map((charge) => {
    const createdAt = new Date(charge.created * 1000).toISOString();
    let status: AnalyzerTransaction["status"];

    if (charge.disputed) {
      status = "disputed";
    } else if (charge.refunded || charge.amount_refunded > 0) {
      status = "refunded";
    } else if (charge.status === "succeeded") {
      status = "succeeded";
    } else {
      status = "failed";
    }

    return {
      id: charge.id,
      amount: charge.amount / 100,
      currency: charge.currency,
      status,
      createdAt,
      customerCountry: charge.billing_details?.address?.country ?? undefined,
      paymentMethod: charge.payment_method_details?.type ?? undefined
    };
  });
}

function mapPayPalTransactions(snapshot: Awaited<ReturnType<typeof fetchPayPalTransactionSnapshot>>): AnalyzerTransaction[] {
  return snapshot.transactions.map((txn) => ({
    id: txn.id,
    amount: txn.amount,
    currency: txn.currency,
    status: txn.status,
    createdAt: txn.createdAt,
    customerCountry: txn.customerCountry,
    paymentMethod: txn.paymentMethod
  }));
}

async function buildAssessment(requestBody: z.infer<typeof requestSchema>) {
  let payload: AnalyzeRiskPayload;

  if (requestBody.payload) {
    payload = requestBody.payload;
  } else if (requestBody.liveSync?.provider === "stripe") {
    const snapshot = await fetchStripeBalanceSnapshot();
    payload = buildPayloadFromTransactions({
      processor: "stripe",
      companyName: requestBody.liveSync.companyName,
      monthlyVolume: requestBody.liveSync.monthlyVolume,
      transactions: mapStripeTransactions(snapshot),
      overrides: requestBody.liveSync
    });
  } else if (requestBody.liveSync?.provider === "paypal") {
    const snapshot = await fetchPayPalTransactionSnapshot();
    payload = buildPayloadFromTransactions({
      processor: "paypal",
      companyName: requestBody.liveSync.companyName,
      monthlyVolume: requestBody.liveSync.monthlyVolume,
      transactions: mapPayPalTransactions(snapshot),
      overrides: requestBody.liveSync
    });
  } else {
    throw new Error("Unsupported live sync provider");
  }

  const assessment = buildRiskAssessment(payload);
  const alerts = buildAlerts(assessment);

  return { payload, assessment, alerts };
}

async function maybeSendEmail(params: {
  notify: boolean;
  payload: AnalyzeRiskPayload;
  assessment: RiskAssessment;
  alerts: ReturnType<typeof buildAlerts>;
}) {
  if (!params.notify || !params.alerts.some((alert) => alert.level !== "info")) {
    return "skipped" as const;
  }

  try {
    const result = await sendRiskAlertEmail({
      companyName: params.payload.companyName,
      assessment: params.assessment,
      alerts: params.alerts
    });
    return result.delivered ? ("delivered" as const) : ("skipped" as const);
  } catch {
    return "failed" as const;
  }
}

export async function POST(request: Request) {
  try {
    const requestBody = requestSchema.parse(await request.json());
    const { payload, assessment, alerts } = await buildAssessment(requestBody);

    const emailStatus = await maybeSendEmail({
      notify: requestBody.notify,
      payload,
      assessment,
      alerts
    });

    return NextResponse.json({
      ok: true,
      assessment,
      alerts,
      emailStatus,
      source: requestBody.liveSync?.provider ?? payload.processor
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Risk analysis failed";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
