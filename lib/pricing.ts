import type { GenerationOptions, PlanId } from "./types";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceUsd: number | null;
  yearlyMonthlyPriceUsd: number | null;
  monthlyCredits: number;
  maxConcurrentJobs: number;
  commercialRights: boolean;
  apiAccess: boolean;
  priorityQueue: boolean;
  features: string[];
  highlighted?: boolean;
}

export const PLANS: PlanDefinition[] = [
  {
    id: "free",
    name: "Starter",
    tagline: "Try Image & Text to 3D with monthly free credits.",
    monthlyPriceUsd: 0,
    yearlyMonthlyPriceUsd: 0,
    monthlyCredits: 200,
    maxConcurrentJobs: 1,
    commercialRights: false,
    apiAccess: false,
    priorityQueue: false,
    features: [
      "200 free credits every month",
      "Image to 3D & Text to 3D",
      "Standard quality & 1K textures",
      "GLB, OBJ & STL downloads",
      "CC BY 4.0 personal license",
    ],
  },
  {
    id: "creator",
    name: "Creator",
    tagline: "For indie makers, 3D artists, and game builders.",
    monthlyPriceUsd: 19,
    yearlyMonthlyPriceUsd: 15,
    monthlyCredits: 1500,
    maxConcurrentJobs: 3,
    commercialRights: true,
    apiAccess: true,
    priorityQueue: true,
    highlighted: true,
    features: [
      "1,500 credits per month",
      "Full commercial ownership & private models",
      "Ultra geometry & 2K / 4K PBR maps",
      "Quad retopology & auto-rigging preview",
      "Developer REST API access",
    ],
  },
  {
    id: "pro",
    name: "Pro Studio",
    tagline: "High-volume pipelines, fastest queue & multi-view.",
    monthlyPriceUsd: 49,
    yearlyMonthlyPriceUsd: 39,
    monthlyCredits: 5000,
    maxConcurrentJobs: 8,
    commercialRights: true,
    apiAccess: true,
    priorityQueue: true,
    features: [
      "5,000 credits per month",
      "8 concurrent GPU generations",
      "Priority Modal GPU queue",
      "Multi-view Image to 3D & AI retexturing",
      "Commercial team-ready asset rights",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Dedicated GPUs, custom models & SLA guarantees.",
    monthlyPriceUsd: null,
    yearlyMonthlyPriceUsd: null,
    monthlyCredits: 25000,
    maxConcurrentJobs: 25,
    commercialRights: true,
    apiAccess: true,
    priorityQueue: true,
    features: [
      "Custom monthly credit pools (25,000+)",
      "Dedicated Modal GPU endpoints",
      "SAML SSO & shared team vaults",
      "Custom fine-tuned 3D style weights",
      "99.9% uptime SLA & priority support",
    ],
  },
];

export interface CreditPack {
  id: "pack_500" | "pack_2000" | "pack_10000";
  name: string;
  credits: number;
  priceUsd: number;
  badge?: string;
}

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: "pack_500",
    name: "Booster Pack",
    credits: 500,
    priceUsd: 9,
  },
  {
    id: "pack_2000",
    name: "Studio Pack",
    credits: 2000,
    priceUsd: 29,
    badge: "Best Value",
  },
  {
    id: "pack_10000",
    name: "Factory Pack",
    credits: 10000,
    priceUsd: 119,
  },
];

export function calculateJobCreditCost(options: GenerationOptions): number {
  let base = options.mode === "retexture" ? 12 : 15;
  if (options.quality === "draft") base = options.mode === "retexture" ? 8 : 10;
  if (options.quality === "standard") base = options.mode === "retexture" ? 12 : 20;
  if (options.quality === "ultra") base = options.mode === "retexture" ? 18 : 35;

  const textureAddon = options.textureResolution === 4096 ? 10 : options.textureResolution === 2048 ? 5 : 0;
  const quadAddon = options.topology === "quad" ? 5 : 0;
  return base + textureAddon + quadAddon;
}

export const CREDIT_COST_TABLE = [
  { action: "Draft 3D Model (Image or Text)", credits: "10 credits", notes: "Fast preview geometry + 1K map" },
  { action: "Standard 3D Model", credits: "20–25 credits", notes: "Clean mesh + PBR textures" },
  { action: "Ultra High-Detail Model", credits: "35–50 credits", notes: "4K maps & quad retopology" },
  { action: "AI Retexture Existing Model", credits: "8–18 credits", notes: "New PBR albedo, roughness & normal" },
  { action: "Failed Generation", credits: "0 credits", notes: "Credits are automatically refunded" },
];
