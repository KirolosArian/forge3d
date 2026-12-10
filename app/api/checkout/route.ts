import { NextRequest, NextResponse } from "next/server";
import { getProviderEnv, getProviderStatus } from "@/lib/providers";

export async function POST(request: NextRequest) {
  const providers = getProviderStatus();
  const env = getProviderEnv();

  // SECURITY INVARIANT: Without a payment key, checkout must NEVER grant credits or upgrades.
  if (!providers.payments.configured || !env.stripeSecretKey) {
    return NextResponse.json(
      {
        checkoutReady: false,
        granted: false,
        error:
          "Payments offline: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are not configured. No credits or upgrades were granted.",
      },
      { status: 503 }
    );
  }

  let body: { priceId?: string; mode?: "subscription" | "payment" };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid checkout request body." },
      { status: 400 }
    );
  }

  if (!body.priceId) {
    return NextResponse.json(
      { error: "A valid priceId is required to create a checkout session." },
      { status: 400 }
    );
  }

  // TODO: Create a verified Stripe Checkout Session using env.stripeSecretKey,
  // and fulfill credits/upgrades ONLY inside a verified Stripe webhook handler
  // after verifying the signature with env.stripeWebhookSecret.
  return NextResponse.json(
    {
      checkoutReady: true,
      granted: false,
      message:
        "Stripe secret key detected. Wire your Stripe Price IDs and webhook fulfillment handler to redirect to Checkout.",
    },
    { status: 501 }
  );
}
