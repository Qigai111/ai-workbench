#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
node --env-file-if-exists=.env.local --import=tsx worker/index.ts &
worker_pid=$!
trap 'kill "$worker_pid" 2>/dev/null || true' EXIT INT TERM
npm run dev
