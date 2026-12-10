"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ServicesStatusResult, UserAccount } from "@/lib/types";

interface AppShellContextValue {
  account: UserAccount | null;
  services: ServicesStatusResult | null;
  refreshAccount: () => Promise<void>;
  refreshServices: () => Promise<void>;
  setAccount: React.Dispatch<React.SetStateAction<UserAccount | null>>;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  isGeneratingGlobal: boolean;
  setIsGeneratingGlobal: (active: boolean) => void;
  generationProgressGlobal: number;
  setGenerationProgressGlobal: (pct: number) => void;
  isWarping: boolean;
  triggerWarp: () => void;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

export function AppShellProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [services, setServices] = useState<ServicesStatusResult | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isGeneratingGlobal, setIsGeneratingGlobal] = useState(false);
  const [generationProgressGlobal, setGenerationProgressGlobal] = useState(0);
  const [isWarping, setIsWarping] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const triggerWarp = useCallback(() => {
    setIsWarping(true);
    setTimeout(() => setIsWarping(false), 540);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshAccount = useCallback(async () => {
    try {
      const res = await fetch("/api/auth", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { account: UserAccount };
        setAccount(data.account);
      }
    } catch {
      // Ignore transient offline errors
    }
  }, []);

  const refreshServices = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as ServicesStatusResult;
        setServices(data);
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ account: UserAccount }>) : null))
      .then((d) => {
        if (active && d) setAccount(d.account);
      })
      .catch(() => undefined);

    fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ServicesStatusResult>) : null))
      .then((d) => {
        if (active && d) setServices(d);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShellContext.Provider
      value={{
        account,
        services,
        refreshAccount,
        refreshServices,
        setAccount,
        authModalOpen,
        setAuthModalOpen,
        toast,
        showToast,
        isGeneratingGlobal,
        setIsGeneratingGlobal,
        generationProgressGlobal,
        setGenerationProgressGlobal,
        isWarping,
        triggerWarp,
      }}
    >
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-xl border border-[#f5b963]/45 bg-[#080b14]/95 px-4 py-2.5 text-xs font-medium text-[#ffd89b] shadow-[0_14px_40px_rgba(0,0,0,0.85)] backdrop-blur-md animate-shutter"
        >
          {toast}
        </div>
      )}
    </AppShellContext.Provider>
  );
}

export function useAppShell() {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error("useAppShell must be used inside AppShellProvider");
  }
  return ctx;
}
