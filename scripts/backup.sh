#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
umask 077
data_dir="${AIW_DATA_DIR:-./data}"
backup_dir="${AIW_BACKUP_DIR:-./backups}"
mkdir -p "$data_dir" "$backup_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)-$$"

backup_database() {
  local source="$1" directory="$2" name="$3" target escaped
  [[ -f "$source" ]] || return 0
  mkdir -p "$directory"
  target="$directory/$name-$stamp.db"
  escaped="${target//\'/\'\'}"
  sqlite3 -cmd '.timeout 5000' "$source" "VACUUM INTO '$escaped'"
  find "$directory" -maxdepth 1 -type f -name "$name-*.db" -printf '%T@ %p\0' \
    | sort -znr | tail -z -n +15 | cut -z -d' ' -f2- | xargs -0r rm -f --
  echo "backup created: $target"
}

backup_database "$data_dir/workbench.db" "$backup_dir" workbench
backup_database "$data_dir/identity.db" "$backup_dir" identity
for database in "$data_dir"/workspaces/*/workbench.db; do
  [[ -f "$database" ]] || continue
  directory="${database%/*}"
  backup_database "$database" "$backup_dir/workspaces/${directory##*/}" workbench
done
