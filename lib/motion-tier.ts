"use client";

import { useEffect, useState } from "react";

export type MotionTier = "full" | "light" | "reduced";

export function detectMotionTier(): MotionTier {
  if (typeof window === "undefined") return "light";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return "reduced";
  }
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const narrow = window.innerWidth < 900;
  const lowCores =
    typeof navigator !== "undefined" &&
    typeof navigator.hardwareConcurrency === "number" &&
    navigator.hardwareConcurrency <= 4;

  if (coarse || narrow || lowCores) return "light";
  return "full";
}

export function useMotionTier(): MotionTier {
  const [tier, setTier] = useState<MotionTier>("light");

  useEffect(() => {
    const sync = () => setTier(detectMotionTier());
    queueMicrotask(sync);

    const mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqCoarse = window.matchMedia("(pointer: coarse)");
    mqReduce.addEventListener("change", sync);
    mqCoarse.addEventListener("change", sync);
    window.addEventListener("resize", sync);

    return () => {
      mqReduce.removeEventListener("change", sync);
      mqCoarse.removeEventListener("change", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  return tier;
}
