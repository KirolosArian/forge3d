import crypto from "crypto";
import { cookies } from "next/headers";

/**
 * Forge3D Authentication Service (Server-Only)
 * ============================================================================
 * Central place to connect your authentication provider (Auth.js, Clerk,
 * Supabase Auth, or direct Google/GitHub OAuth).
 *
 * Env vars:
 *   - AUTH_SECRET          : Random 32+ byte secret for signing session cookies
 *   - GOOGLE_CLIENT_ID     : Optional Google OAuth client ID
 *   - GOOGLE_CLIENT_SECRET : Optional Google OAuth secret
 *   - GITHUB_CLIENT_ID     : Optional GitHub OAuth client ID
 *   - GITHUB_CLIENT_SECRET : Optional GitHub OAuth secret
 */

const AUTH_SECRET =
  process.env.AUTH_SECRET?.trim() || "forge3d-dev-fallback-secret-change-in-prod";
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID?.trim() ?? "";

export const SESSION_COOKIE_NAME = "forge3d_session";

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  isGuest: boolean;
  issuedAt: number;
}

export function getAuthConfigStatus() {
  return {
    secretSet: Boolean(process.env.AUTH_SECRET?.trim()),
    googleOAuth: GOOGLE_CLIENT_ID.length > 0,
    githubOAuth: GITHUB_CLIENT_ID.length > 0,
  };
}

export function signPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySignedPayload<T>(token: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(encoded)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export async function getCurrentSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  return verifySignedPayload<SessionPayload>(raw);
}

export async function createSessionCookie(session: SessionPayload) {
  const store = await cookies();
  const token = signPayload(session);
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

/**
 * Verify email + password credentials or OAuth callback code.
 * TODO [AUTH PROVIDER]: Connect Supabase Auth, Clerk, or your Postgres users
 * table here when moving beyond local cookie sessions.
 */
export async function authenticateWithEmail(input: {
  email: string;
  name?: string;
  mode: "signin" | "signup";
}): Promise<SessionPayload> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName =
    input.name?.trim() || normalizedEmail.split("@")[0] || "Creator";

  return {
    userId: `usr_${crypto
      .createHash("sha256")
      .update(normalizedEmail)
      .digest("hex")
      .slice(0, 12)}`,
    email: normalizedEmail,
    name: cleanName,
    isGuest: false,
    issuedAt: Date.now(),
  };
}

export function getOAuthAuthorizeUrl(
  provider: "google" | "github",
  redirectOrigin: string
): string | null {
  // TODO [OAUTH]: Configure OAuth redirect URIs in Google Cloud / GitHub settings
  // pointing to `${redirectOrigin}/api/auth/callback/${provider}`.
  if (provider === "google" && GOOGLE_CLIENT_ID) {
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: `${redirectOrigin}/api/auth/callback/google`,
      response_type: "code",
      scope: "openid email profile",
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }
  if (provider === "github" && GITHUB_CLIENT_ID) {
    const params = new URLSearchParams({
      client_id: GITHUB_CLIENT_ID,
      redirect_uri: `${redirectOrigin}/api/auth/callback/github`,
      scope: "read:user user:email",
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }
  return null;
}
