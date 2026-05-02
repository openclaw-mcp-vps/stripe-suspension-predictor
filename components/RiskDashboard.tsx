"use client";

import { useMemo, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { AlertsPanel } from "@/components/AlertsPanel";
import { MetricsChart } from "@/components/MetricsChart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { RiskAlert } from "@/lib/alert-system";

type AssessmentResponse = {
  ok: boolean;
  message?: string;
  emailStatus?: string;
  source?: string;
  alerts?: RiskAlert[];
  assessment?: {
    riskScore: number;
    riskBand: "low" | "moderate" | "high" | "critical";
    confidence: number;
    metrics: {
      disputeRate: number;
      refundRate: number;
      chargebackRate: number;
      volatilityIndex: number;
    };
    factors: Array<{ key: string; label: string; score: number; severity: "low" | "medium" | "high"; detail: string }>;
    recommendations: string[];
    chartData: Array<{ day: string; netVolume: number; refunds: number; disputes: number }>;
  };
};

type ExamplePoint = {
  amount: number;
  status: "succeeded" | "refunded" | "disputed" | "failed";
};

const DEMO_SERIES: ExamplePoint[] = [
  { amount: 129, status: "succeeded" },
  { amount: 349, status: "succeeded" },
  { amount: 79, status: "succeeded" },
  { amount: 499, status: "refunded" },
  { amount: 199, status: "succeeded" },
  { amount: 940, status: "disputed" },
  { amount: 88, status: "failed" },
  { amount: 238, status: "succeeded" },
  { amount: 167, status: "succeeded" },
  { amount: 740, status: "refunded" },
  { amount: 132, status: "succeeded" },
  { amount: 210, status: "succeeded" },
  { amount: 700, status: "disputed" },
  { amount: 108, status: "failed" },
  { amount: 119, status: "succeeded" },
  { amount: 1220, status: "refunded" },
  { amount: 265, status: "succeeded" },
  { amount: 390, status: "succeeded" },
  { amount: 112, status: "succeeded" },
  { amount: 255, status: "succeeded" }
];

function buildTransactionsFromDemo() {
  const now = new Date();
  return DEMO_SERIES.map((row, index) => {
    const timestamp = new Date(now);
    timestamp.setDate(now.getDate() - (DEMO_SERIES.length - index));

    return {
      id: `demo_${index + 1}`,
      amount: row.amount,
      currency: "usd",
      status: row.status,
      createdAt: timestamp.toISOString(),
      customerCountry: index % 2 === 0 ? "US" : "CA",
      paymentMethod: "card"
    };
  });
}

export function RiskDashboard() {
  const [companyName, setCompanyName] = useState("Atlas Digital Courses");
  const [processor, setProcessor] = useState<"stripe" | "paypal">("stripe");
  const [monthlyVolume, setMonthlyVolume] = useState(65000);
  const [avgTicketSize, setAvgTicketSize] = useState(325);
  const [newCustomerRate, setNewCustomerRate] = useState(0.68);
  const [topCountryConcentration, setTopCountryConcentration] = useState(0.74);
  const [failedPaymentRate, setFailedPaymentRate] = useState(0.14);
  const [notify, setNotify] = useState(false);
  const [useLiveApiSync, setUseLiveApiSync] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AssessmentResponse | null>(null);

  const transactions = useMemo(() => buildTransactionsFromDemo(), []);

  const derived = useMemo(() => {
    const disputes = transactions.filter((txn) => txn.status === "disputed").length;
    const refunds = transactions.filter((txn) => txn.status === "refunded").length;
    const chargebacks = Math.max(1, Math.floor(disputes * 0.6));
    return { disputes, refunds, chargebacks };
  }, [transactions]);

  async function runAnalysis() {
    setLoading(true);
    setResult(null);

    const payload = {
      processor,
      companyName,
      monthlyVolume,
      transactions,
      disputeCount30d: derived.disputes,
      refundCount30d: derived.refunds,
      chargebackCount90d: derived.chargebacks,
      avgTicketSize,
      newCustomerRate,
      topCountryConcentration,
      failedPaymentRate
    };

    const requestBody =
      useLiveApiSync
        ? {
            notify,
            liveSync: {
              provider: processor,
              companyName,
              monthlyVolume,
              avgTicketSize,
              newCustomerRate,
              topCountryConcentration,
              failedPaymentRate
            }
          }
        : {
            notify,
            payload
          };

    try {
      const response = await fetch("/api/analyze-risk", {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify(requestBody)
      });

      const json = (await response.json()) as AssessmentResponse;
      setResult(json);
    } catch {
      setResult({ ok: false, message: "Unable to connect to risk analysis API." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <Card>
        <CardHeader>
          <CardTitle>Processor Risk Workbench</CardTitle>
          <CardDescription>
            Simulates current transaction behavior and scores account suspension risk using dispute, refund, and volatility signals.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span className="text-slate-300">Company</span>
              <Input value={companyName} onChange={(event) => setCompanyName(event.target.value)} />
            </label>
            <label className="space-y-2 text-sm">
              <span className="text-slate-300">Processor</span>
              <select
                className="h-10 w-full rounded-md border border-slate-700 bg-slate-950 px-3 text-sm"
                value={processor}
                onChange={(event) => setProcessor(event.target.value as "stripe" | "paypal")}
              >
                <option value="stripe">Stripe</option>
                <option value="paypal">PayPal</option>
              </select>
            </label>
            <label className="space-y-2 text-sm">
              <span className="text-slate-300">Monthly Volume (USD)</span>
              <Input
                type="number"
                min={0}
                value={monthlyVolume}
                onChange={(event) => setMonthlyVolume(Number(event.target.value || 0))}
              />
            </label>
            <label className="space-y-2 text-sm">
              <span className="text-slate-300">Average Ticket Size</span>
              <Input
                type="number"
                min={1}
                value={avgTicketSize}
                onChange={(event) => setAvgTicketSize(Number(event.target.value || 0))}
              />
            </label>
            <label className="space-y-2 text-sm">
              <span className="text-slate-300">New Customer Rate</span>
              <Input
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={newCustomerRate}
                onChange={(event) => setNewCustomerRate(Number(event.target.value || 0))}
              />
            </label>
            <label className="space-y-2 text-sm">
              <span className="text-slate-300">Top Country Concentration</span>
              <Input
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={topCountryConcentration}
                onChange={(event) => setTopCountryConcentration(Number(event.target.value || 0))}
              />
            </label>
            <label className="space-y-2 text-sm">
              <span className="text-slate-300">Failed Payment Rate</span>
              <Input
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={failedPaymentRate}
                onChange={(event) => setFailedPaymentRate(Number(event.target.value || 0))}
              />
            </label>
            <label className="mt-7 flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={notify}
                onChange={(event) => setNotify(event.target.checked)}
                className="h-4 w-4 rounded border border-slate-600 bg-slate-900"
              />
              Email alert when non-info signals appear
            </label>
            <label className="mt-7 flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={useLiveApiSync}
                onChange={(event) => setUseLiveApiSync(event.target.checked)}
                className="h-4 w-4 rounded border border-slate-600 bg-slate-900"
              />
              Use live {processor === "stripe" ? "Stripe" : "PayPal"} API data
            </label>
          </div>

          <div className="rounded-lg border border-slate-700 bg-slate-950/70 p-4">
            <h4 className="mb-2 text-sm font-semibold text-slate-200">Demo transaction set</h4>
            <p className="text-sm text-slate-400">
              {transactions.length} transactions with {derived.disputes} disputes, {derived.refunds} refunds, and {derived.chargebacks} chargeback-equivalent events in the trailing period.
            </p>
          </div>

          <Button onClick={runAnalysis} size="lg" disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-2 h-4 w-4" />}
            Analyze Suspension Risk
          </Button>

          {result?.ok === false ? (
            <p className="rounded-lg border border-red-900 bg-red-950/60 p-3 text-sm text-red-200">{result.message}</p>
          ) : null}

          {result?.ok && result.assessment ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-cyan-900/60 bg-cyan-950/20 p-4">
                <p className="text-xs uppercase tracking-wide text-cyan-200">Current risk profile</p>
                <p className="mt-2 text-3xl font-semibold">{result.assessment.riskScore}/100</p>
                <p className="mt-1 text-sm text-slate-300">
                  {result.assessment.riskBand.toUpperCase()} risk with {result.assessment.confidence}% confidence
                </p>
                <p className="mt-2 text-xs text-slate-400">Email status: {result.emailStatus}</p>
                <p className="mt-1 text-xs text-slate-400">Analysis source: {result.source ?? processor}</p>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {result.assessment.factors.map((factor) => (
                  <div key={factor.key} className="rounded-lg border border-slate-700 bg-slate-950/60 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{factor.label}</span>
                      <span className="text-sm text-slate-300">{factor.score}</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{factor.detail}</p>
                  </div>
                ))}
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">30-Day Activity Pattern</CardTitle>
                </CardHeader>
                <CardContent>
                  <MetricsChart data={result.assessment.chartData} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Recommended Actions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-slate-300">
                  {result.assessment.recommendations.map((item) => (
                    <p key={item}>• {item}</p>
                  ))}
                </CardContent>
              </Card>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Account Health Signals</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-300">
            <div className="flex items-center justify-between rounded-md bg-slate-950/70 p-3">
              <span>Dispute Rate</span>
              <span>{((derived.disputes / transactions.length) * 100).toFixed(2)}%</span>
            </div>
            <div className="flex items-center justify-between rounded-md bg-slate-950/70 p-3">
              <span>Refund Rate</span>
              <span>{((derived.refunds / transactions.length) * 100).toFixed(2)}%</span>
            </div>
            <div className="flex items-center justify-between rounded-md bg-slate-950/70 p-3">
              <span>Chargeback Index</span>
              <span>{derived.chargebacks}</span>
            </div>
            <div className="flex items-center justify-between rounded-md bg-slate-950/70 p-3">
              <span>Processor Volatility</span>
              <span>Tracked</span>
            </div>
          </CardContent>
        </Card>

        <AlertsPanel alerts={result?.alerts ?? []} />
      </div>
    </div>
  );
}
