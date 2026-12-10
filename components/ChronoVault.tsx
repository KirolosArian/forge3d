"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  Box,
  Check,
  Download,
  Edit3,
  Eye,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { HistoryRecord } from "@/lib/types";

interface ChronoVaultProps {
  records: HistoryRecord[];
  onOpenRecord: (record: HistoryRecord) => void;
  onRenameRecord: (id: string, nextName: string) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onGoToChamber: () => void;
}

export default function ChronoVault({
  records,
  onOpenRecord,
  onRenameRecord,
  onDeleteRecord,
  onClearAll,
  onGoToChamber,
}: ChronoVaultProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "completed" | "failed"
  >("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (statusFilter === "completed" && rec.status !== "completed") {
        return false;
      }
      if (
        statusFilter === "failed" &&
        rec.status !== "failed" &&
        rec.status !== "cancelled"
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.format.toLowerCase().includes(q) ||
        rec.mode.toLowerCase().includes(q)
      );
    });
  }, [records, query, statusFilter]);

  if (records.length === 0) {
    return (
      <section
        aria-label="Model Archive"
        className="optical-panel reticle-corners rounded-2xl p-10 flex flex-col items-center justify-center text-center min-h-[460px] animate-shutter"
      >
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#f5b963]/30 bg-[#f5b963]/10 text-[#ffd89b]">
          <Archive className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-semibold text-white">
          Chrono-Vault is Empty
        </h2>
        <p className="mt-2 max-w-md text-sm text-[#8b98ad]">
          Every 3D mesh you synthesize is archived locally in your browser
          vault so you can re-inspect, rename, or re-export anytime.
        </p>
        <button
          type="button"
          onClick={onGoToChamber}
          className="btn-photonic mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f5b963] to-[#ffd89b] px-5 py-2.5 text-sm font-bold text-[#05070e] cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          Synthesize Your First Model
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Model Archive"
      className="optical-panel reticle-corners rounded-2xl p-5 min-h-[520px] animate-shutter"
    >
      {/* Archive Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#f5b963]">
            02 // Chrono-Vault
          </span>
          <h2 className="text-lg font-semibold text-white">
            Synthesized Model History ({records.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8b98ad]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models..."
              aria-label="Search synthesized models"
              className="w-48 sm:w-56 rounded-xl border border-white/15 bg-black/40 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-[#8b98ad] focus:border-[#f5b963]"
            />
          </div>

          {/* Status Filter */}
          <div className="flex items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
            {(["all", "completed", "failed"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-2.5 py-1 rounded-lg text-[11px] capitalize cursor-pointer transition-colors ${
                  statusFilter === tab
                    ? "bg-white/15 text-white"
                    : "text-[#8b98ad] hover:text-white"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Clear All */}
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-950/25 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-950/50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Vault
            </button>
          ) : (
            <div className="flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-950/60 px-2.5 py-1">
              <span className="text-[11px] text-rose-100">Confirm?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="rounded bg-rose-500 px-2 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded px-2 py-0.5 text-[11px] text-white/75 hover:text-white cursor-pointer"
              >
                No
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filtered Empty State */}
      {filtered.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-sm font-medium text-white">
            No models match &ldquo;{query}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setStatusFilter("all");
            }}
            className="mt-3 text-xs font-mono text-[#f5b963] hover:underline cursor-pointer"
          >
            Reset search &amp; filters
          </button>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((rec) => {
            const isEditing = editingId === rec.id;
            const isOk = rec.status === "completed";
            return (
              <article
                key={rec.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-black/40 hover:border-[#f5b963]/45 transition-colors"
              >
                <div className="relative aspect-[16/10] bg-[#060911] overflow-hidden">
                  {rec.sourceImageDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={rec.sourceImageDataUrl}
                      alt={rec.name}
                      className="h-full w-full object-contain p-2 transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[#8b98ad]">
                      <Box className="h-8 w-8" />
                    </div>
                  )}

                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider backdrop-blur-md border ${
                        isOk
                          ? "border-emerald-400/40 bg-emerald-950/70 text-emerald-200"
                          : "border-rose-400/40 bg-rose-950/70 text-rose-200"
                      }`}
                    >
                      {rec.status}
                    </span>
                    <span className="rounded-full border border-white/15 bg-black/65 px-2 py-0.5 font-mono text-[10px] uppercase text-white/80 backdrop-blur-md">
                      .{rec.format}
                    </span>
                  </div>

                  <span className="absolute top-2.5 right-2.5 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 font-mono text-[10px] uppercase text-[#a5f3fc] backdrop-blur-md">
                    {rec.mode}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-3.5 gap-3">
                  <div>
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              onRenameRecord(rec.id, draftName.trim() || rec.name);
                              setEditingId(null);
                            }
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="w-full rounded-md border border-[#f5b963] bg-black/60 px-2 py-1 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onRenameRecord(rec.id, draftName.trim() || rec.name);
                            setEditingId(null);
                          }}
                          aria-label="Save name"
                          className="rounded-md bg-[#f5b963] p-1 text-black cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-white truncate">
                          {rec.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(rec.id);
                            setDraftName(rec.name);
                          }}
                          aria-label={`Rename ${rec.name}`}
                          className="text-[#8b98ad] hover:text-white cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-[#8b98ad]">
                      <span>
                        {new Date(rec.createdAt).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {rec.stats ? (
                        <span>
                          {rec.stats.faces.toLocaleString()} tris
                        </span>
                      ) : null}
                    </div>

                    {rec.errorMessage && (
                      <p className="mt-2 text-xs text-rose-300 line-clamp-2">
                        {rec.errorMessage}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                    {isOk && (
                      <button
                        type="button"
                        onClick={() => onOpenRecord(rec)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#f5b963]/15 border border-[#f5b963]/40 px-3 py-1.5 text-xs font-medium text-[#ffd89b] hover:bg-[#f5b963]/25 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect 3D
                      </button>
                    )}

                    {isOk && rec.modelUrl && (
                      <a
                        href={rec.modelUrl}
                        download={`${rec.name}.${rec.format}`}
                        className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] p-1.5 text-white/85 hover:text-white"
                        title={`Download .${rec.format}`}
                        aria-label={`Download ${rec.name}`}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec.id)}
                      aria-label={`Delete ${rec.name}`}
                      className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/[0.02] p-1.5 text-[#8b98ad] hover:border-rose-400/40 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
