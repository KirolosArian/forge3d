import crypto from "crypto";
import { cookies } from "next/headers";
import { PLANS } from "@/lib/pricing";
import type {
  ApiKeyRecord,
  CreditTransaction,
  PlanId,
  UserAccount,
} from "@/lib/types";
import {
  getCurrentSession,
  signPayload,
  verifySignedPayload,
} from "./auth";

/**
 * Forge3D Database & Credit Ledger Service (Server-Only)
 * ============================================================================
 * Central persistence layer for user accounts, plans, credit balances,
 * credit transactions, and developer API keys.
 *
 * Env var:
 *   - DATABASE_URL : Postgres / Neon / Supabase connection string
 *
 * When DATABASE_URL is unset, Forge3D stores account state inside an
 * HMAC-signed HTTP-only cookie so every credit deduction, failure refund,
 * plan upgrade, and API key works seamlessly across Vercel requests.
 */

const DATABASE_URL = process.env.DATABASE_URL?.trim() ?? "";
const ACCOUNT_COOKIE_NAME = "forge3d_account_state";

export function getDatabaseHealth() {
  return {
    configured: DATABASE_URL.length > 0,
  };
}

function buildInitialAccount(overrides?: Partial<UserAccount>): UserAccount {
  const now = new Date().toISOString();
  const starter = PLANS.find((p) => p.id === "free")!;
  return {
    id: overrides?.id ?? "guest_local",
    name: overrides?.name ?? "Guest Creator",
    email: overrides?.email ?? "guest@forge3d.local",
    plan: overrides?.plan ?? "free",
    billingCycle: overrides?.billingCycle ?? "monthly",
    credits: overrides?.credits ?? starter.monthlyCredits,
    monthlyAllowance: overrides?.monthlyAllowance ?? starter.monthlyCredits,
    isGuest: overrides?.isGuest ?? true,
    createdAt: overrides?.createdAt ?? now,
    transactions: overrides?.transactions ?? [
      {
        id: "tx_welcome",
        amount: starter.monthlyCredits,
        reason: "Starter monthly free credits",
        createdAt: now,
      },
    ],
    apiKeys: overrides?.apiKeys ?? [],
  };
}

async function persistAccountCookie(account: UserAccount): Promise<void> {
  // Keep cookie compact (latest 18 transactions & 10 keys)
  const trimmed: UserAccount = {
    ...account,
    transactions: account.transactions.slice(0, 18),
    apiKeys: account.apiKeys.slice(0, 10),
  };
  const store = await cookies();
  store.set(ACCOUNT_COOKIE_NAME, signPayload(trimmed), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

/**
 * Fetch the active user's account + credit balance.
 */
export async function getOrCreateAccount(): Promise<UserAccount> {
  const session = await getCurrentSession();

  // =========================================================================
  // TODO [DATABASE]: If DATABASE_URL is configured, query your Postgres /
  // Prisma / Supabase `users` + `credit_transactions` tables by session.userId.
  // =========================================================================

  const store = await cookies();
  const raw = store.get(ACCOUNT_COOKIE_NAME)?.value;
  if (raw) {
    const parsed = verifySignedPayload<UserAccount>(raw);
    if (parsed) {
      if (session && (parsed.isGuest || parsed.email !== session.email)) {
        const merged: UserAccount = {
          ...parsed,
          id: session.userId,
          name: session.name,
          email: session.email,
          isGuest: session.isGuest,
        };
        return merged;
      }
      return parsed;
    }
  }

  return buildInitialAccount(
    session
      ? {
          id: session.userId,
          name: session.name,
          email: session.email,
          isGuest: session.isGuest,
        }
      : undefined
  );
}

export async function syncAccountWithSession(session: {
  userId: string;
  name: string;
  email: string;
  isGuest: boolean;
}): Promise<UserAccount> {
  const current = await getOrCreateAccount();
  const updated: UserAccount = {
    ...current,
    id: session.userId,
    name: session.name,
    email: session.email,
    isGuest: session.isGuest,
  };
  await persistAccountCookie(updated);
  return updated;
}

export async function updateAccountProfile(input: {
  name?: string;
}): Promise<UserAccount> {
  const current = await getOrCreateAccount();
  const updated: UserAccount = {
    ...current,
    name: input.name?.trim() ? input.name.trim().slice(0, 64) : current.name,
  };
  await persistAccountCookie(updated);
  return updated;
}

export async function deductCredits(
  amount: number,
  reason: string
): Promise<{ ok: boolean; account: UserAccount }> {
  const current = await getOrCreateAccount();
  if (current.credits < amount) {
    return { ok: false, account: current };
  }

  const tx: CreditTransaction = {
    id: `tx_${crypto.randomBytes(5).toString("hex")}`,
    amount: -Math.abs(amount),
    reason,
    createdAt: new Date().toISOString(),
  };

  const updated: UserAccount = {
    ...current,
    credits: current.credits - Math.abs(amount),
    transactions: [tx, ...current.transactions],
  };

  await persistAccountCookie(updated);
  return { ok: true, account: updated };
}

export async function grantCredits(
  amount: number,
  reason: string
): Promise<UserAccount> {
  const current = await getOrCreateAccount();
  const tx: CreditTransaction = {
    id: `tx_${crypto.randomBytes(5).toString("hex")}`,
    amount: Math.abs(amount),
    reason,
    createdAt: new Date().toISOString(),
  };

  const updated: UserAccount = {
    ...current,
    credits: current.credits + Math.abs(amount),
    transactions: [tx, ...current.transactions],
  };

  await persistAccountCookie(updated);
  return updated;
}

export async function applyPlanUpgrade(
  planId: PlanId,
  billingCycle: "monthly" | "yearly"
): Promise<UserAccount> {
  const current = await getOrCreateAccount();
  const plan = PLANS.find((p) => p.id === planId) ?? PLANS[0];

  const tx: CreditTransaction = {
    id: `tx_${crypto.randomBytes(5).toString("hex")}`,
    amount: plan.monthlyCredits,
    reason: `Upgraded to ${plan.name} (${billingCycle})`,
    createdAt: new Date().toISOString(),
  };

  const updated: UserAccount = {
    ...current,
    plan: plan.id,
    billingCycle,
    monthlyAllowance: plan.monthlyCredits,
    credits: current.credits + plan.monthlyCredits,
    transactions: [tx, ...current.transactions],
  };

  await persistAccountCookie(updated);
  return updated;
}

export async function createDeveloperApiKey(
  label: string
): Promise<{ keySecret: string; record: ApiKeyRecord; account: UserAccount }> {
  const current = await getOrCreateAccount();
  const rawSecret = `f3d_live_${crypto.randomBytes(18).toString("hex")}`;
  const record: ApiKeyRecord = {
    id: `key_${crypto.randomBytes(4).toString("hex")}`,
    label: label.trim().slice(0, 48) || "Default API Key",
    prefix: `${rawSecret.slice(0, 14)}••••${rawSecret.slice(-4)}`,
    createdAt: new Date().toISOString(),
  };

  const updated: UserAccount = {
    ...current,
    apiKeys: [record, ...current.apiKeys],
  };

  await persistAccountCookie(updated);
  return { keySecret: rawSecret, record, account: updated };
}

export async function revokeDeveloperApiKey(
  keyId: string
): Promise<UserAccount> {
  const current = await getOrCreateAccount();
  const updated: UserAccount = {
    ...current,
    apiKeys: current.apiKeys.filter((k) => k.id !== keyId),
  };
  await persistAccountCookie(updated);
  return updated;
}
