"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface ArtSlotProps {
  /** File inside /public/art, e.g. "avatar.png". Drop your pixel art there to replace the placeholder. */
  file: string;
  width: number;
  height: number;
  /** Short caption shown inside the placeholder while no file exists. */
  label: string;
  /** Passed from server check (getAvailableArtFiles) so missing files never trigger a 404 request. */
  exists?: boolean;
  className?: string;
}

/**
 * A labelled art slot. Renders <img src="/art/{file}"> when the file exists
 * and falls back to a clearly marked placeholder box when it does not.
 */
export function ArtSlot({
  file,
  width,
  height,
  label,
  exists = false,
  className,
}: ArtSlotProps) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      setFailed(true);
    }
  }, []);

  if (!exists || failed) {
    return (
      <div
        role="img"
        aria-label={`Art slot: ${label}`}
        data-art-slot={file}
        style={{ width, height }}
        className={cn(
          "flex shrink-0 items-center justify-center border-2 border-dashed border-paper/70 bg-plum/60 p-1 text-center font-label text-[10px] leading-tight text-paper",
          className
        )}
      >
        {label}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={`/art/${file}`}
      width={width}
      height={height}
      alt={label}
      onError={() => setFailed(true)}
      style={{ width, height, imageRendering: "pixelated" }}
      className={cn("shrink-0", className)}
    />
  );
}
