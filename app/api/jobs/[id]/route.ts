import { NextRequest, NextResponse } from "next/server";
import { isEngineConfigured, pollImageTo3DJob } from "@/lib/engine";
import { getJobRecord, saveJobRecord } from "@/lib/store";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (!isEngineConfigured()) {
    return NextResponse.json(
      {
        engineConfigured: false,
        status: "engine_offline",
        progress: 0,
        stage: "Engine offline",
        error:
          "Engine offline: MODAL_ENDPOINT_URL and MODAL_API_KEY are not configured.",
      },
      { status: 503 }
    );
  }

  const existing = getJobRecord(id);
  const remoteId = existing?.remoteJobId || id;
  const poll = await pollImageTo3DJob(remoteId);

  if (existing) {
    saveJobRecord({
      ...existing,
      status: poll.status,
      progress: poll.progress,
      stage: poll.stage,
      modelUrls: poll.modelUrls,
      error: poll.error,
    });
  }

  return NextResponse.json({
    jobId: id,
    ...poll,
  });
}
