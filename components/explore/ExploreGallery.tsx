"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { Search } from "lucide-react";
import type { ShowcaseItem } from "@/lib/showcase";
import { ShowcaseCard } from "@/components/home/ShowcaseCard";
import { SlidingPillGroup } from "@/components/home/HomeBrowseSection";
import {
  AnimatedNumber,
  MaskHeading,
  TypingLabel,
} from "@/components/effects/AnimatedText";
import { useReducedMotion } from "@/hooks/useReducedMotion";

gsap.registerPlugin(Flip);

export function ExploreGallery({
  items,
  categories,
}: {
  items: ShowcaseItem[];
  categories: string[];
}) {
  const reducedMotion = useReducedMotion();
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");

  const gridRef = useRef<HTMLDivElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const catMatch = category === "All" || item.category === category;
      const textMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [items, category, query]);

  useLayoutEffect(() => {
    const state = flipStateRef.current;
    if (!state || reducedMotion || !gridRef.current) {
      flipStateRef.current = null;
      return;
    }
    flipStateRef.current = null;
    Flip.from(state, {
      targets: gridRef.current.children,
      duration: 0.6,
      ease: "expo.out",
      stagger: 0.02,
      scale: true,
    });
  }, [filtered, reducedMotion]);

  const handleCategoryChange = (next: string) => {
    if (next === category) return;
    if (gridRef.current && !reducedMotion) {
      flipStateRef.current = Flip.getState(gridRef.current.children);
    }
    setCategory(next);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      <div className="studio-panel flex flex-col justify-between gap-4 rounded-[24px] p-6 sm:flex-row sm:items-end">
        <div>
          <MaskHeading>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Explore
            </h1>
          </MaskHeading>
          <p className="mt-1 text-sm text-[#8a8a93]">
            <AnimatedNumber value={items.length} /> reference 3D models across{" "}
            <AnimatedNumber value={categories.length} /> categories.{" "}
            <TypingLabel text="Click any card to open it in Studio." />
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5c5c64]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search models..."
            aria-label="Search models"
            className="w-full rounded-full border border-white/[0.1] bg-[#0a0a0c] py-2 pr-4 pl-10 text-xs text-white placeholder-[#5c5c64] outline-none focus:border-white/30"
          />
        </div>
      </div>

      {/* Sliding Category Pills */}
      <div className="no-scrollbar mt-5 flex items-center gap-2 overflow-x-auto pb-2">
        <SlidingPillGroup
          options={["All", ...categories]}
          activeValue={category}
          onSelect={handleCategoryChange}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="studio-panel mt-6 rounded-[20px] p-12 text-center text-sm text-[#8a8a93]">
          No models match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div
          ref={gridRef}
          className="showcase-grid mt-5 grid grid-cols-1 gap-x-5 gap-y-7 md:grid-cols-2 xl:grid-cols-3"
        >
          {filtered.map((item, idx) => (
            <ShowcaseCard key={item.id} item={item} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
}
