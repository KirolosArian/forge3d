"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "@/hooks/useReducedMotion";

gsap.registerPlugin(ScrollTrigger);

/**
 * Reveals headline text using a clean bottom-to-top mask wipe with expo.out easing.
 */
export function MaskHeading({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion || !innerRef.current || !wrapRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        innerRef.current,
        { yPercent: 110, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.85,
          delay,
          ease: "expo.out",
          scrollTrigger: {
            trigger: wrapRef.current,
            start: "top 92%",
            once: true,
          },
        }
      );
    }, wrapRef);
    return () => ctx.revert();
  }, [reducedMotion, delay]);

  return (
    <div ref={wrapRef} className="overflow-hidden">
      <div ref={innerRef} className={className}>
        {children}
      </div>
    </div>
  );
}

/**
 * Smoothly counts from 0 to `value` when mounted/visible using expo.out easing.
 */
export function AnimatedNumber({
  value,
  suffix = "",
  className = "",
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(reducedMotion ? value : 0);
  const elRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (reducedMotion) return;
    const obj = { val: 0 };
    const tween = gsap.to(obj, {
      val: value,
      duration: 1.0,
      ease: "expo.out",
      onUpdate: () => setDisplay(Math.round(obj.val)),
    });
    return () => {
      tween.kill();
    };
  }, [value, reducedMotion]);

  return (
    <span ref={elRef} className={className}>
      {(reducedMotion ? value : display).toLocaleString()}
      {suffix}
    </span>
  );
}

/**
 * Letter-by-letter typing reveal for subtle status and telemetry labels.
 */
export function TypingLabel({
  text,
  className = "",
  speedMs = 24,
}: {
  text: string;
  className?: string;
  speedMs?: number;
}) {
  const reducedMotion = useReducedMotion();
  const [length, setLength] = useState(reducedMotion ? text.length : 0);

  useEffect(() => {
    if (reducedMotion) return;
    let current = 0;
    const id = setInterval(() => {
      current += 1;
      setLength(current);
      if (current >= text.length) clearInterval(id);
    }, speedMs);
    return () => clearInterval(id);
  }, [text, speedMs, reducedMotion]);

  return (
    <span className={className}>
      {reducedMotion ? text : text.slice(0, length)}
    </span>
  );
}
