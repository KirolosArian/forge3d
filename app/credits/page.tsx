import { ExternalLink } from "lucide-react";
import { AnimatedNumber, MaskHeading } from "@/components/effects/AnimatedText";
import { SHOWCASE_ITEMS } from "@/lib/showcase";
import { ANIMATION_ITEMS } from "@/lib/animations";

export default function CreditsPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      <div className="studio-panel rounded-[24px] p-6 sm:p-8">
        <MaskHeading>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Credits
          </h1>
        </MaskHeading>
        <p className="mt-1.5 max-w-2xl text-sm text-[#8a8a93]">
          Every showcase image on Forge3D is a render of a 3D model published
          on Sketchfab under a Creative Commons Attribution license (via the
          Objaverse dataset). Attribution for all{" "}
          <AnimatedNumber value={SHOWCASE_ITEMS.length} /> models is listed
          below.
        </p>
      </div>

      <div className="studio-panel mt-6 divide-y divide-white/[0.07] overflow-hidden rounded-[20px]">
        {SHOWCASE_ITEMS.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between gap-3 px-5 py-3.5 transition hover:bg-white/[0.02] sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-3.5">
              <img
                src={item.image}
                alt={item.title}
                loading="lazy"
                className="h-11 w-11 shrink-0 rounded-xl border border-white/[0.08] bg-[#0a0a0c] object-contain p-1"
              />
              <p className="text-sm text-[#d4d4dc]">
                <span className="font-semibold text-white">{item.title}</span>{" "}
                by <span className="text-white">{item.author}</span>,{" "}
                <span className="font-mono text-xs text-[#8a8a93]">
                  {item.license}
                </span>
              </p>
            </div>

            <a
              href={item.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2a2a2f] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#35353c]"
            >
              <span>Source</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ))}
      </div>

      {ANIMATION_ITEMS.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-3 text-base font-semibold text-white">
            Animation Library Credits
          </h2>
          <div className="studio-panel divide-y divide-white/[0.07] overflow-hidden rounded-[20px]">
            {ANIMATION_ITEMS.map((anim) => (
              <div
                key={anim.id}
                className="flex flex-col justify-between gap-3 px-5 py-3.5 transition hover:bg-white/[0.02] sm:flex-row sm:items-center"
              >
                <p className="text-sm text-[#d4d4dc]">
                  <span className="font-semibold text-white">{anim.title}</span>{" "}
                  by <span className="text-white">{anim.author}</span>,{" "}
                  <span className="font-mono text-xs text-[#8a8a93]">
                    {anim.license}
                  </span>
                </p>

                <a
                  href={anim.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2a2a2f] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#35353c]"
                >
                  <span>Source</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
