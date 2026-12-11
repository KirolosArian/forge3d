import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import {
  isEngineConfigured,
  submitImageTo3DJob,
  type GenerationFormat,
} from "@/lib/engine";
import { listJobRecords, saveJobRecord } from "@/lib/store";

const ALLOWED_FORMATS: GenerationFormat[] = ["glb", "obj", "stl"];
const ALLOWED_CLEANUP = ["raw", "clean", "smooth", "remesh"];

export async function GET() {
  return NextResponse.json({
    engineConfigured: isEngineConfigured(),
    jobs: listJobRecords(),
  });
}

export async function POST(request: NextRequest) {
  let body: {
    imageDataUrl?: string;
    imageName?: string;
    format?: string;
    targetFaces?: number;
    texture?: boolean;
    cleanup?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const imageDataUrl = body.imageDataUrl?.trim() || "";
  const imageName = body.imageName?.trim() || "upload.png";
  const format = (
    ALLOWED_FORMATS.includes(body.format as GenerationFormat)
      ? body.format
      : "glb"
  ) as GenerationFormat;

  if (!imageDataUrl) {
    return NextResponse.json(
      { error: "An input image is required for Image-to-3D generation." },
      { status: 400 }
    );
  }

  const jobId = `job_${crypto.randomUUID().slice(0, 12)}`;
  const result = await submitImageTo3DJob({
    jobId,
    imageDataUrl,
    imageName,
    format,
    targetFaces: body.targetFaces,
    texture: body.texture !== false,
    cleanup: ALLOWED_CLEANUP.includes(body.cleanup as string) ? body.cleanup : "clean",
  });

  if (!result.engineConfigured) {
    return NextResponse.json(
      {
        jobId,
        engineConfigured: false,
        status: "engine_offline",
        error:
          result.error ||
          "Engine offline: connect MODAL_ENDPOINT_URL and MODAL_API_KEY to enable 3D generation.",
      },
      { status: 503 }
    );
  }

  if (!result.accepted) {
    return NextResponse.json(
      {
        jobId,
        engineConfigured: true,
        status: "failed",
        error: result.error || "Modal engine rejected the generation request.",
      },
      { status: 502 }
    );
  }

  // Use the engine's own job id as the public id: on serverless hosts (Vercel)
  // the in-memory store is not shared between requests, so polling must work
  // without looking anything up.
  const record = saveJobRecord({
    id: result.remoteJobId || jobId,
    remoteJobId: result.remoteJobId,
    imageName,
    format,
    status: result.status,
    progress: 5,
    stage: "Queued on Modal GPU",
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json(
    {
      engineConfigured: true,
      job: record,
    },
    { status: 202 }
  );
}
