import { NextRequest, NextResponse } from "next/server";
import {
  createDeveloperApiKey,
  revokeDeveloperApiKey,
} from "@/lib/services/database";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: { label?: string } = {};
  try {
    body = await request.json();
  } catch {
    // Allow empty body
  }

  const result = await createDeveloperApiKey(body.label ?? "Production Key");
  return NextResponse.json(result, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const keyId = request.nextUrl.searchParams.get("id");
  if (!keyId) {
    return NextResponse.json({ error: "Missing key id" }, { status: 400 });
  }
  const account = await revokeDeveloperApiKey(keyId);
  return NextResponse.json({ account });
}
