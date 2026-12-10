import { NextRequest, NextResponse } from "next/server";
import {
  authenticateWithEmail,
  clearSessionCookie,
  createSessionCookie,
  getOAuthAuthorizeUrl,
} from "@/lib/services/auth";
import {
  getOrCreateAccount,
  syncAccountWithSession,
  updateAccountProfile,
} from "@/lib/services/database";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const oauth = request.nextUrl.searchParams.get("oauth");
  if (oauth === "google" || oauth === "github") {
    const origin = request.nextUrl.origin;
    const url = getOAuthAuthorizeUrl(oauth, origin);
    if (!url) {
      return NextResponse.json(
        {
          configured: false,
          message: `${oauth.toUpperCase()} OAuth client env vars are not set yet. Use email sign-in or configure them in .env.local.`,
        },
        { status: 501 }
      );
    }
    return NextResponse.json({ configured: true, url });
  }

  const account = await getOrCreateAccount();
  return NextResponse.json(
    { account },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  let body: {
    action?: "signin" | "signup" | "signout" | "update_profile";
    email?: string;
    name?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.action === "signout") {
    await clearSessionCookie();
    const guest = await syncAccountWithSession({
      userId: "guest_local",
      name: "Guest Creator",
      email: "guest@forge3d.local",
      isGuest: true,
    });
    return NextResponse.json({ account: guest });
  }

  if (body.action === "update_profile") {
    const account = await updateAccountProfile({ name: body.name });
    return NextResponse.json({ account });
  }

  const email = (body.email ?? "").trim();
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 422 }
    );
  }

  const session = await authenticateWithEmail({
    email,
    name: body.name,
    mode: body.action === "signup" ? "signup" : "signin",
  });

  await createSessionCookie(session);
  const account = await syncAccountWithSession(session);
  return NextResponse.json({ account });
}
