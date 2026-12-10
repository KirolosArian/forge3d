import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { getProviderStatus } from "@/lib/providers";
import {
  addSavedModel,
  deleteSavedModel,
  listSavedModels,
} from "@/lib/store";
import type { GenerationFormat } from "@/lib/engine";

export async function GET() {
  const providers = getProviderStatus();
  return NextResponse.json({
    databaseConfigured: providers.database.configured,
    storageConfigured: providers.storage.configured,
    models: listSavedModels(),
  });
}

export async function POST(request: NextRequest) {
  const providers = getProviderStatus();
  if (!providers.database.configured || !providers.storage.configured) {
    return NextResponse.json(
      {
        error:
          "Database and object storage providers are not configured. Set DATABASE_URL and BLOB_READ_WRITE_TOKEN (or S3 keys) to persist models.",
        databaseConfigured: providers.database.configured,
        storageConfigured: providers.storage.configured,
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      sourceImage?: string;
      formats?: GenerationFormat[];
      polyCount?: number;
    };

    const record = addSavedModel({
      id: `mdl_${crypto.randomUUID().slice(0, 10)}`,
      title: body.title?.trim() || "Untitled 3D Mesh",
      sourceImage: body.sourceImage?.trim() || "",
      createdAt: new Date().toISOString(),
      formats: body.formats?.length ? body.formats : ["glb"],
      polyCount: body.polyCount,
    });

    return NextResponse.json({ model: record }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing model id." }, { status: 400 });
  }
  const deleted = deleteSavedModel(id);
  return NextResponse.json({ deleted });
}
