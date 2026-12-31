#!/bin/sh
set -e

npx prisma migrate deploy
if [ "$SEED_DEMO_DATA" = "true" ]; then
  npx tsx prisma/seed.ts --if-empty
fi
exec node dist/main
