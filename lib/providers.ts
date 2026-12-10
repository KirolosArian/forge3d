/**
 * Central provider configuration registry for Forge3D.
 *
 * Plug in all external provider keys via environment variables (see .env.example).
 * NEVER hardcode secrets here and NEVER expose raw secret values to client components.
 */

export interface ProviderStatus {
  engine: {
    configured: boolean;
    provider: "modal";
    missing: string[];
  };
  auth: {
    configured: boolean;
    provider: "authjs-or-custom";
    missing: string[];
  };
  database: {
    configured: boolean;
    provider: "postgres";
    missing: string[];
  };
  storage: {
    configured: boolean;
    provider: "vercel-blob-or-s3";
    missing: string[];
  };
  payments: {
    configured: boolean;
    provider: "stripe";
    missing: string[];
  };
}

export function getProviderEnv() {
  return {
    // 1. 3D Generation Engine (Modal)
    modalEndpointUrl: process.env.MODAL_ENDPOINT_URL?.trim() || "",
    modalApiKey: process.env.MODAL_API_KEY?.trim() || "",

    // 2. Authentication Provider
    authSecret: process.env.AUTH_SECRET?.trim() || "",
    authClientId: process.env.AUTH_GOOGLE_CLIENT_ID?.trim() || "",
    authClientSecret: process.env.AUTH_GOOGLE_CLIENT_SECRET?.trim() || "",

    // 3. Database Provider (Postgres / Neon / Supabase)
    databaseUrl: process.env.DATABASE_URL?.trim() || "",

    // 4. Object Storage Provider (Vercel Blob or S3-compatible R2)
    blobToken: process.env.BLOB_READ_WRITE_TOKEN?.trim() || "",
    s3Bucket: process.env.STORAGE_S3_BUCKET?.trim() || "",
    s3AccessKey: process.env.STORAGE_S3_ACCESS_KEY?.trim() || "",
    s3SecretKey: process.env.STORAGE_S3_SECRET_KEY?.trim() || "",

    // 5. Payments Provider (Stripe)
    stripeSecretKey: process.env.STRIPE_SECRET_KEY?.trim() || "",
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() || "",
    stripePublishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || "",
  };
}

export function getProviderStatus(): ProviderStatus {
  const env = getProviderEnv();

  const engineMissing: string[] = [];
  if (!env.modalEndpointUrl) engineMissing.push("MODAL_ENDPOINT_URL");
  if (!env.modalApiKey) engineMissing.push("MODAL_API_KEY");

  const authMissing: string[] = [];
  if (!env.authSecret) authMissing.push("AUTH_SECRET");

  const dbMissing: string[] = [];
  if (!env.databaseUrl) dbMissing.push("DATABASE_URL");

  const storageConfigured =
    Boolean(env.blobToken) ||
    Boolean(env.s3Bucket && env.s3AccessKey && env.s3SecretKey);
  const storageMissing: string[] = storageConfigured
    ? []
    : ["BLOB_READ_WRITE_TOKEN (or STORAGE_S3_BUCKET + keys)"];

  const paymentsMissing: string[] = [];
  if (!env.stripeSecretKey) paymentsMissing.push("STRIPE_SECRET_KEY");
  if (!env.stripeWebhookSecret) paymentsMissing.push("STRIPE_WEBHOOK_SECRET");

  return {
    engine: {
      configured: engineMissing.length === 0,
      provider: "modal",
      missing: engineMissing,
    },
    auth: {
      configured: authMissing.length === 0,
      provider: "authjs-or-custom",
      missing: authMissing,
    },
    database: {
      configured: dbMissing.length === 0,
      provider: "postgres",
      missing: dbMissing,
    },
    storage: {
      configured: storageConfigured,
      provider: "vercel-blob-or-s3",
      missing: storageMissing,
    },
    payments: {
      configured: paymentsMissing.length === 0,
      provider: "stripe",
      missing: paymentsMissing,
    },
  };
}
