#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
data_dir="./data"
backup_dir="./backups"
mkdir -p "$data_dir" "$backup_dir"
database="$data_dir/workbench.db"
if [[ ! -f "$database" ]]; then
  echo "database does not exist: $database"
  exit 0
fi
target="$backup_dir/workbench-$(date +%Y%m%d-%H%M%S).db"
escaped_target="${target//\'/\'\'}"
sqlite3 "$database" "VACUUM INTO '$escaped_target'"
find "$backup_dir" -maxdepth 1 -type f -name 'workbench-*.db' -printf '%T@ %p\n' | sort -nr | tail -n +15 | cut -d' ' -f2- | xargs -r rm -f
echo "backup created: $target"
