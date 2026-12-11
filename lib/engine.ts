import { getProviderEnv } from "@/lib/providers";

export type GenerationFormat = "glb" | "obj" | "stl";
export type JobStatusState =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "engine_offline";

export interface SubmitImageTo3DInput {
  jobId: string;
  imageDataUrl: string;
  imageName: string;
  format: GenerationFormat;
  targetFaces?: number;
  /** Paint colours on the GPU (default true). */
  texture?: boolean;
  /** Surface clean-up preset: raw | clean | smooth | remesh (default clean). */
  cleanup?: string;
}

export interface EngineSubmitResult {
  accepted: boolean;
  engineConfigured: boolean;
  remoteJobId?: string;
  status: JobStatusState;
  error?: string;
}

export interface EnginePollResult {
  engineConfigured: boolean;
  status: JobStatusState;
  progress: number;
  stage: string;
  modelUrls?: {
    glb?: string;
    obj?: string;
    stl?: string;
    preview?: string;
  };
  faces?: number;
  /** Whether colours were actually applied (false if skipped or unavailable). */
  textured?: boolean;
  error?: string;
}

/**
 * Checks whether the Modal 3D generation engine is configured.
 */
export function isEngineConfigured(): boolean {
  const { modalEndpointUrl, modalApiKey } = getProviderEnv();
  return Boolean(modalEndpointUrl && modalApiKey);
}

/**
 * Submits a single-image-to-3D job to the Modal GPU endpoint.
 * All Modal engine calls live exclusively in this server-side module.
 */
export async function submitImageTo3DJob(
  input: SubmitImageTo3DInput
): Promise<EngineSubmitResult> {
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
    // TODO: Connect your Modal web endpoint request format here.
    // Replace the URL path, payload keys, and auth header to match your Modal FastAPI / @modal.web_endpoint schema.
    const response = await fetch(`${modalEndpointUrl.replace(/\/$/, "")}/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${modalApiKey}`,
      },
      body: JSON.stringify({
        job_id: input.jobId,
        mode: "image_to_3d",
        image: input.imageDataUrl,
        filename: input.imageName,
        output_format: input.format,
        target_faces: input.targetFaces ?? 30000,
        texture: input.texture !== false,
        cleanup: input.cleanup ?? "clean",
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "Unknown Modal error");
      return {
        accepted: false,
        engineConfigured: true,
        status: "failed",
        error: `Modal endpoint returned ${response.status}: ${errorText}`,
      };
    }

    // TODO: Map your Modal response JSON fields (e.g. call_id / job_id / status) here.
    const data = (await response.json()) as {
      call_id?: string;
      job_id?: string;
      status?: string;
    };

    return {
      accepted: true,
      engineConfigured: true,
      remoteJobId: data.call_id || data.job_id || input.jobId,
      status: "queued",
    };
  } catch (err) {
    return {
      accepted: false,
      engineConfigured: true,
      status: "failed",
      error:
        err instanceof Error
          ? `Failed to reach Modal endpoint: ${err.message}`
          : "Failed to reach Modal endpoint",
    };
  }
}

/**
 * Polls the Modal GPU endpoint for an existing Image-to-3D job status.
 */
export async function pollImageTo3DJob(
  remoteJobId: string
): Promise<EnginePollResult> {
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
    // TODO: Update the status endpoint path and headers to match your Modal deployment.
    const response = await fetch(
      `${modalEndpointUrl.replace(/\/$/, "")}/status/${encodeURIComponent(remoteJobId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${modalApiKey}`,
        },
        cache: "no-store",
      }
    );

    if (!response.ok) {
      return {
        engineConfigured: true,
        status: "failed",
        progress: 0,
        stage: "Polling failed",
        error: `Modal status returned ${response.status}`,
      };
    }

    // TODO: Map your Modal status response payload (progress, stage, output mesh URLs) here.
    const data = (await response.json()) as {
      status?: string;
      progress?: number;
      stage?: string;
      glb_url?: string;
      obj_url?: string;
      stl_url?: string;
      preview_url?: string;
      faces?: number;
      textured?: boolean;
      error?: string;
    };

    const normalizedStatus: JobStatusState =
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
      modelUrls:
        normalizedStatus === "completed"
          ? {
              glb: data.glb_url,
              obj: data.obj_url,
              stl: data.stl_url,
              preview: data.preview_url,
            }
          : undefined,
      faces: typeof data.faces === "number" ? data.faces : undefined,
      textured: typeof data.textured === "boolean" ? data.textured : undefined,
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
          ? `Failed to poll Modal endpoint: ${err.message}`
          : "Failed to poll Modal endpoint",
    };
  }
}
