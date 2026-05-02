import Stripe from "stripe";
import { headers } from "next/headers";

let stripe: Stripe | null = null;

export function getStripeClient(): Stripe {
  if (stripe) {
    return stripe;
  }

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }

  stripe = new Stripe(key);
  return stripe;
}

export async function verifyStripeEvent(payload: string) {
  const signature = (await headers()).get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !secret) {
    throw new Error("Missing Stripe signature headers or STRIPE_WEBHOOK_SECRET");
  }

  return getStripeClient().webhooks.constructEvent(payload, signature, secret);
}

export async function fetchStripeBalanceSnapshot() {
  const client = getStripeClient();
  const [balance, disputes, charges] = await Promise.all([
    client.balance.retrieve(),
    client.disputes.list({ limit: 20 }),
    client.charges.list({ limit: 100 })
  ]);

  return {
    balance,
    disputes,
    charges
  };
}
