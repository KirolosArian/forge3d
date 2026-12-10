"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ArrowLeft, ArrowRight, ExternalLink, Sparkles } from "lucide-react";
import type { ShowcaseItem } from "@/lib/showcase";
import { getCategoryGradient } from "@/lib/card-gradients";
import { ShowcaseCard } from "@/components/home/ShowcaseCard";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export function ModelDetailView({
  model,
  related,
}: {
  model: ShowcaseItem;
  related: ShowcaseItem[];
}) {
  const reducedMotion = useReducedMotion();
  const navBarRef = useRef<HTMLDivElement>(null);
  const detailsColRef = useRef<HTMLDivElement>(null);
  const relatedRef = useRef<HTMLElement>(null);

  // Continuous shot handoff: image stays sharp in place while title, buttons & details fade up around it
  useEffect(() => {
    let matched = false;
    try {
      const pendingId = sessionStorage.getItem("forge3d_projector_handoff");
      if (pendingId === model.id) {
        matched = true;
        sessionStorage.removeItem("forge3d_projector_handoff");
      }
    } catch {
      // Ignore storage error
    }

    if (!matched || reducedMotion) return;

    const tl = gsap.timeline();
    if (navBarRef.current) {
      tl.fromTo(
        navBarRef.current,
        { opacity: 0, y: -10 },
        { opacity: 1, y: 0, duration: 0.45, delay: 0.25, ease: "expo.out" },
        0
      );
    }
    if (detailsColRef.current) {
      tl.fromTo(
        detailsColRef.current.children,
        { opacity: 0, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.52,
          delay: 0.26,
          stagger: 0.06,
          ease: "expo.out",
        },
        0
      );
    }
    if (relatedRef.current) {
      tl.fromTo(
        relatedRef.current,
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 0.55, delay: 0.36, ease: "expo.out" },
        0
      );
    }

    return () => {
      tl.kill();
    };
  }, [model.id, reducedMotion]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      <div ref={navBarRef} className="mb-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-[#1a1a1f] px-3.5 py-1.5 text-xs font-medium text-[#d4d4dc] transition hover:bg-[#27272e] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Home</span>
        </Link>

        <Link
          href="/explore"
          className="text-xs text-[#8a8a93] transition hover:text-white"
        >
          Explore all models
        </Link>
      </div>

      {/* Main Model Showcase Panel */}
      <div className="studio-panel overflow-hidden rounded-[24px] p-4 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          {/* Big Centered Model Image stays sharp in place for continuous shot */}
          <div
            id="model-hero-frame"
            className={`relative aspect-[16/10] w-full overflow-hidden rounded-[20px] border border-white/[0.1] lg:col-span-8 ${getCategoryGradient(
              model.category
            )}`}
          >
            <img
              src={model.image}
              alt={model.title}
              className="h-full w-full object-contain p-8 drop-shadow-[0_28px_42px_rgba(0,0,0,0.48)]"
            />
          </div>

          {/* Title, Buttons & Details fade up cleanly around the image */}
          <div
            ref={detailsColRef}
            className="flex flex-col justify-between gap-6 lg:col-span-4 lg:px-2"
          >
            <div>
              <span className="inline-block rounded-full bg-[#2a2a30] px-3 py-1 text-xs font-medium text-white">
                {model.category}
              </span>

              <h1 className="mt-3 text-3xl font-bold tracking-tight text-white">
                {model.title}
              </h1>

              <p className="mt-3 text-sm leading-relaxed text-[#8a8a93]">
                Open this reference image in the Forge3D Studio to run the
                Image-to-3D pipeline, inspect geometry, and export GLB, OBJ, or
                STL.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={`/studio?example=${encodeURIComponent(model.id)}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-xs font-semibold text-[#0a0a0a] transition hover:bg-white/90"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Try in Studio</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Small CC-BY Credit Text */}
            <div className="border-t border-white/[0.08] pt-4 text-xs text-[#8a8a93]">
              <p>
                {model.original_title || model.title} by{" "}
                <span className="text-white">{model.author}</span>,{" "}
                <span className="font-mono">{model.license}</span>
              </p>
              <a
                href={model.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#8a8a93] underline decoration-white/20 underline-offset-4 transition hover:text-white"
              >
                <span>View original on Sketchfab</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Related Models in Category */}
      {related.length > 0 && (
        <section ref={relatedRef} className="mt-8">
          <h2 className="mb-4 text-sm font-semibold text-white">
            More in {model.category}
          </h2>
          <div className="grid grid-cols-1 gap-x-5 gap-y-7 md:grid-cols-2 xl:grid-cols-3">
            {related.map((item) => (
              <ShowcaseCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
