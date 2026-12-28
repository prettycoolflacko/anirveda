#!/bin/sh
set -eu

echo "[entrypoint] Running Drizzle migrations..."
node /app/dist-scripts/migrate.cjs

echo "[entrypoint] Running idempotent seed..."
node /app/dist-scripts/seed.cjs

echo "[entrypoint] Starting Next.js server..."
exec node /app/server.js
