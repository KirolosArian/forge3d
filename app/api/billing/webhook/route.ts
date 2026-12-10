import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Stripe Webhook Receiver
 * ============================================================================
 * TODO [STRIPE WEBHOOK]:
 * 1. Read raw body via `await request.text()`.
 * 2. Verify `stripe-signature` header against `process.env.STRIPE_WEBHOOK_SECRET`.
 * 3. Handle `checkout.session.completed` and `invoice.paid` to update your
 *    database plan & grant credits in `lib/services/database.ts`.
 */
export async function POST(request: NextRequest) {
  const sig = request.headers.get("stripe-signature");
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { received: false, message: "STRIPE_WEBHOOK_SECRET is not configured." },
      { status: 501 }
    );
  }

  if (!sig) {
    return NextResponse.json({ error: "Missing stripe-signature" }, { status: 400 });
  }

  return NextResponse.json({ received: true });
}
