/**
 * Vivid, softly lit studio-gradient backdrops per showcase category
 * (kept for film frames, detail view, and transitions) plus deeper 3-color
 * product-studio themes for the showcase grid cards.
 */
export const CATEGORY_GRADIENTS: Record<string, string> = {
  Food: "bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.42)_0%,transparent_64%),linear-gradient(135deg,#fb923c_0%,#f97316_48%,#c2410c_100%)]",
  Objects:
    "bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.38)_0%,transparent_64%),linear-gradient(135deg,#60a5fa_0%,#4f46e5_52%,#312e81_100%)]",
  Fashion:
    "bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.38)_0%,transparent_64%),linear-gradient(135deg,#f472b6_0%,#c026d3_50%,#6b21a8_100%)]",
  Home: "bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.4)_0%,transparent_64%),linear-gradient(135deg,#34d399_0%,#0d9488_52%,#115e59_100%)]",
  Sports:
    "bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.4)_0%,transparent_64%),linear-gradient(135deg,#38bdf8_0%,#0284c7_52%,#1e3a8a_100%)]",
  Nature:
    "bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.38)_0%,transparent_64%),linear-gradient(135deg,#4ade80_0%,#16a34a_52%,#14532d_100%)]",
  Vehicles:
    "bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.38)_0%,transparent_64%),linear-gradient(135deg,#f87171_0%,#e11d48_50%,#881337_100%)]",
};

export function getCategoryGradient(category: string): string {
  return (
    CATEGORY_GRADIENTS[category] ||
    "bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.35)_0%,transparent_64%),linear-gradient(135deg,#818cf8_0%,#4f46e5_55%,#312e81_100%)]"
  );
}

export interface CardStudioTheme {
  backdropStyle: string;
  floorShadowColor: string;
  hoverBorderColor: string;
  hoverOuterGlow: string;
  rimGlowColor: string;
  accentColor: string;
}

const CARD_THEMES: Record<string, CardStudioTheme> = {
  // Food: warm amber -> deep orange -> burgundy
  Food: {
    backdropStyle:
      "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(254, 215, 140, 0.34) 0%, transparent 65%), radial-gradient(ellipse at center, transparent 46%, rgba(16, 4, 6, 0.62) 100%), linear-gradient(145deg, #d97706 0%, #9a3412 52%, #3f0d1c 100%)",
    floorShadowColor: "rgba(180, 72, 18, 0.88)",
    hoverBorderColor: "rgba(251, 191, 36, 0.85)",
    hoverOuterGlow: "0 28px 64px -8px rgba(245, 158, 11, 0.52)",
    rimGlowColor: "rgba(254, 215, 170, 0.45)",
    accentColor: "#fbbf24",
  },
  // Fashion: rose -> magenta -> deep plum
  Fashion: {
    backdropStyle:
      "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(251, 207, 232, 0.3) 0%, transparent 65%), radial-gradient(ellipse at center, transparent 46%, rgba(14, 4, 20, 0.64) 100%), linear-gradient(145deg, #e11d74 0%, #86198f 52%, #2b0938 100%)",
    floorShadowColor: "rgba(175, 28, 128, 0.88)",
    hoverBorderColor: "rgba(244, 114, 182, 0.85)",
    hoverOuterGlow: "0 28px 64px -8px rgba(236, 72, 153, 0.5)",
    rimGlowColor: "rgba(251, 207, 232, 0.44)",
    accentColor: "#f472b6",
  },
  // Home: soft teal -> emerald -> deep pine
  Home: {
    backdropStyle:
      "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(167, 243, 208, 0.3) 0%, transparent 65%), radial-gradient(ellipse at center, transparent 46%, rgba(3, 16, 12, 0.64) 100%), linear-gradient(145deg, #14b8a6 0%, #065f46 52%, #04221a 100%)",
    floorShadowColor: "rgba(12, 130, 108, 0.88)",
    hoverBorderColor: "rgba(45, 212, 191, 0.85)",
    hoverOuterGlow: "0 28px 64px -8px rgba(20, 184, 166, 0.48)",
    rimGlowColor: "rgba(167, 243, 208, 0.44)",
    accentColor: "#2dd4bf",
  },
  // Vehicles: crimson -> ruby -> near-black red
  Vehicles: {
    backdropStyle:
      "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(254, 202, 202, 0.28) 0%, transparent 65%), radial-gradient(ellipse at center, transparent 46%, rgba(12, 2, 4, 0.68) 100%), linear-gradient(145deg, #dc2626 0%, #7f1d1d 52%, #1d0609 100%)",
    floorShadowColor: "rgba(170, 26, 36, 0.88)",
    hoverBorderColor: "rgba(248, 113, 113, 0.85)",
    hoverOuterGlow: "0 28px 64px -8px rgba(239, 68, 68, 0.5)",
    rimGlowColor: "rgba(254, 202, 202, 0.44)",
    accentColor: "#f87171",
  },
  // Sports: electric blue -> indigo -> deep navy
  Sports: {
    backdropStyle:
      "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(191, 219, 254, 0.3) 0%, transparent 65%), radial-gradient(ellipse at center, transparent 46%, rgba(4, 7, 22, 0.66) 100%), linear-gradient(145deg, #2563eb 0%, #3730a3 52%, #080e2b 100%)",
    floorShadowColor: "rgba(37, 99, 235, 0.88)",
    hoverBorderColor: "rgba(96, 165, 250, 0.85)",
    hoverOuterGlow: "0 28px 64px -8px rgba(59, 130, 246, 0.52)",
    rimGlowColor: "rgba(191, 219, 254, 0.45)",
    accentColor: "#60a5fa",
  },
  // Objects: violet -> royal purple -> midnight
  Objects: {
    backdropStyle:
      "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(221, 214, 254, 0.3) 0%, transparent 65%), radial-gradient(ellipse at center, transparent 46%, rgba(8, 4, 20, 0.66) 100%), linear-gradient(145deg, #7c3aed 0%, #4c1d95 52%, #13092c 100%)",
    floorShadowColor: "rgba(115, 52, 225, 0.88)",
    hoverBorderColor: "rgba(167, 139, 250, 0.85)",
    hoverOuterGlow: "0 28px 64px -8px rgba(139, 92, 246, 0.52)",
    rimGlowColor: "rgba(221, 214, 254, 0.45)",
    accentColor: "#a78bfa",
  },
  // Nature: lime -> forest green -> dark moss
  Nature: {
    backdropStyle:
      "radial-gradient(ellipse 68% 58% at 50% 42%, rgba(217, 249, 157, 0.28) 0%, transparent 65%), radial-gradient(ellipse at center, transparent 46%, rgba(4, 14, 7, 0.66) 100%), linear-gradient(145deg, #65a30d 0%, #14532d 52%, #081f11 100%)",
    floorShadowColor: "rgba(74, 140, 24, 0.88)",
    hoverBorderColor: "rgba(163, 230, 53, 0.85)",
    hoverOuterGlow: "0 28px 64px -8px rgba(132, 204, 22, 0.48)",
    rimGlowColor: "rgba(217, 249, 157, 0.44)",
    accentColor: "#a3e635",
  },
};

export function getCardStudioTheme(category: string): CardStudioTheme {
  return CARD_THEMES[category] || CARD_THEMES.Objects;
}
