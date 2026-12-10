"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Box,
  Check,
  Download,
  Edit3,
  Eye,
  FolderOpen,
  Globe,
  Lock,
  Search,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { useAppShell } from "@/components/AppShellContext";
import {
  SpatialStageSection,
  SpatialSurface,
} from "@/components/SpatialPrimitives";
import {
  clearUserAssets,
  deleteUserAsset,
  listUserAssets,
  saveUserAsset,
} from "@/lib/asset-store";
import type { AssetRecord } from "@/lib/types";

export default function AssetsPage() {
  const { showToast } = useAppShell();
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<
    "all" | "completed" | "favorites" | "failed"
  >("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    listUserAssets().then(setAssets).catch(() => undefined);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (filter === "completed" && a.status !== "completed") return false;
      if (filter === "favorites" && !a.favorite) return false;
      if (
        filter === "failed" &&
        a.status !== "failed" &&
        a.status !== "cancelled"
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        (a.prompt ?? "").toLowerCase().includes(q) ||
        a.format.toLowerCase().includes(q)
      );
    });
  }, [assets, query, filter]);

  const toggleFavorite = async (rec: AssetRecord) => {
    const updated = { ...rec, favorite: !rec.favorite };
    await saveUserAsset(updated);
    setAssets((prev) => prev.map((a) => (a.id === rec.id ? updated : a)));
  };

  const togglePublic = async (rec: AssetRecord) => {
    const updated = { ...rec, isPublic: !rec.isPublic };
    await saveUserAsset(updated);
    setAssets((prev) => prev.map((a) => (a.id === rec.id ? updated : a)));
    showToast(
      updated.isPublic
        ? `"${rec.name}" marked public for community showcase.`
        : `"${rec.name}" set to private.`
    );
  };

  const saveRename = async (rec: AssetRecord) => {
    const nextName = draftName.trim() || rec.name;
    const updated = { ...rec, name: nextName };
    await saveUserAsset(updated);
    setAssets((prev) => prev.map((a) => (a.id === rec.id ? updated : a)));
    setEditingId(null);
  };

  const handleDelete = async (id: string) => {
    await deleteUserAsset(id);
    setAssets((prev) => prev.filter((a) => a.id !== id));
    showToast("Model deleted.");
  };

  const handleClearAll = async () => {
    await clearUserAssets();
    setAssets([]);
    setConfirmClear(false);
    showToast("Cleared all saved models.");
  };

  return (
    <div className="mx-auto max-w-[1560px] px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#f5b963]">
            My Models
          </p>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold text-white">
            Your 3D Model Library ({assets.length})
          </h1>
          <p className="mt-1 text-sm text-[#94a3b8]">
            Manage, rename, inspect, and re-download every 3D model you create.
          </p>
        </div>

        <Link
          href="/studio"
          className="btn-future inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f5b963] to-[#ffd89b] px-4 py-2.5 text-xs font-bold text-[#05070e]"
        >
          <Sparkles className="h-4 w-4" />
          New 3D Model
        </Link>
      </div>

      {assets.length === 0 ? (
        <SpatialSurface
          tiltStrength={4}
          levitate="a"
          className="rounded-3xl p-12 text-center flex flex-col items-center justify-center min-h-[380px]"
        >
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#f5b963]/35 bg-[#f5b963]/10 text-[#ffd89b] z-layer-2">
            <FolderOpen className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-white z-layer-1">
            No models yet
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#94a3b8] z-layer-1">
            Head into Studio to generate your first 3D model from an image or
            text prompt. Everything you create is saved right here.
          </p>
          <Link
            href="/studio"
            className="btn-future mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f5b963] to-[#ffd89b] px-5 py-2.5 text-sm font-bold text-[#05070e] z-layer-2"
          >
            Open Studio
          </Link>
        </SpatialSurface>
      ) : (
        <SpatialSurface
          tiltStrength={2}
          clickRipple={false}
          className="rounded-3xl p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94a3b8]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search your models..."
                  className="w-52 rounded-xl border border-white/15 bg-black/45 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-[#94a3b8]"
                />
              </div>

              <div className="flex items-center rounded-xl border border-white/10 bg-black/35 p-0.5">
                {(["all", "completed", "favorites", "failed"] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilter(tab)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] capitalize cursor-pointer ${
                        filter === tab
                          ? "bg-white/15 text-white"
                          : "text-[#94a3b8] hover:text-white"
                      }`}
                    >
                      {tab}
                    </button>
                  )
                )}
              </div>
            </div>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-950/25 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-950/45 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete All
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-rose-400/45 bg-rose-950/60 px-3 py-1 text-xs">
                <span className="text-rose-100">Delete all models?</span>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="rounded bg-rose-500 px-2 py-0.5 font-semibold text-white cursor-pointer"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-white/80 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#94a3b8]">
              No models match your current filter.
            </div>
          ) : (
            <SpatialStageSection className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.map((rec, idx) => {
                const isEditing = editingId === rec.id;
                const ok = rec.status === "completed";
                return (
                  <SpatialSurface
                    key={rec.id}
                    tiltStrength={8}
                    levitate={idx % 2 === 0 ? "a" : "b"}
                    className="flex flex-col justify-between rounded-2xl overflow-hidden"
                  >
                    <div className="relative aspect-[16/10] bg-black/50 flex items-center justify-center">
                      {rec.sourceImageDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={rec.sourceImageDataUrl}
                          alt={rec.name}
                          className="h-full w-full object-contain p-2 z-layer-1"
                        />
                      ) : (
                        <Box className="h-10 w-10 text-[#f5b963] z-layer-1" />
                      )}

                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-layer-2">
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase border backdrop-blur-md ${
                            ok
                              ? "border-emerald-400/40 bg-emerald-950/70 text-emerald-200"
                              : "border-rose-400/40 bg-rose-950/70 text-rose-200"
                          }`}
                        >
                          {rec.status}
                        </span>
                        <span className="rounded-full border border-white/15 bg-black/65 px-2 py-0.5 font-mono text-[10px] uppercase text-white/85">
                          .{rec.format}
                        </span>
                      </div>

                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 z-layer-2">
                        <button
                          type="button"
                          onClick={() => toggleFavorite(rec)}
                          aria-label="Favorite model"
                          className="rounded-lg bg-black/65 p-1.5 text-white/80 hover:text-[#f5b963] cursor-pointer"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              rec.favorite
                                ? "fill-[#f5b963] text-[#f5b963]"
                                : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePublic(rec)}
                          title={rec.isPublic ? "Public" : "Private"}
                          aria-label="Toggle visibility"
                          className="rounded-lg bg-black/65 p-1.5 text-white/80 hover:text-[#67e8f9] cursor-pointer"
                        >
                          {rec.isPublic ? (
                            <Globe className="h-3.5 w-3.5 text-[#67e8f9]" />
                          ) : (
                            <Lock className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="p-4 space-y-3 z-layer-1">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") saveRename(rec);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            autoFocus
                            className="w-full rounded-lg border border-[#f5b963] bg-black/60 px-2 py-1 text-xs text-white"
                          />
                          <button
                            type="button"
                            onClick={() => saveRename(rec)}
                            className="rounded-lg bg-[#f5b963] p-1.5 text-black cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="truncate text-sm font-semibold text-white">
                            {rec.name}
                          </h2>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(rec.id);
                              setDraftName(rec.name);
                            }}
                            aria-label={`Rename ${rec.name}`}
                            className="text-[#94a3b8] hover:text-white cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] font-mono text-[#94a3b8]">
                        <span>{rec.creationMode} to 3D</span>
                        <span>
                          {rec.stats
                            ? `${rec.stats.faces.toLocaleString()} tris`
                            : new Date(rec.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                        {ok && (
                          <Link
                            href={`/studio?asset=${encodeURIComponent(rec.id)}`}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#f5b963]/40 bg-[#f5b963]/15 py-1.5 text-xs font-medium text-[#ffd89b] hover:bg-[#f5b963]/25"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Open in Studio
                          </Link>
                        )}
                        {ok && rec.modelUrl && (
                          <a
                            href={rec.modelUrl}
                            download={`${rec.name}.${rec.format}`}
                            className="rounded-lg border border-white/15 bg-black/45 p-1.5 text-white hover:border-white/35"
                            title="Download"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(rec.id)}
                          aria-label={`Delete ${rec.name}`}
                          className="rounded-lg border border-white/10 p-1.5 text-[#94a3b8] hover:border-rose-400/40 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </SpatialSurface>
                );
              })}
            </SpatialStageSection>
          )}
        </SpatialSurface>
      )}
    </div>
  );
}
