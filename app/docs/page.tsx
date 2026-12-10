import Link from "next/link";
import { Terminal, Cpu, FileBox, Shield } from "lucide-react";
import { MaskHeading } from "@/components/effects/AnimatedText";

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      <div className="studio-panel rounded-[24px] p-6 sm:p-8">
        <MaskHeading>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Documentation
          </h1>
        </MaskHeading>
        <p className="mt-1 max-w-2xl text-sm text-[#8a8a93]">
          Input guidelines, export formats, Modal engine integration, and
          environment variable setup for Vercel.
        </p>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="studio-panel rounded-[20px] p-6">
          <div className="flex items-center gap-2.5 text-white">
            <FileBox className="h-4 w-4" />
            <h2 className="text-base font-semibold">
              1. Image-to-3D Input Guidelines
            </h2>
          </div>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-xs leading-relaxed text-[#b4b4bd]">
            <li>
              Use a single centered object with clean separation from the
              background.
            </li>
            <li>
              Soft, even lighting gives cleaner geometry than harsh directional
              shadows.
            </li>
            <li>Supported uploads: PNG, JPG, and WebP up to 10 MB.</li>
            <li>
              Supported exports: <strong className="text-white">GLB</strong>,{" "}
              <strong className="text-white">OBJ</strong>, and{" "}
              <strong className="text-white">STL</strong>.
            </li>
          </ul>
        </section>

        <section className="studio-panel rounded-[20px] p-6">
          <div className="flex items-center gap-2.5 text-white">
            <Cpu className="h-4 w-4" />
            <h2 className="text-base font-semibold">
              2. Connecting Your Modal Engine
            </h2>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#b4b4bd]">
            All Modal GPU calls live inside one server-side file:{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-white">
              lib/engine.ts
            </code>
            . Set these environment variables in{" "}
            <code className="text-white">.env.local</code> or Vercel:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0a0a0c] p-3 font-mono text-xs text-white">
{`MODAL_ENDPOINT_URL=https://your-workspace--forge3d.modal.run
MODAL_API_KEY=your_modal_bearer_secret`}
          </pre>
        </section>

        <section className="studio-panel rounded-[20px] p-6">
          <div className="flex items-center gap-2.5 text-white">
            <Terminal className="h-4 w-4" />
            <h2 className="text-base font-semibold">3. Server API Routes</h2>
          </div>
          <div className="mt-4 space-y-3 font-mono text-xs">
            <div className="rounded-xl border border-white/[0.08] bg-[#0a0a0c] p-3">
              <p className="text-white">POST /api/jobs</p>
              <p className="mt-1 font-sans text-xs text-[#8a8a93]">
                Submits an Image-to-3D job. Returns HTTP 503 with{" "}
                <code>engine_offline</code> when Modal keys are missing.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0a0a0c] p-3">
              <p className="text-white">GET /api/jobs/[id]</p>
              <p className="mt-1 font-sans text-xs text-[#8a8a93]">
                Polls Modal progress, stage label, and output GLB/OBJ/STL URLs.
              </p>
            </div>
          </div>
        </section>

        <section className="studio-panel rounded-[20px] p-6">
          <div className="flex items-center gap-2.5 text-white">
            <Shield className="h-4 w-4" />
            <h2 className="text-base font-semibold">
              4. Auth, DB, Storage &amp; Stripe
            </h2>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#b4b4bd]">
            All provider environment variables are read in{" "}
            <code className="text-white">lib/providers.ts</code>. Credits live
            strictly server-side (never in cookies), and{" "}
            <code className="text-white">/api/checkout</code> never grants
            credits or upgrades unless Stripe keys are configured.
          </p>
          <div className="mt-5">
            <Link
              href="/studio"
              className="inline-flex items-center rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0a0a0a] hover:bg-white/90"
            >
              Open Studio
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
