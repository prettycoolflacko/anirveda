"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "kosweb:hidden-windows";

interface WindowsContextValue {
  hidden: ReadonlySet<string>;
  hide: (id: string) => void;
  restoreAll: () => void;
}

const WindowsContext = createContext<WindowsContextValue | null>(null);

function persist(next: ReadonlySet<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next)));
  } catch {
    // Storage can be unavailable (private mode); hiding still works for the session.
  }
}

export function WindowsProvider({ children }: { children: React.ReactNode }) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const ids = parsed.filter((x: unknown): x is string => typeof x === "string");
        setHidden(new Set(ids));
      }
    } catch {
      // Ignore corrupt storage.
    }
  }, []);

  const hide = useCallback((id: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      next.add(id);
      persist(next);
      return next;
    });
  }, []);

  const restoreAll = useCallback(() => {
    const next = new Set<string>();
    persist(next);
    setHidden(next);
  }, []);

  const value = useMemo(
    () => ({ hidden, hide, restoreAll }),
    [hidden, hide, restoreAll]
  );

  return (
    <WindowsContext.Provider value={value}>{children}</WindowsContext.Provider>
  );
}

export function useWindows(): WindowsContextValue {
  const ctx = useContext(WindowsContext);
  if (!ctx) {
    throw new Error("useWindows must be used inside WindowsProvider");
  }
  return ctx;
}

interface RetroWindowProps {
  id: string;
  title: string;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function RetroWindow({
  id,
  title,
  children,
  className,
  bodyClassName,
}: RetroWindowProps) {
  const { hidden, hide } = useWindows();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (mounted && hidden.has(id)) return null;

  return (
    <section className={cn("rw", className)} aria-label={title} id={`win-${id}`}>
      <div className="rw-title">
        <span className="truncate">{title}</span>
        <button
          type="button"
          className="rw-x-hit"
          onClick={() => hide(id)}
          aria-label={`Hide ${title}`}
        >
          <span className="rw-x" aria-hidden="true">
            X
          </span>
        </button>
      </div>
      <div className={cn("rw-body", bodyClassName)}>{children}</div>
    </section>
  );
}

export function RestoreWindowsLink({ className }: { className?: string }) {
  const { hidden, restoreAll } = useWindows();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || hidden.size === 0) return null;
  return (
    <button
      type="button"
      onClick={restoreAll}
      className={cn(
        "min-h-11 font-label text-sm font-bold underline decoration-2 underline-offset-4",
        className
      )}
    >
      Restore hidden windows ({hidden.size})
    </button>
  );
}
