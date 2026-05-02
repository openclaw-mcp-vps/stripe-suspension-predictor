import Link from "next/link";

type SuccessPageProps = {
  searchParams: Promise<{ session_id?: string }>;
};

export default async function PurchaseSuccessPage({ searchParams }: SuccessPageProps) {
  const params = await searchParams;
  const sessionId = params.session_id ?? "";

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-emerald-800/70 bg-emerald-950/30 p-8">
        <h1 className="text-2xl font-semibold text-emerald-200">Payment received</h1>
        <p className="mt-3 text-sm text-slate-200">
          Your checkout completed. Paste this session ID into the unlock form on the homepage to enable dashboard access.
        </p>
        <code className="mt-4 block rounded-md border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200">
          {sessionId || "Session ID missing. Update your Stripe success URL to include ?session_id={CHECKOUT_SESSION_ID}."}
        </code>
        <Link
          href="/"
          className="mt-6 inline-flex rounded-md bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-cyan-300"
        >
          Return to homepage
        </Link>
      </div>
    </main>
  );
}
