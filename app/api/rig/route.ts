import { NextRequest, NextResponse } from "next/server";
import { submitRigJob, type RigKind } from "@/lib/rig";

const ALLOWED_KINDS: RigKind[] = ["auto", "humanoid", "quadruped", "object"];

export async function POST(request: NextRequest) {
  let body: {
    jobId?: string;
    kind?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const jobId = body.jobId?.trim() || "";
  const kind = (
    ALLOWED_KINDS.includes(body.kind as RigKind) ? body.kind : "auto"
  ) as RigKind;

  if (!jobId) {
    return NextResponse.json(
      { error: "A jobId is required to start rigging." },
      { status: 400 }
    );
  }

  const result = await submitRigJob(jobId, kind);

  if (!result.engineConfigured) {
    return NextResponse.json(
      {
        engineConfigured: false,
        status: "engine_offline",
        error:
          result.error ||
          "Engine offline: MODAL_ENDPOINT_URL and MODAL_API_KEY are not configured.",
      },
      { status: 503 }
    );
  }

  if (result.notDeployed) {
    return NextResponse.json(
      {
        engineConfigured: true,
        notDeployed: true,
        status: "not_deployed",
        error: "Rigging engine not deployed yet",
      },
      { status: 404 }
    );
  }

  if (!result.accepted || !result.rigId) {
    return NextResponse.json(
      {
        engineConfigured: true,
        status: "failed",
        error: result.error || "Modal rigging endpoint rejected the request.",
      },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      rig_id: result.rigId,
      status: result.status,
    },
    { status: 202 }
  );
}
