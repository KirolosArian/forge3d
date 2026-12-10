import { getProviderEnv } from "@/lib/providers";

export type RigKind = "auto" | "humanoid" | "quadruped" | "object";
export type RigStatusState =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "engine_offline"
  | "not_deployed";

export interface RigSubmitResult {
  accepted: boolean;
  engineConfigured: boolean;
  notDeployed?: boolean;
  rigId?: string;
  status: RigStatusState;
  error?: string;
}

export interface RigPollResult {
  engineConfigured: boolean;
  notDeployed?: boolean;
  status: RigStatusState;
  progress: number;
  stage: string;
  rigged_glb_url?: string;
  bones?: number;
  skeleton?: "humanoid" | "generic";
  error?: string;
}

export function isRigEngineConfigured(): boolean {
  const { modalEndpointUrl, modalApiKey } = getProviderEnv();
  return Boolean(modalEndpointUrl && modalApiKey);
}

/**
 * Submits a rigging job to `${MODAL_ENDPOINT_URL}/rig`.
 * If Modal returns 404, reports `not_deployed` ("Rigging engine not deployed yet").
 */
export async function submitRigJob(
  jobId: string,
  kind: RigKind
): Promise<RigSubmitResult> {
  const { modalEndpointUrl, modalApiKey } = getProviderEnv();

  if (!modalEndpointUrl || !modalApiKey) {
    return {
      accepted: false,
      engineConfigured: false,
      status: "engine_offline",
      error:
        "Engine offline: MODAL_ENDPOINT_URL and MODAL_API_KEY are not configured on the server.",
    };
  }

  try {
    const response = await fetch(
      `${modalEndpointUrl.replace(/\/$/, "")}/rig`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${modalApiKey}`,
        },
        body: JSON.stringify({
          job_id: jobId,
          kind,
        }),
        cache: "no-store",
      }
    );

    if (response.status === 404) {
      return {
        accepted: false,
        engineConfigured: true,
        notDeployed: true,
        status: "not_deployed",
        error: "Rigging engine not deployed yet",
      };
    }

    if (!response.ok) {
      const errorText = await response
        .text()
        .catch(() => "Unknown Modal rig error");
      return {
        accepted: false,
        engineConfigured: true,
        status: "failed",
        error: `Modal /rig returned ${response.status}: ${errorText}`,
      };
    }

    const data = (await response.json()) as {
      rig_id?: string;
      status?: string;
    };

    const normalized: RigStatusState =
      data.status === "processing" || data.status === "running"
        ? "processing"
        : data.status === "completed"
          ? "completed"
          : data.status === "failed"
            ? "failed"
            : "queued";

    return {
      accepted: true,
      engineConfigured: true,
      rigId: data.rig_id || jobId,
      status: normalized,
    };
  } catch (err) {
    return {
      accepted: false,
      engineConfigured: true,
      status: "failed",
      error:
        err instanceof Error
          ? `Failed to reach Modal /rig endpoint: ${err.message}`
          : "Failed to reach Modal /rig endpoint",
    };
  }
}

/**
 * Polls `${MODAL_ENDPOINT_URL}/rig_status/{id}`.
 */
export async function pollRigJob(rigId: string): Promise<RigPollResult> {
  const { modalEndpointUrl, modalApiKey } = getProviderEnv();

  if (!modalEndpointUrl || !modalApiKey) {
    return {
      engineConfigured: false,
      status: "engine_offline",
      progress: 0,
      stage: "Engine offline",
      error:
        "Engine offline: MODAL_ENDPOINT_URL and MODAL_API_KEY are not configured on the server.",
    };
  }

  try {
    const response = await fetch(
      `${modalEndpointUrl.replace(/\/$/, "")}/rig_status/${encodeURIComponent(rigId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${modalApiKey}`,
        },
        cache: "no-store",
      }
    );

    if (response.status === 404) {
      return {
        engineConfigured: true,
        notDeployed: true,
        status: "not_deployed",
        progress: 0,
        stage: "Rigging engine not deployed yet",
        error: "Rigging engine not deployed yet",
      };
    }

    if (!response.ok) {
      return {
        engineConfigured: true,
        status: "failed",
        progress: 0,
        stage: "Polling failed",
        error: `Modal /rig_status returned ${response.status}`,
      };
    }

    const data = (await response.json()) as {
      status?: string;
      progress?: number;
      stage?: string;
      rigged_glb_url?: string;
      bones?: number;
      skeleton?: string;
      error?: string;
    };

    const normalizedStatus: RigStatusState =
      data.status === "completed" || data.status === "succeeded"
        ? "completed"
        : data.status === "failed"
          ? "failed"
          : data.status === "processing" || data.status === "running"
            ? "processing"
            : "queued";

    return {
      engineConfigured: true,
      status: normalizedStatus,
      progress: typeof data.progress === "number" ? data.progress : 0,
      stage: data.stage || normalizedStatus,
      rigged_glb_url: data.rigged_glb_url,
      bones: typeof data.bones === "number" ? data.bones : undefined,
      skeleton:
        data.skeleton === "humanoid"
          ? "humanoid"
          : data.skeleton
            ? "generic"
            : undefined,
      error: data.error,
    };
  } catch (err) {
    return {
      engineConfigured: true,
      status: "failed",
      progress: 0,
      stage: "Connection error",
      error:
        err instanceof Error
          ? `Failed to poll Modal /rig_status: ${err.message}`
          : "Failed to poll Modal /rig_status",
    };
  }
}
