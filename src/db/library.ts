import { randomUUID } from "node:crypto";
import { getDb } from "@/db/client";
import { listWorkspaceUsers } from "@/db/identity";
import { kindsFor, type LibraryEntry, type LibraryFields, type LibraryMode } from "@/lib/library";
import { nowIso } from "@/lib/time";
import { inWorkspace, workspaceId } from "@/lib/workspace";

type StoredEntry = LibraryFields & { id: string; publishedAt: string | null; updatedAt: string };
const columns = `id, kind, title, body, url, tags, tool, version, license, task, model, channel, outcome, prompt_example AS promptExample, pricing, region,
  published_at AS publishedAt, updated_at AS updatedAt`;

function withAuthor(entry: StoredEntry, id: number, alias: string, viewer: number): LibraryEntry {
  return { ...entry, editable: id === viewer, author: alias || `成员 ${String(id).padStart(2, "0")}` };
}

export function readLibrary(mode: LibraryMode | "all", scope: "mine" | "team"): LibraryEntry[] {
  const owner = workspaceId();
  const kinds = Object.keys(kindsFor(mode));
  return listWorkspaceUsers().filter(({ id }) => scope === "team" || id === owner).flatMap(({ id, teamAlias }) => inWorkspace(id, () => {
    const rows = getDb().prepare(`SELECT ${columns} FROM library_entries
      WHERE kind IN (${kinds.map(() => "?").join(",")}) ${scope === "team" ? "AND published_at IS NOT NULL" : ""}`)
      .all(...kinds) as unknown as StoredEntry[];
    return rows.map((row) => withAuthor(row, id, teamAlias, owner));
  })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
}

export function readSharedEntry(entryId: string): LibraryEntry | null {
  const viewer = workspaceId();
  for (const { id, teamAlias } of listWorkspaceUsers()) {
    const row = inWorkspace(id, () => getDb().prepare(`SELECT ${columns} FROM library_entries WHERE id = ? AND published_at IS NOT NULL`).get(entryId)) as StoredEntry | undefined;
    if (row) return withAuthor(row, id, teamAlias, viewer);
  }
  return null;
}

export function saveLibrary(fields: LibraryFields, id?: string) {
  const now = nowIso();
  const values = [fields.kind, fields.title, fields.body, fields.url, fields.tags, fields.tool, fields.version, fields.license,
    fields.task, fields.model, fields.channel, fields.outcome, fields.promptExample, fields.pricing, fields.region];
  if (!id) {
    getDb().prepare(`INSERT INTO library_entries(id, kind, title, body, url, tags, tool, version, license, task, model, channel, outcome, prompt_example, pricing, region, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(randomUUID(), ...values, now);
    return true;
  }
  return Boolean(getDb().prepare(`UPDATE library_entries SET kind = ?, title = ?, body = ?, url = ?, tags = ?, tool = ?, version = ?, license = ?,
    task = ?, model = ?, channel = ?, outcome = ?, prompt_example = ?, pricing = ?, region = ?, updated_at = ? WHERE id = ?`).run(...values, now, id).changes);
}

export function changeLibrary(action: "publish" | "withdraw" | "delete", id: string) {
  if (action === "delete") return Boolean(getDb().prepare("DELETE FROM library_entries WHERE id = ?").run(id).changes);
  const now = nowIso();
  return Boolean(getDb().prepare(`UPDATE library_entries SET published_at = CASE WHEN ? THEN COALESCE(published_at, ?) ELSE NULL END,
    updated_at = ? WHERE id = ?`).run(Number(action === "publish"), now, now, id).changes);
}
