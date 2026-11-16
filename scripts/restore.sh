#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
source_path="${1:-}"
if [[ -z "$source_path" || ! -f "$source_path" ]]; then
  echo "usage: $0 /path/to/workbench-backup.db" >&2
  exit 2
fi
data_dir="./data"
database="$data_dir/workbench.db"
mkdir -p "$data_dir"
sqlite3 "$source_path" 'PRAGMA integrity_check;' | grep -qx 'ok'
services=()
for service in ai-workbench-web.service ai-workbench-worker.service; do
  if systemctl --user is-active --quiet "$service" 2>/dev/null; then
    services+=("$service")
    systemctl --user stop "$service"
  fi
done
restart_services() {
  if ((${#services[@]})); then systemctl --user start "${services[@]}"; fi
}
trap restart_services EXIT
if pgrep -f '[n]ext (dev|start).*--port 3100' >/dev/null || pgrep -f '[w]orker/index.ts' >/dev/null; then
  echo "web or worker is still running outside systemd; stop it before restoring" >&2
  exit 1
fi
if [[ -f "$database" ]]; then cp "$database" "$database.before-restore-$(date +%Y%m%d-%H%M%S)"; fi
sqlite3 "$source_path" ".backup '$database'"
echo "restored: $database"
