import { CREDIT_PACKS, PLANS } from "@/lib/pricing";
import type { PlanId } from "@/lib/types";
import { applyPlanUpgrade, grantCredits } from "./database";

/**
 * Forge3D Billing & Stripe Gateway (Server-Only)
 * ============================================================================
 * Central place to plug in Stripe for subscription upgrades & credit packs.
 *
 * Env vars:
 *   - STRIPE_SECRET_KEY
 *   - STRIPE_WEBHOOK_SECRET
 *   - STRIPE_PRICE_CREATOR_MONTHLY / STRIPE_PRICE_CREATOR_YEARLY
 *   - STRIPE_PRICE_PRO_MONTHLY / STRIPE_PRICE_PRO_YEARLY
 *   - STRIPE_PRICE_PACK_500 / STRIPE_PRICE_PACK_2000 / STRIPE_PRICE_PACK_10000
 */

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";

export function getBillingHealth() {
  return {
    stripeConfigured: STRIPE_SECRET_KEY.length > 0,
    webhookSet: STRIPE_WEBHOOK_SECRET.length > 0,
  };
}

export interface CheckoutRequest {
  kind: "plan" | "pack";
  planId?: PlanId;
  billingCycle?: "monthly" | "yearly";
  packId?: "pack_500" | "pack_2000" | "pack_10000";
  returnUrl: string;
}

export async function createCheckoutSession(req: CheckoutRequest) {
  if (STRIPE_SECRET_KEY) {
    // =======================================================================
    // TODO [STRIPE CHECKOUT]:
    // Install `stripe` (`npm i stripe`) or call Stripe REST API directly:
    //   POST https://api.stripe.com/v1/checkout/sessions
    // Map req.planId / req.packId to your STRIPE_PRICE_* env vars, pass
    // success_url & cancel_url, and return `{ mode: "stripe", checkoutUrl }`.
    // =======================================================================
  }

  // Instant sandbox checkout fallback when STRIPE_SECRET_KEY is not set yet
  if (req.kind === "plan" && req.planId) {
    const plan = PLANS.find((p) => p.id === req.planId);
    if (!plan) throw new Error("Unknown subscription plan.");
    const account = await applyPlanUpgrade(
      plan.id,
      req.billingCycle ?? "monthly"
    );
    return {
      mode: "sandbox" as const,
      completed: true,
      message: `Switched to ${plan.name} plan and added ${plan.monthlyCredits.toLocaleString()} credits.`,
      account,
    };
  }

  if (req.kind === "pack" && req.packId) {
    const pack = CREDIT_PACKS.find((p) => p.id === req.packId);
    if (!pack) throw new Error("Unknown credit pack.");
    const account = await grantCredits(
      pack.credits,
      `Purchased ${pack.name} (+${pack.credits.toLocaleString()} credits)`
    );
    return {
      mode: "sandbox" as const,
      completed: true,
      message: `Added ${pack.credits.toLocaleString()} permanent credits from ${pack.name}.`,
      account,
    };
  }

  throw new Error("Invalid checkout request.");
}
