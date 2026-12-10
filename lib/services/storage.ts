/**
 * Forge3D Object Storage Gateway (Server-Only)
 * ============================================================================
 * Central place to connect S3, Cloudflare R2, or Vercel Blob for storing
 * uploaded reference images and permanent generated `.glb` / `.obj` / `.stl` files.
 *
 * Env vars:
 *   - STORAGE_ENDPOINT
 *   - STORAGE_BUCKET
 *   - STORAGE_ACCESS_KEY_ID
 *   - STORAGE_SECRET_ACCESS_KEY
 *   - STORAGE_PUBLIC_URL
 */

const STORAGE_BUCKET = process.env.STORAGE_BUCKET?.trim() ?? "";
const STORAGE_ENDPOINT = process.env.STORAGE_ENDPOINT?.trim() ?? "";

export function getStorageHealth() {
  return {
    configured: STORAGE_BUCKET.length > 0 && STORAGE_ENDPOINT.length > 0,
  };
}

/**
 * Upload an image or 3D binary buffer to object storage and return a public/signed URL.
 * TODO [OBJECT STORAGE]: Connect `@aws-sdk/client-s3` or `@vercel/blob` here.
 */
export async function uploadAssetBuffer(input: {
  key: string;
  contentType: string;
  data: Buffer | string;
}): Promise<{ url: string; persisted: boolean }> {
  void input;
  return {
    url: "",
    persisted: false,
  };
}
