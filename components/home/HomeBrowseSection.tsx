"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { ShowcaseItem } from "@/lib/showcase";
import { ShowcaseCard } from "@/components/home/ShowcaseCard";
import { AnimatedNumber } from "@/components/effects/AnimatedText";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

gsap.registerPlugin(Flip, ScrollTrigger);

const SORT_TABS = ["Featured", "Popular", "Recent"] as const;
type SortTab = (typeof SORT_TABS)[number];

export function SlidingPillGroup({
  options,
  activeValue,
  onSelect,
}: {
  options: readonly string[];
  activeValue: string;
  onSelect: (val: string) => void;
}) {
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useLayoutEffect(() => {
    const btn = btnRefs.current[activeValue];
    const indicator = indicatorRef.current;
    if (!btn || !indicator) return;

    const x = btn.offsetLeft;
    const w = btn.offsetWidth;

    if (reducedMotion) {
      indicator.style.transform = `translateX(${x}px)`;
      indicator.style.width = `${w}px`;
      return;
    }

    gsap.to(indicator, {
      x,
      width: w,
      duration: 0.45,
      ease: "expo.out",
    });
  }, [activeValue, options, reducedMotion]);

  return (
    <div ref={containerRef} className="relative flex shrink-0 items-center gap-1">
      <div
        ref={indicatorRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-full bg-[#2a2a30] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
      />
      {options.map((opt) => {
        const active = activeValue === opt;
        return (
          <button
            key={opt}
            ref={(el) => {
              btnRefs.current[opt] = el;
            }}
            type="button"
            onClick={() => onSelect(opt)}
            className={`relative z-10 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-200 ${
              active ? "text-white" : "text-[#8a8a93] hover:text-white"
            }`}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

export function HomeBrowseSection({
  items,
  categories,
}: {
  items: ShowcaseItem[];
  categories: string[];
}) {
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  const [sortTab, setSortTab] = useState<SortTab>("Featured");
  const [activeCategory, setActiveCategory] = useState<string>("All");

  const pillsBarRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);

  const displayedItems = useMemo(() => {
    const base =
      activeCategory === "All"
        ? items
        : items.filter((item) => item.category === activeCategory);

    if (sortTab === "Recent") {
      return [...base].reverse();
    }
    if (sortTab === "Popular") {
      const byCat = new Map<string, ShowcaseItem[]>();
      for (const item of base) {
        const list = byCat.get(item.category) || [];
        list.push(item);
        byCat.set(item.category, list);
      }
      const queues = Array.from(byCat.values());
      const interleaved: ShowcaseItem[] = [];
      let added = true;
      let round = 0;
      while (added) {
        added = false;
        for (const q of queues) {
          if (q[round]) {
            interleaved.push(q[round]);
            added = true;
          }
        }
        round++;
      }
      return interleaved;
    }
    return base;
  }, [items, activeCategory, sortTab]);

  // Initial staggered reveal synced after intro + ScrollTrigger batching
  useEffect(() => {
    if (reducedMotion || !gridRef.current) return;

    const runInitialReveal = () => {
      if (pillsBarRef.current) {
        gsap.fromTo(
          pillsBarRef.current,
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.6, delay: 0.45, ease: "expo.out" }
        );
      }

      const cards = Array.from(
        gridRef.current?.querySelectorAll(".showcase-card-item") || []
      );
      if (cards.length === 0) return;

      // Animate first 6 cards smoothly right after intro, rest on scroll
      const initialBatch = cards.slice(0, 6);
      gsap.fromTo(
        initialBatch,
        {
          opacity: 0,
          y: 26,
          filter: tier === "high" ? "blur(6px)" : "none",
        },
        {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          duration: 0.75,
          delay: 0.55,
          stagger: 0.06,
          ease: "expo.out",
          clearProps: "filter,transform",
        }
      );

      const scrollBatch = cards.slice(6);
      if (scrollBatch.length > 0) {
        gsap.set(scrollBatch, {
          opacity: 0,
          y: 26,
          filter: tier === "high" ? "blur(6px)" : "none",
        });
        ScrollTrigger.batch(scrollBatch, {
          start: "top 92%",
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              filter: "blur(0px)",
              duration: 0.7,
              stagger: 0.055,
              ease: "expo.out",
              clearProps: "filter,transform",
            });
          },
        });
      }
    };

    const alreadySeen = sessionStorage.getItem("forge3d_cinematic_seen");
    if (alreadySeen) {
      runInitialReveal();
      return;
    }

    window.addEventListener("forge3d:intro-open", runInitialReveal, {
      once: true,
    });
    return () =>
      window.removeEventListener("forge3d:intro-open", runInitialReveal);
  }, [reducedMotion, tier]);

  // Run GSAP FLIP animation whenever filter or sort changes
  useLayoutEffect(() => {
    const state = flipStateRef.current;
    if (!state || reducedMotion || !gridRef.current) {
      flipStateRef.current = null;
      return;
    }

    flipStateRef.current = null;
    Flip.from(state, {
      targets: gridRef.current.children,
      duration: 0.62,
      ease: "expo.out",
      stagger: 0.025,
      scale: true,
      onEnter: (elements) =>
        gsap.fromTo(
          elements,
          { opacity: 0, y: 18, scale: 0.94 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.55,
            stagger: 0.03,
            ease: "expo.out",
          }
        ),
    });
  }, [displayedItems, reducedMotion]);

  const handleFilterChange = (nextCategory: string) => {
    if (nextCategory === activeCategory) return;
    if (gridRef.current && !reducedMotion) {
      flipStateRef.current = Flip.getState(gridRef.current.children);
    }
    setActiveCategory(nextCategory);
  };

  const handleSortChange = (nextSort: string) => {
    if (nextSort === sortTab) return;
    if (gridRef.current && !reducedMotion) {
      flipStateRef.current = Flip.getState(gridRef.current.children);
    }
    setSortTab(nextSort as SortTab);
  };

  return (
    <section className="mt-6">
      {/* Exact Filter Pill Row with Sliding Active Pill */}
      <div
        ref={pillsBarRef}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <SlidingPillGroup
            options={SORT_TABS}
            activeValue={sortTab}
            onSelect={handleSortChange}
          />

          <span className="mx-1 h-4 w-px shrink-0 bg-white/[0.12]" />

          <SlidingPillGroup
            options={["All", ...categories]}
            activeValue={activeCategory}
            onSelect={handleFilterChange}
          />
        </div>

        <div className="hidden font-mono text-[11px] text-[#8a8a93] sm:block">
          <AnimatedNumber value={displayedItems.length} /> models
        </div>
      </div>

      {/* 3-per-row 16:10 Large Cards with FLIP + Scroll Reveal */}
      <div
        ref={gridRef}
        className="showcase-grid mt-5 grid grid-cols-1 gap-x-5 gap-y-7 md:grid-cols-2 xl:grid-cols-3"
      >
        {displayedItems.map((item, idx) => (
          <ShowcaseCard key={item.id} item={item} index={idx} />
        ))}
      </div>
    </section>
  );
}
