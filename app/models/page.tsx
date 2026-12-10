"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Box, Database, Trash2, Plus } from "lucide-react";
import { MaskHeading } from "@/components/effects/AnimatedText";
import type { SavedModelRecord } from "@/lib/store";

export default function MyModelsPage() {
  const [models, setModels] = useState<SavedModelRecord[]>([]);
  const [dbConfigured, setDbConfigured] = useState<boolean | null>(null);
  const [storageConfigured, setStorageConfigured] = useState<boolean | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  const refreshModels = () => {
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => {
        setModels(Array.isArray(data.models) ? data.models : []);
        setDbConfigured(Boolean(data.databaseConfigured));
        setStorageConfigured(Boolean(data.storageConfigured));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setModels(Array.isArray(data.models) ? data.models : []);
        setDbConfigured(Boolean(data.databaseConfigured));
        setStorageConfigured(Boolean(data.storageConfigured));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDelete = async (id: string) => {
    await fetch(`/api/models?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    refreshModels();
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      <div className="studio-panel flex flex-col justify-between gap-4 rounded-[24px] p-6 sm:flex-row sm:items-center">
        <div>
          <MaskHeading>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              My Models
            </h1>
          </MaskHeading>
          <p className="mt-1 text-sm text-[#8a8a93]">
            Generated and saved 3D models ready for GLB, OBJ, and STL download.
          </p>
        </div>

        <Link
          href="/studio"
          className="inline-flex items-center gap-2 self-start rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0a0a0a] transition hover:bg-white/90"
        >
          <Plus className="h-4 w-4" />
          <span>New model</span>
        </Link>
      </div>

      {(!dbConfigured || !storageConfigured) && !loading && (
        <div className="studio-panel mt-5 flex flex-col justify-between gap-3 rounded-[20px] p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="text-xs font-semibold text-white">
                Database &amp; object storage not connected
              </p>
              <p className="mt-0.5 text-xs text-[#8a8a93]">
                Set <code className="text-white">DATABASE_URL</code> and{" "}
                <code className="text-white">BLOB_READ_WRITE_TOKEN</code> (or S3
                keys) to save models across sessions.
              </p>
            </div>
          </div>
          <Link
            href="/docs"
            className="shrink-0 rounded-full bg-[#2a2a2f] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#35353c]"
          >
            Setup Guide
          </Link>
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <div
              key={n}
              className="studio-panel aspect-[16/10] animate-pulse rounded-[16px]"
            />
          ))}
        </div>
      ) : models.length === 0 ? (
        <div className="studio-panel mt-6 flex flex-col items-center justify-center rounded-[24px] p-14 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.04] text-white">
            <Box className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-white">
            No saved models yet
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-[#8a8a93]">
            Create a 3D model in Studio once your Modal engine and storage
            provider are connected.
          </p>
          <Link
            href="/studio"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0a0a0a] hover:bg-white/90"
          >
            Open Studio
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {models.map((model) => (
            <div key={model.id} className="studio-panel rounded-[16px] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {model.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#8a8a93]">
                    {new Date(model.createdAt).toLocaleDateString()}
                    {model.polyCount
                      ? ` · ${model.polyCount.toLocaleString()} tris`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Delete model"
                  onClick={() => handleDelete(model.id)}
                  className="rounded-lg border border-white/[0.08] p-2 text-[#8a8a93] hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
