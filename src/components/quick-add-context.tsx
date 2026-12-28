"use client";

import { createContext, useCallback, useContext, useState } from "react";
import type { TransactionType } from "@/lib/types";

export interface QuickAddPreset {
  type?: TransactionType;
  categoryId?: number;
  propertyId?: number | null;
}

interface QuickAddContextValue {
  open: boolean;
  preset: QuickAddPreset | null;
  openQuickAdd: (preset?: QuickAddPreset) => void;
  closeQuickAdd: () => void;
  setOpen: (open: boolean) => void;
}

const QuickAddContext = createContext<QuickAddContextValue | null>(null);

export function QuickAddProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [open, setOpenState] = useState(false);
  const [preset, setPreset] = useState<QuickAddPreset | null>(null);

  const openQuickAdd = useCallback((nextPreset?: QuickAddPreset) => {
    setPreset(nextPreset ?? null);
    setOpenState(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setOpenState(false);
  }, []);

  const setOpen = useCallback((nextOpen: boolean) => {
    setOpenState(nextOpen);
    if (!nextOpen) {
      setPreset(null);
    }
  }, []);

  return (
    <QuickAddContext.Provider
      value={{ open, preset, openQuickAdd, closeQuickAdd, setOpen }}
    >
      {children}
    </QuickAddContext.Provider>
  );
}

export function useQuickAdd(): QuickAddContextValue {
  const ctx = useContext(QuickAddContext);
  if (!ctx) {
    throw new Error("useQuickAdd must be used inside QuickAddProvider");
  }
  return ctx;
}
