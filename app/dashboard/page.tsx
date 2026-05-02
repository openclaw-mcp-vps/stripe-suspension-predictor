import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RiskDashboard } from "@/components/RiskDashboard";
import { isValidAccessToken } from "@/lib/database";

export default async function DashboardPage() {
  const token = (await cookies()).get("risk_access")?.value;

  if (!token || !(await isValidAccessToken(token))) {
    redirect("/?access=required");
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Suspension Risk Dashboard</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-300">
            Monitor dispute velocity, refund pressure, and volatility before Stripe or PayPal enforcement impacts your revenue.
          </p>
        </div>
        <Link
          href="/"
          className="rounded-md border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-800"
        >
          Back to Overview
        </Link>
      </header>
      <RiskDashboard />
    </main>
  );
}
