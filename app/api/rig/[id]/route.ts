import { NextRequest, NextResponse } from "next/server";
import { pollRigJob } from "@/lib/rig";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const poll = await pollRigJob(id);

  if (!poll.engineConfigured) {
    return NextResponse.json(
      {
        engineConfigured: false,
        status: "engine_offline",
        progress: 0,
        stage: "Engine offline",
        error: poll.error,
      },
      { status: 503 }
    );
  }

  if (poll.notDeployed) {
    return NextResponse.json(
      {
        engineConfigured: true,
        notDeployed: true,
        status: "not_deployed",
        progress: 0,
        stage: "Rigging engine not deployed yet",
        error: "Rigging engine not deployed yet",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    status: poll.status,
    progress: poll.progress,
    stage: poll.stage,
    rigged_glb_url: poll.rigged_glb_url,
    bones: poll.bones,
    skeleton: poll.skeleton,
    error: poll.error,
  });
}
