import Link from "next/link";
import {
  Image as ImageIcon,
  Type,
  Paintbrush,
  Grid,
  Bone,
  ArrowRight,
  Lock,
  CheckCircle2,
} from "lucide-react";

const COMING_SOON = [
  {
    title: "Text to 3D",
    description:
      "Generate 3D meshes directly from natural-language prompts.",
    icon: Type,
  },
  {
    title: "AI Texturing",
    description:
      "Synthesize 4K PBR albedo, roughness, and metallic maps on existing geometry.",
    icon: Paintbrush,
  },
  {
    title: "Auto Remesh",
    description:
      "Convert dense triangle meshes into clean quad topology with target poly budgets.",
    icon: Grid,
  },
  {
    title: "Auto Rigging",
    description:
      "Generate humanoid or quadruped skeletal rigs with skinning weights.",
    icon: Bone,
  },
];

export function CapabilitiesSection() {
  return (
    <section className="mx-auto max-w-7xl px-6 pb-28">
      <div className="glass-panel specular-border rounded-3xl p-8 sm:p-12">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          {/* Active Core Engine */}
          <div className="lg:col-span-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#36f0d8]/30 bg-[#36f0d8]/10 px-3 py-1 font-mono text-xs text-[#36f0d8] uppercase">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Active Pipeline
            </span>
            <h2 className="mt-4 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-white">
              Image to 3D
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#9ba3b4]">
              Our core reconstruction engine focuses exclusively on turning a
              single image into clean, downloadable 3D geometry. Inspect your
              result in real time with orbit controls, lighting presets, and
              wireframe mode, then export as GLB, OBJ, or STL.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/studio"
                className="inline-flex items-center gap-2 rounded-xl bg-[#36f0d8] px-5 py-3 text-sm font-semibold text-[#050609] transition hover:bg-[#5ef7e3]"
              >
                <ImageIcon className="h-4 w-4" />
                <span>Open Image to 3D</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10"
              >
                Read Specs
              </Link>
            </div>
          </div>

          {/* Upcoming Disabled Modules */}
          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {COMING_SOON.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  aria-disabled="true"
                  className="rounded-2xl border border-white/8 bg-white/[0.02] p-5 opacity-75"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#9ba3b4]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-[#9ba3b4] uppercase">
                      <Lock className="h-2.5 w-2.5" />
                      Coming soon
                    </span>
                  </div>
                  <h3 className="mt-4 font-[family-name:var(--font-display)] text-base font-semibold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#8e95a5]">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
