"use client";

import React from "react";
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type { EngineHealthResult } from "@/lib/types";

interface EngineDiagnosticsProps {
  health: EngineHealthResult | null;
  isChecking: boolean;
  onRefreshHealth: () => void;
}

const ARCHITECTURE_STAGES = [
  {
    code: "01",
    name: "Photonic Normalization",
    detail: "Alpha isolation, color-space calibration & camera focal prior",
  },
  {
    code: "02",
    name: "Multi-View Depth Tomography",
    detail: "Synthesizes orthogonal normal & depth projections on Modal GPU",
  },
  {
    code: "03",
    name: "Implicit Neural SDF Field",
    detail: "Continuous signed-distance field reconstruction at sub-mm scale",
  },
  {
    code: "04",
    name: "Marching Tetrahedra",
    detail: "Watertight manifold mesh extraction with adaptive topology",
  },
  {
    code: "05",
    name: "PBR UV & Albedo Baking",
    detail: "Packs GLB / OBJ / STL binary streams through Next.js API proxy",
  },
];

export default function EngineDiagnostics({
  health,
  isChecking,
  onRefreshHealth,
}: EngineDiagnosticsProps) {
  const configured = Boolean(health?.configured);

  return (
    <section
      aria-label="Modal Engine Diagnostics"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-shutter"
    >
      {/* Left: Live Server-Side Connection Status */}
      <div className="lg:col-span-5 optical-panel reticle-corners rounded-2xl p-5 flex flex-col justify-between gap-5">
        <div>
          <div className="flex items-center justify-between mb-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#f5b963]">
              03 // Engine Telemetry
            </span>
            <button
              type="button"
              onClick={onRefreshHealth}
              disabled={isChecking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs text-white/85 hover:text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isChecking ? "animate-spin" : ""}`}
              />
              Probe
            </button>
          </div>

          <h2 className="text-xl font-semibold text-white">
            Modal GPU Gateway
          </h2>
          <p className="mt-1.5 text-sm text-[#8b98ad]">
            All inference requests route through{" "}
            <code className="font-mono text-xs text-[#ffd89b]">
              lib/engine.ts
            </code>{" "}
            and server-side Next.js API routes so secrets never reach the
            browser.
          </p>

          <div className="mt-5 space-y-2.5">
            <StatusRow
              icon={<Server className="h-4 w-4" />}
              label="MODAL_ENDPOINT_URL"
              ok={Boolean(health?.endpointPresent)}
              okText="Configured on server"
              missingText="Not set (Standby)"
            />
            <StatusRow
              icon={<KeyRound className="h-4 w-4" />}
              label="MODAL_API_KEY"
              ok={Boolean(health?.apiKeyPresent)}
              okText="Present (Server-only)"
              missingText="Optional / Not set"
            />
            <StatusRow
              icon={<ShieldCheck className="h-4 w-4" />}
              label="Browser Key Isolation"
              ok={true}
              okText="Proxied via /api/jobs/*"
              missingText=""
            />
          </div>
        </div>

        <div
          className={`rounded-xl border p-3.5 text-xs ${
            configured
              ? "border-emerald-400/35 bg-emerald-950/30 text-emerald-200"
              : "border-[#f5b963]/35 bg-[#f5b963]/10 text-[#ffd89b]"
          }`}
        >
          {configured ? (
            <p>
              Modal endpoint detected. All image-to-3D submissions will dispatch
              directly to your Modal GPU deployment.
            </p>
          ) : (
            <p>
              <strong>Ready for tomorrow&apos;s connect:</strong> Add{" "}
              <code className="font-mono">MODAL_ENDPOINT_URL</code> and{" "}
              <code className="font-mono">MODAL_API_KEY</code> to{" "}
              <code className="font-mono">.env.local</code> (or Vercel project
              settings) and complete the{" "}
              <code className="font-mono">TODO</code> blocks in{" "}
              <code className="font-mono">lib/engine.ts</code>.
            </p>
          )}
        </div>
      </div>

      {/* Right: Pipeline Schematic & API Contract */}
      <div className="lg:col-span-7 optical-panel rounded-2xl p-5 flex flex-col gap-5">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Cpu className="h-4 w-4 text-[#67e8f9]" />
            <h3 className="font-mono text-xs uppercase tracking-[0.18em] text-white/90">
              5-Stage Spatial Reconstruction Pipeline
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ARCHITECTURE_STAGES.map((stage) => (
              <div
                key={stage.code}
                className="rounded-xl border border-white/10 bg-black/35 p-3"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[#f5b963]">
                    {stage.code}
                  </span>
                  <span className="text-xs font-semibold text-white">
                    {stage.name}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#8b98ad] leading-relaxed">
                  {stage.detail}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/55 p-4">
          <div className="flex items-center gap-2 mb-2 text-xs font-mono text-[#67e8f9]">
            <Terminal className="h-3.5 w-3.5" />
            SERVER API ROUTES &amp; MODAL CONTRACT
          </div>
          <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#cbd5e1]">
{`POST   /api/jobs               -> lib/engine.ts :: submitGenerationJob()
GET    /api/jobs/[id]          -> lib/engine.ts :: getGenerationJobStatus()
DELETE /api/jobs/[id]          -> lib/engine.ts :: cancelGenerationJob()
GET    /api/jobs/[id]/download -> lib/engine.ts :: fetchGeneratedModelStream()
GET    /api/health             -> lib/engine.ts :: getEngineHealth()`}
          </pre>
        </div>
      </div>
    </section>
  );
}

function StatusRow({
  icon,
  label,
  ok,
  okText,
  missingText,
}: {
  icon: React.ReactNode;
  label: string;
  ok: boolean;
  okText: string;
  missingText: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs">
      <div className="flex items-center gap-2.5 text-white/90">
        <span className={ok ? "text-emerald-400" : "text-[#f5b963]"}>
          {icon}
        </span>
        <span className="font-mono text-[11px]">{label}</span>
      </div>
      <span
        className={`inline-flex items-center gap-1 font-mono text-[11px] ${
          ok ? "text-emerald-300" : "text-[#8b98ad]"
        }`}
      >
        {ok && <CheckCircle2 className="h-3.5 w-3.5" />}
        {ok ? okText : missingText}
      </span>
    </div>
  );
}
