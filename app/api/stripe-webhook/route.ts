import { NextResponse } from "next/server";
import { hasProcessedEvent, markEventProcessed, upsertAccessGrant } from "@/lib/database";
import { verifyStripeEvent } from "@/lib/stripe-client";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.text();

  try {
    const event = await verifyStripeEvent(body);

    if (await hasProcessedEvent(event.id)) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    if (event.type === "checkout.session.completed") {
      const checkoutSession = event.data.object;
      const email = checkoutSession.customer_details?.email;
      const sessionId = checkoutSession.id;

      if (email && sessionId) {
        await upsertAccessGrant({ email, sessionId });
      }
    }

    await markEventProcessed(event.id);
    return NextResponse.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook verification failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
