#!/usr/bin/env bash
set -euo pipefail

umask 077
caller_pwd="$PWD"
source_path="${1:-}"
target_spec="${2:-workbench}"
if [[ -z "$source_path" ]]; then
  echo "usage: $0 /path/to/backup.db [workbench|identity|workspace:<id>]" >&2
  exit 2
fi
case "$source_path" in
  /*) ;;
  *) source_path="$caller_pwd/$source_path" ;;
esac
if [[ ! -f "$source_path" ]]; then
  echo "backup file not found: $source_path" >&2
  exit 2
fi

cd "$(dirname "$0")/.."
data_dir="${AIW_DATA_DIR:-./data}"
if [[ -n "${AIW_DATA_DIR:-}" && "$data_dir" != /* ]]; then data_dir="$caller_pwd/$data_dir"; fi

case "$target_spec" in
  workbench)
    database="$data_dir/workbench.db"
    ;;
  identity)
    database="$data_dir/identity.db"
    ;;
  workspace:*)
    workspace_id="${target_spec#workspace:}"
    if [[ ! "$workspace_id" =~ ^[1-9][0-9]*$ ]]; then
      echo "invalid workspace target: $target_spec" >&2
      exit 2
    fi
    if [[ "$workspace_id" == "1" ]]; then
      database="$data_dir/workbench.db"
    else
      database="$data_dir/workspaces/$workspace_id/workbench.db"
    fi
    ;;
  *)
    echo "usage: $0 /path/to/backup.db [workbench|identity|workspace:<id>]" >&2
    exit 2
    ;;
esac

sqlite3 "$source_path" 'PRAGMA integrity_check;' | grep -qx 'ok'
mkdir -p "$(dirname "$database")"

services=()
for service in ai-workbench-web.service ai-workbench-worker.service; do
  if systemctl --user is-active --quiet "$service" 2>/dev/null; then
    services+=("$service")
    systemctl --user stop "$service"
  fi
done
tmp_target=""
cleanup() {
  if [[ -n "$tmp_target" && -f "$tmp_target" ]]; then rm -f -- "$tmp_target"; fi
  if ((${#services[@]})); then systemctl --user start "${services[@]}"; fi
}
trap cleanup EXIT
if pgrep -f '[n]ext (dev|start).*--port 3100' >/dev/null || pgrep -f '[w]orker/index.ts' >/dev/null; then
  echo "web or worker is still running outside systemd; stop it before restoring" >&2
  exit 1
fi
if [[ -f "$database" ]]; then
  pre_backup="$database.before-restore-$(date -u +%Y%m%dT%H%M%SZ)-$$"
  escaped_pre="${pre_backup//\'/\'\'}"
  sqlite3 -cmd '.timeout 5000' "$database" "VACUUM INTO '$escaped_pre'"
  chmod 600 "$pre_backup"
fi
tmp_target="$database.restoring-$$.tmp"
escaped_tmp="${tmp_target//\'/\'\'}"
sqlite3 -cmd '.timeout 5000' "$source_path" "VACUUM INTO '$escaped_tmp'"
chmod 600 "$tmp_target"
rm -f -- "$database-wal" "$database-shm"
mv -f -- "$tmp_target" "$database"
tmp_target=""
echo "restored: $database"
