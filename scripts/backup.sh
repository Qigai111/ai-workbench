#!/usr/bin/env bash
set -euo pipefail

caller_pwd="$PWD"
cd "$(dirname "$0")/.."
umask 077
data_dir="${AIW_DATA_DIR:-./data}"
backup_dir="${AIW_BACKUP_DIR:-./backups}"
if [[ -n "${AIW_DATA_DIR:-}" && "$data_dir" != /* ]]; then data_dir="$caller_pwd/$data_dir"; fi
if [[ -n "${AIW_BACKUP_DIR:-}" && "$backup_dir" != /* ]]; then backup_dir="$caller_pwd/$backup_dir"; fi
mkdir -p "$data_dir" "$backup_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)-$$"

file_mtime() {
  stat -c '%Y' "$1" 2>/dev/null || stat -f '%m' "$1"
}

prune_backups() {
  local directory="$1" name="$2" file mtime line index
  local -a entries=() sorted=()
  shopt -s nullglob
  for file in "$directory/$name-"*.db; do
    [[ -f "$file" ]] || continue
    mtime="$(file_mtime "$file")"
    entries+=("$(printf '%020d\t%s' "$mtime" "$file")")
  done
  shopt -u nullglob
  ((${#entries[@]} > 14)) || return 0
  while IFS= read -r line; do
    sorted+=("$line")
  done < <(printf '%s\n' "${entries[@]}" | LC_ALL=C sort -r)
  for ((index = 14; index < ${#sorted[@]}; index++)); do
    rm -f -- "${sorted[$index]#*$'\t'}"
  done
}

backup_database() {
  local source="$1" directory="$2" name="$3" target escaped
  [[ -f "$source" ]] || return 0
  mkdir -p "$directory"
  target="$directory/$name-$stamp.db"
  escaped="${target//\'/\'\'}"
  sqlite3 -cmd '.timeout 5000' "$source" "VACUUM INTO '$escaped'"
  prune_backups "$directory" "$name"
  echo "backup created: $target"
}

backup_database "$data_dir/workbench.db" "$backup_dir" workbench
backup_database "$data_dir/identity.db" "$backup_dir" identity
for database in "$data_dir"/workspaces/*/workbench.db; do
  [[ -f "$database" ]] || continue
  directory="${database%/*}"
  backup_database "$database" "$backup_dir/workspaces/${directory##*/}" workbench
done
