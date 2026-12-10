import { NextRequest, NextResponse } from "next/server";
import {
  EngineConfigError,
  EngineUpstreamError,
  fetchGeneratedModelStream,
} from "@/lib/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MIME_BY_FORMAT: Record<string, string> = {
  glb: "model/gltf-binary",
  obj: "text/plain; charset=utf-8",
  stl: "model/stl",
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const remoteUrl = request.nextUrl.searchParams.get("remote");
  const format = (
    request.nextUrl.searchParams.get("format") ?? "glb"
  ).toLowerCase();
  const safeExt = format === "obj" || format === "stl" ? format : "glb";

  try {
    const upstream = await fetchGeneratedModelStream(id, remoteUrl);
    const contentType =
      upstream.headers.get("content-type") ??
      MIME_BY_FORMAT[safeExt] ??
      "application/octet-stream";

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="forge3d-${id.slice(0, 18)}.${safeExt}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    if (err instanceof EngineConfigError) {
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    if (err instanceof EngineUpstreamError) {
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: { code: "DOWNLOAD_FAILED", message: "Could not download 3D file." } },
      { status: 500 }
    );
  }
}
