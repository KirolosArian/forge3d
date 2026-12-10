import { NextRequest, NextResponse } from "next/server";
import { createCheckoutSession } from "@/lib/services/billing";
import type { PlanId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: {
    kind?: "plan" | "pack";
    planId?: PlanId;
    billingCycle?: "monthly" | "yearly";
    packId?: "pack_500" | "pack_2000" | "pack_10000";
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const result = await createCheckoutSession({
      kind: body.kind === "pack" ? "pack" : "plan",
      planId: body.planId,
      billingCycle: body.billingCycle,
      packId: body.packId,
      returnUrl: `${request.nextUrl.origin}/account`,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to start checkout.",
      },
      { status: 400 }
    );
  }
}
