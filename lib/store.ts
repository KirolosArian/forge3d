import type { GenerationFormat, JobStatusState } from "@/lib/engine";

/**
 * Server-side data store for jobs, saved models, and user credit balances.
 *
 * SECURITY:
 * - Credits and subscription tiers live strictly server-side here (or in your Postgres DB
 *   when DATABASE_URL is connected). They are NEVER stored in or trusted from cookies.
 * - Without a configured payment provider (STRIPE_SECRET_KEY), no endpoint can increment
 *   credits or upgrade plans.
 */

export interface GenerationJobRecord {
  id: string;
  remoteJobId?: string;
  imageName: string;
  format: GenerationFormat;
  status: JobStatusState;
  progress: number;
  stage: string;
  createdAt: string;
  modelUrls?: {
    glb?: string;
    obj?: string;
    stl?: string;
  };
  error?: string;
}

export interface SavedModelRecord {
  id: string;
  title: string;
  sourceImage: string;
  createdAt: string;
  formats: GenerationFormat[];
  polyCount?: number;
  modelUrls?: {
    glb?: string;
    obj?: string;
    stl?: string;
  };
}

export interface ServerAccountState {
  signedIn: boolean;
  email: string | null;
  plan: "Free" | "Pro" | "Studio";
  credits: number;
}

interface GlobalStoreState {
  jobs: Map<string, GenerationJobRecord>;
  models: Map<string, SavedModelRecord>;
  account: ServerAccountState;
}

const globalForStore = globalThis as unknown as {
  __forge3dStore?: GlobalStoreState;
};

function getStore(): GlobalStoreState {
  if (!globalForStore.__forge3dStore) {
    globalForStore.__forge3dStore = {
      jobs: new Map<string, GenerationJobRecord>(),
      models: new Map<string, SavedModelRecord>(),
      account: {
        signedIn: false,
        email: null,
        plan: "Free",
        credits: 0,
      },
    };
  }
  return globalForStore.__forge3dStore;
}

// TODO: Replace these in-memory methods with Postgres / Prisma / Drizzle queries when DATABASE_URL is set.
export function saveJobRecord(job: GenerationJobRecord): GenerationJobRecord {
  getStore().jobs.set(job.id, job);
  return job;
}

export function getJobRecord(id: string): GenerationJobRecord | undefined {
  return getStore().jobs.get(id);
}

export function listJobRecords(): GenerationJobRecord[] {
  return Array.from(getStore().jobs.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export function listSavedModels(): SavedModelRecord[] {
  return Array.from(getStore().models.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export function addSavedModel(model: SavedModelRecord): SavedModelRecord {
  getStore().models.set(model.id, model);
  return model;
}

export function deleteSavedModel(id: string): boolean {
  return getStore().models.delete(id);
}

export function getServerAccount(): ServerAccountState {
  return { ...getStore().account };
}
