import animationsData from "@/public/animations/index.json";

export type AnimationCategory =
  | "Dance"
  | "Idle"
  | "Walk/Run"
  | "Fun"
  | "Object FX";

export interface HumanoidAnimationEntry {
  id: string;
  title: string;
  category: AnimationCategory;
  file: string;
  license: string;
  author: string;
  source_url: string;
}

export const ANIMATION_CATEGORIES: AnimationCategory[] = [
  "Dance",
  "Idle",
  "Walk/Run",
  "Fun",
  "Object FX",
];

export const ANIMATION_ITEMS: HumanoidAnimationEntry[] =
  animationsData as HumanoidAnimationEntry[];
