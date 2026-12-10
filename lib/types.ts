export type CreationMode = "image" | "text" | "retexture";

export type OutputFormat = "glb" | "obj" | "stl";

export type QualityTier = "draft" | "standard" | "ultra";

export type TopologyType = "triangle" | "quad";

export type PolycountTarget = "auto" | "5k" | "20k" | "50k";

export type TextureResolution = 1024 | 2048 | 4096;

export type SymmetryMode = "auto" | "bilateral" | "off";

export type StylePreset =
  | "realistic"
  | "stylized"
  | "hard_surface"
  | "sculpt"
  | "low_poly";

export type RigMotionPreset = "none" | "turntable" | "idle_float" | "walk_cycle";

export interface GenerationOptions {
  mode: CreationMode;
  format: OutputFormat;
  quality: QualityTier;
  topology: TopologyType;
  polycount: PolycountTarget;
  textureResolution: TextureResolution;
  removeBackground: boolean;
  symmetry: SymmetryMode;
  stylePreset: StylePreset;
  pbrMaps: boolean;
}

export type JobStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled";

export type PipelineStage =
  | "preparing"
  | "analyzing"
  | "building_geometry"
  | "refining_mesh"
  | "baking_textures"
  | "completed"
  | "failed"
  | "cancelled";

export interface ModelStats {
  vertices: number;
  faces: number;
  fileSizeBytes: number;
  inferenceSeconds: number;
}

export interface EngineErrorPayload {
  code: string;
  message: string;
  retryable: boolean;
}

export interface EngineSubmitInput {
  mode: CreationMode;
  /** Primary image data URL (required for image mode) */
  imageDataUrl?: string;
  /** Optional multi-view side/back reference images */
  extraViewUrls?: string[];
  filename?: string;
  mimeType?: string;
  /** Text prompt (required for text or retexture mode) */
  prompt?: string;
  negativePrompt?: string;
  options: GenerationOptions;
  /** Explicit preview flag when user runs a local preview while Modal is in standby */
  simulation?: boolean;
}

export interface EngineSubmitResult {
  jobId: string;
  status: JobStatus;
  stage: PipelineStage;
  stageLabel: string;
  progress: number;
  createdAt: string;
  creditsCharged: number;
  mode: "modal" | "simulation";
}

export interface EngineStatusResult {
  jobId: string;
  status: JobStatus;
  stage: PipelineStage;
  stageLabel: string;
  progress: number;
  modelUrl?: string;
  simulationPreset?: string;
  format: OutputFormat;
  stats?: ModelStats;
  error?: EngineErrorPayload;
  updatedAt: string;
  mode: "modal" | "simulation";
}

export type PlanId = "free" | "creator" | "pro" | "enterprise";

export interface CreditTransaction {
  id: string;
  amount: number; // positive = grant/refund, negative = usage
  reason: string;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  label: string;
  prefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  plan: PlanId;
  billingCycle: "monthly" | "yearly";
  credits: number;
  monthlyAllowance: number;
  isGuest: boolean;
  createdAt: string;
  transactions: CreditTransaction[];
  apiKeys: ApiKeyRecord[];
}

export interface AssetRecord {
  id: string;
  name: string;
  creationMode: CreationMode;
  prompt?: string;
  sourceImageDataUrl?: string;
  createdAt: string;
  status: JobStatus;
  format: OutputFormat;
  options: GenerationOptions;
  modelUrl?: string;
  simulationPreset?: string;
  stats?: ModelStats;
  engineMode: "modal" | "simulation";
  favorite?: boolean;
  isPublic?: boolean;
  creditsUsed?: number;
  errorMessage?: string;
}

export interface CommunityModel {
  id: string;
  title: string;
  creator: string;
  category:
    | "Characters"
    | "Sci-Fi"
    | "Vehicles"
    | "Architecture"
    | "Props"
    | "Nature"
    | "3D Print";
  creationMode: CreationMode;
  prompt: string;
  stylePreset: StylePreset;
  specimenPreset: "relic" | "gauntlet" | "monolith" | "orbital" | "mech" | "creature";
  accentHex: string;
  likes: number;
  downloads: number;
  vertices: number;
  faces: number;
  format: OutputFormat;
  createdAt: string;
}

export interface ServicesStatusResult {
  modal: { configured: boolean; apiKeySet: boolean };
  auth: { secretSet: boolean; googleOAuth: boolean; githubOAuth: boolean };
  billing: { stripeConfigured: boolean; webhookSet: boolean };
  database: { configured: boolean };
  storage: { configured: boolean };
  checkedAt: string;
}
