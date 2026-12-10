import { NextResponse } from "next/server";
import { getProviderStatus } from "@/lib/providers";

export async function GET() {
  const providers = getProviderStatus();
  return NextResponse.json({
    ok: true,
    providers,
  });
}
