import fs from "node:fs";
import path from "node:path";

/**
 * Returns filenames present in public/art/ (excluding README.txt) so ArtSlot
 * only renders an <img> when the asset actually exists (avoiding 404 spam).
 */
export function getAvailableArtFiles(): string[] {
  try {
    const dir = path.join(process.cwd(), "public", "art");
    return fs
      .readdirSync(dir)
      .filter((entry) => entry.toLowerCase() !== "readme.txt" && !entry.startsWith("."));
  } catch {
    return [];
  }
}
