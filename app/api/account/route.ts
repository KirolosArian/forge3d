import { NextRequest, NextResponse } from "next/server";
import { getProviderStatus } from "@/lib/providers";
import { getServerAccount } from "@/lib/store";

export async function GET() {
  const providers = getProviderStatus();
  const account = getServerAccount();

  return NextResponse.json({
    authConfigured: providers.auth.configured,
    databaseConfigured: providers.database.configured,
    paymentsConfigured: providers.payments.configured,
    // Credits are strictly returned from server-side state, never stored in cookies.
    account,
  });
}

export async function POST(request: NextRequest) {
  const providers = getProviderStatus();

  if (!providers.auth.configured) {
    return NextResponse.json(
      {
        error:
          "Authentication provider is not configured. Add AUTH_SECRET (and OAuth provider credentials) in your environment variables.",
        authConfigured: false,
      },
      { status: 503 }
    );
  }

  // TODO: Wire Auth.js / custom session verification & Postgres user record lookup here.
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  return NextResponse.json(
    {
      error: `Auth handler ready for action "${body.action || "unknown"}". Connect your Auth provider callback to complete sign-in.`,
    },
    { status: 501 }
  );
}
