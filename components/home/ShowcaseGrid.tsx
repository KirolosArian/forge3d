"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Layers } from "lucide-react";
import type { ShowcaseItem } from "@/lib/showcase";
import { useReducedMotion } from "@/hooks/useReducedMotion";

interface ShowcaseGridProps {
  items: ShowcaseItem[];
  categories: string[];
}

export function ShowcaseGrid({ items, categories }: ShowcaseGridProps) {
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const reducedMotion = useReducedMotion();

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: items.length };
    for (const item of items) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [items]);

  const filtered = useMemo(() => {
    const list =
      activeCategory === "All"
        ? items
        : items.filter((item) => item.category === activeCategory);
    return list.slice(0, 12);
  }, [items, activeCategory]);

  const handleCardMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (reducedMotion) return;
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `perspective(900px) rotateX(${(-py * 7).toFixed(2)}deg) rotateY(${(px * 7).toFixed(2)}deg) translateY(-4px)`;
  };

  const handleCardLeave = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.currentTarget.style.transform =
      "perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)";
  };

  return (
    <section className="mx-auto max-w-7xl px-6 py-20">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <div className="inline-flex items-center gap-2 font-mono text-xs tracking-widest text-[#36f0d8] uppercase">
            <Layers className="h-3.5 w-3.5" />
            <span>Model Showcase</span>
          </div>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Explore real 3D reference objects
          </h2>
          <p className="mt-2 max-w-xl text-sm text-[#9ba3b4]">
            Filter by category and open any reference model directly inside the
            Forge3D Studio.
          </p>
        </div>

        <Link
          href="/explore"
          className="inline-flex items-center gap-2 self-start rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:border-[#36f0d8]/50 hover:bg-white/10"
        >
          <span>View all {items.length} models</span>
          <ArrowUpRight className="h-4 w-4 text-[#36f0d8]" />
        </Link>
      </div>

      {/* Dynamic Category Chips from showcase.json */}
      <div
        role="tablist"
        aria-label="Filter showcase by category"
        className="no-scrollbar mt-8 flex items-center gap-2 overflow-x-auto pb-2"
      >
        {["All", ...categories].map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-all duration-200 ${
                active
                  ? "bg-[#36f0d8] text-[#050609] shadow-[0_0_24px_rgba(54,240,216,0.3)]"
                  : "glass-pill text-[#9ba3b4] hover:border-white/25 hover:text-white"
              }`}
            >
              <span>{cat}</span>
              <span
                className={`font-mono text-[10px] ${
                  active ? "text-[#050609]/80" : "text-[#626b7d]"
                }`}
              >
                {categoryCounts[cat] || 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Large Interactive Showcase Cards (NO author names shown) */}
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((item) => (
          <Link
            key={item.id}
            href={`/studio?example=${encodeURIComponent(item.id)}`}
            onMouseMove={handleCardMove}
            onMouseLeave={handleCardLeave}
            className="group glass-panel relative overflow-hidden rounded-3xl transition-all duration-300 will-change-transform hover:border-[#36f0d8]/45 hover:shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#090b10]">
              <img
                src={item.image}
                alt={item.title}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090e] via-transparent to-transparent opacity-80" />
              <span className="absolute top-4 left-4 rounded-full border border-white/15 bg-black/55 px-3 py-1 font-mono text-[10px] tracking-wider text-[#36f0d8] uppercase backdrop-blur-md">
                {item.category}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 p-5">
              <div className="min-w-0">
                <h3 className="truncate font-[family-name:var(--font-display)] text-lg font-semibold text-white">
                  {item.title}
                </h3>
                <p className="mt-0.5 text-xs text-[#8e95a5]">
                  Open image in Studio
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/5 text-white transition group-hover:border-[#36f0d8] group-hover:bg-[#36f0d8] group-hover:text-[#050609]">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
