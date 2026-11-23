---
name: aiw-codex-quota
description: Trigger a paired AI Workbench Codex quota sync interactively or from a Codex desktop scheduled task.
---

# AI Workbench Codex quota sync

Call the `sync_codex_quota` tool on the configured `aiw-codex-quota` MCP server once with an empty argument object. The local connector reads and uploads the snapshot directly.

Report only the receipt status and sample time, or the tool's short error. `stored` means Workbench accepted a new snapshot. `ignored` means the snapshot did not replace the displayed sample.

If the tool is unavailable or requires approval, report that and stop. Never ask for credentials, inspect account files or browser data, substitute shell or browser commands, make network requests yourself, or infer quota numbers.
