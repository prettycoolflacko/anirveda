"use client";

import { useEffect, useState } from "react";
import { Drawer } from "vaul";
import { cn } from "@/lib/utils";

interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Window title-bar file name, e.g. "quick_add.exe". Derived from title when omitted. */
  fileName?: string;
  children: React.ReactNode;
  className?: string;
}

function toFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 22);
  return `${slug || "window"}.exe`;
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

function TitleBar({
  fileName,
  onClose,
}: {
  fileName: string;
  onClose: () => void;
}) {
  return (
    <div className="rw-title">
      <span className="truncate">{fileName}</span>
      <button
        type="button"
        className="rw-x-hit"
        onClick={onClose}
        aria-label="Close window"
      >
        <span className="rw-x" aria-hidden="true">
          X
        </span>
      </button>
    </div>
  );
}

export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  fileName,
  children,
  className,
}: ResponsiveSheetProps) {
  const isDesktop = useIsDesktop();
  const resolvedFileName = fileName ?? toFileName(title);

  useEffect(() => {
    if (!open || !isDesktop) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isDesktop, onOpenChange]);

  if (isDesktop) {
    if (!open) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button
          type="button"
          className="fixed inset-0 bg-plum/70"
          aria-label="Close modal"
          onClick={() => onOpenChange(false)}
        />
        <div
          className={cn(
            "rw relative z-10 flex max-h-[90dvh] w-full max-w-md flex-col",
            className
          )}
        >
          <TitleBar
            fileName={resolvedFileName}
            onClose={() => onOpenChange(false)}
          />
          <div className="rw-body overflow-y-auto">
            <h2 className="font-display text-[13px] leading-relaxed text-pink">
              {title}
            </h2>
            {description ? (
              <p className="mt-1 mb-4 text-sm text-muted-foreground">
                {description}
              </p>
            ) : (
              <div className="mb-4" />
            )}
            {children}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-plum/70" />
        <Drawer.Content
          className={cn(
            "rw fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col !rounded-b-none outline-none",
            className
          )}
        >
          <TitleBar
            fileName={resolvedFileName}
            onClose={() => onOpenChange(false)}
          />
          <div className="rw-body overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <Drawer.Title className="font-display text-[12px] leading-relaxed text-pink">
              {title}
            </Drawer.Title>
            {description ? (
              <Drawer.Description className="mt-1 mb-4 text-sm text-muted-foreground">
                {description}
              </Drawer.Description>
            ) : (
              <Drawer.Description className="sr-only">{title}</Drawer.Description>
            )}
            {description ? null : <div className="mb-3" />}
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
