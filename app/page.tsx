"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BadgeAlert, LineChart, ShieldCheck, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const FAQS = [
  {
    question: "How does this help before an account suspension happens?",
    answer:
      "The system scores early-warning patterns that usually appear weeks before enforcement: dispute acceleration, refund drift, unusual ticket-size volatility, and abrupt failed-payment spikes."
  },
  {
    question: "Can this be used for both Stripe and PayPal?",
    answer:
      "Yes. The dashboard supports both processors and applies risk thresholds tuned to card network compliance and processor policy behavior."
  },
  {
    question: "Do I need engineering work to start?",
    answer:
      "No code integration is required for first use. You can start with the built-in transaction profile and then connect webhook-driven updates as you scale."
  },
  {
    question: "What happens after I purchase?",
    answer:
      "Stripe checkout confirms payment, a webhook grants access, and you unlock your dashboard with your checkout session ID or purchase email."
  }
];

export default function HomePage() {
  const paymentLink = process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK ?? "";
  const [email, setEmail] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [unlockStatus, setUnlockStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const ctaEnabled = useMemo(() => paymentLink.startsWith("https://"), [paymentLink]);

  async function unlockDashboard() {
    setUnlocking(true);
    setUnlockStatus(null);

    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          email: email || undefined,
          sessionId: sessionId || undefined
        })
      });

      const data = (await response.json()) as { ok: boolean; message?: string };

      if (data.ok) {
        setUnlockStatus({ ok: true, message: "Access enabled. Opening dashboard..." });
        window.location.href = "/dashboard";
        return;
      }

      setUnlockStatus({ ok: false, message: data.message ?? "Unable to unlock access." });
    } catch {
      setUnlockStatus({ ok: false, message: "Network error while checking purchase access." });
    } finally {
      setUnlocking(false);
    }
  }

  return (
    <main>
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-cyan-700/60 bg-cyan-950/30 px-4 py-1 text-xs uppercase tracking-widest text-cyan-200">
              fintech-tools • $49/month
            </p>
            <h1 className="mt-6 text-4xl font-semibold leading-tight sm:text-5xl">
              Early warning system for payment processor account risks
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-slate-300">
              Stripe Suspension Predictor analyzes transaction patterns, dispute ratios, and account health signals before enforcement hits. Stop reacting to surprise freezes and start managing processor trust like a core KPI.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href={paymentLink}
                className={`inline-flex items-center rounded-lg px-5 py-3 text-sm font-semibold ${
                  ctaEnabled
                    ? "bg-cyan-400 text-slate-900 hover:bg-cyan-300"
                    : "cursor-not-allowed bg-slate-700 text-slate-300"
                }`}
                aria-disabled={!ctaEnabled}
              >
                Start for $49/mo
                <ArrowRight className="ml-2 h-4 w-4" />
              </a>
              <Link
                href="/dashboard"
                className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-semibold hover:bg-slate-800"
              >
                Open Dashboard
              </Link>
            </div>

            {!ctaEnabled ? (
              <p className="mt-3 text-sm text-amber-300">
                Set <code>NEXT_PUBLIC_STRIPE_PAYMENT_LINK</code> to your live hosted checkout URL.
              </p>
            ) : null}

            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-400">Dispute Control</p>
                <p className="mt-2 text-xl font-semibold">0.75%</p>
                <p className="text-sm text-slate-400">Critical alert threshold monitoring</p>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-400">Weekly Signals</p>
                <p className="mt-2 text-xl font-semibold">18+</p>
                <p className="text-sm text-slate-400">Risk indicators tracked continuously</p>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-400">Decision Speed</p>
                <p className="mt-2 text-xl font-semibold">&lt; 60s</p>
                <p className="text-sm text-slate-400">Instant scoring and action plan</p>
              </div>
            </div>
          </div>

          <Card className="border-cyan-900/60 bg-slate-900/80">
            <CardHeader>
              <CardTitle>Unlock Paid Access</CardTitle>
              <CardDescription>
                After checkout, use your purchase email or session ID to activate this browser for dashboard access.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="space-y-1 text-sm">
                <span className="text-slate-300">Purchase email</span>
                <Input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="founder@company.com"
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-slate-300">Checkout session ID</span>
                <Input
                  value={sessionId}
                  onChange={(event) => setSessionId(event.target.value)}
                  placeholder="cs_test_a1b2c3..."
                />
              </label>
              <Button onClick={unlockDashboard} className="w-full" disabled={unlocking}>
                {unlocking ? "Verifying purchase..." : "Unlock dashboard"}
              </Button>
              {unlockStatus ? (
                <p className={`text-sm ${unlockStatus.ok ? "text-emerald-300" : "text-red-300"}`}>{unlockStatus.message}</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="border-y border-slate-800 bg-slate-900/40 py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-3 lg:px-8">
          <Card>
            <CardHeader>
              <BadgeAlert className="h-5 w-5 text-red-300" />
              <CardTitle className="text-lg">The Real Problem</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-300">
              Founders learn about account risk too late: cash flow freezes, payouts held, and support queues with no timeline. HN threads keep repeating the same story.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <LineChart className="h-5 w-5 text-cyan-300" />
              <CardTitle className="text-lg">Our Solution</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-300">
              We score your processor exposure from transaction behavior and surface early risk inflections so you can act before compliance systems flag your account.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <ShieldCheck className="h-5 w-5 text-emerald-300" />
              <CardTitle className="text-lg">Outcome</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-300">
              You get a concrete weekly playbook for dispute prevention, refund control, and fraud pressure reduction that protects revenue continuity.
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-semibold">Pricing built for operators, not consultants</h2>
        <div className="mt-8 max-w-xl rounded-2xl border border-slate-700 bg-slate-900/60 p-8">
          <p className="text-sm uppercase tracking-wide text-slate-400">Growth Plan</p>
          <p className="mt-2 text-4xl font-semibold">$49<span className="text-lg text-slate-400">/month</span></p>
          <ul className="mt-6 space-y-3 text-sm text-slate-300">
            <li className="flex gap-2">
              <WalletCards className="mt-0.5 h-4 w-4 text-cyan-300" />
              Suspension risk score calibrated for Stripe and PayPal patterns
            </li>
            <li className="flex gap-2">
              <WalletCards className="mt-0.5 h-4 w-4 text-cyan-300" />
              Dispute/refund anomaly alerts with tactical response recommendations
            </li>
            <li className="flex gap-2">
              <WalletCards className="mt-0.5 h-4 w-4 text-cyan-300" />
              Paywalled dashboard with operational metrics and 30-day trend analysis
            </li>
          </ul>
          <a
            href={paymentLink}
            className={`mt-8 inline-flex w-full items-center justify-center rounded-lg px-4 py-3 text-sm font-semibold ${
              ctaEnabled
                ? "bg-cyan-400 text-slate-900 hover:bg-cyan-300"
                : "cursor-not-allowed bg-slate-700 text-slate-300"
            }`}
            aria-disabled={!ctaEnabled}
          >
            Buy access
          </a>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 pb-20 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-semibold">FAQ</h2>
        <div className="mt-6 space-y-4">
          {FAQS.map((faq) => (
            <details key={faq.question} className="rounded-xl border border-slate-700 bg-slate-900/50 p-5">
              <summary className="cursor-pointer text-base font-medium">{faq.question}</summary>
              <p className="mt-3 text-sm text-slate-300">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
