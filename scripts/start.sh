#!/bin/sh
set -eu
export DATABASE_URL="$(node scripts/database-url.mjs)"
./node_modules/.bin/prisma migrate deploy
exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3000
