"use client";

import { useEffect, useState } from "react";

export type DeviceTier = "high" | "lite";

export function useDeviceTier(): { tier: DeviceTier; isMobile: boolean } {
  const [state, setState] = useState<{ tier: DeviceTier; isMobile: boolean }>({
    tier: "high",
    isMobile: false,
  });

  useEffect(() => {
    const check = () => {
      const mobile = window.innerWidth < 768;
      const lowCores =
        typeof navigator.hardwareConcurrency === "number" &&
        navigator.hardwareConcurrency <= 4;
      const saveData = Boolean(
        (navigator as Navigator & { connection?: { saveData?: boolean } })
          .connection?.saveData
      );
      setState({
        isMobile: mobile,
        tier: mobile || lowCores || saveData ? "lite" : "high",
      });
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  return state;
}
