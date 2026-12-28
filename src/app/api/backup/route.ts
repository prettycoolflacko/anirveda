import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { getSession } from "@/lib/auth";
import { getTodayWIB } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const tmpFileName = `kos-backup-${crypto.randomUUID()}.db`;
  const tmpFilePath = path.join(os.tmpdir(), tmpFileName);

  try {
    const sqlite = getSqlite();
    await sqlite.backup(tmpFilePath);
    const fileBuffer = await fs.readFile(tmpFilePath);
    const today = getTodayWIB();

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.sqlite3",
        "Content-Disposition": `attachment; filename="kos-backup-${today}.db"`,
        "Content-Length": String(fileBuffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to create database backup" },
      { status: 500 }
    );
  } finally {
    await fs.unlink(tmpFilePath).catch(() => undefined);
  }
}
