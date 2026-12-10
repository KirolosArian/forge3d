"use client";

import type { AssetRecord } from "./types";

const DB_NAME = "forge3d_assets_v2";
const DB_VERSION = 1;
const STORE_NAME = "assets";
const LS_FALLBACK = "forge3d_assets_fallback_v2";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB error"));
  });
}

function readFallback(): AssetRecord[] {
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK);
    return raw ? (JSON.parse(raw) as AssetRecord[]) : [];
  } catch {
    return [];
  }
}

function writeFallback(items: AssetRecord[]) {
  try {
    window.localStorage.setItem(LS_FALLBACK, JSON.stringify(items.slice(0, 30)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function listUserAssets(): Promise<AssetRecord[]> {
  try {
    const db = await openDb();
    return await new Promise<AssetRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const sorted = (req.result as AssetRecord[]).sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        resolve(sorted);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readFallback().sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
}

export async function saveUserAsset(record: AssetRecord): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const rest = readFallback().filter((r) => r.id !== record.id);
    writeFallback([record, ...rest]);
  }
}

export async function deleteUserAsset(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeFallback(readFallback().filter((r) => r.id !== id));
  }
}

export async function clearUserAssets(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      window.localStorage.removeItem(LS_FALLBACK);
    } catch {
      // Ignore
    }
  }
}
