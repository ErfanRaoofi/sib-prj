#!/bin/sh
set -eu
node scripts/wait-db.mjs
node scripts/migrate.mjs
exec node server/dist/main.js
