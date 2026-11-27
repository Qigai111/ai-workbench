import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { entryMatches, isChannelExperience, libraryFilter, librarySharePath, type LibraryEntry } from "@/lib/library";

it("preserves legacy content, visibility, IDs and dates when adding the new knowledge types", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(readFileSync("src/db/migrations/010_library.sql", "utf8"));
    const insert = db.prepare("INSERT INTO library_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    const date = "2026-11-01T02:30:00.000Z";
    for (const [kind, published] of [["skill", date], ["prompt", null], ["notice", date]] as const) {
      insert.run(randomUUID(), kind, "标题", "原文\n第二行", "https://example.com/", "文档", "Codex", "1", "MIT", published, date);
    }
    const original = db.prepare("SELECT * FROM library_entries ORDER BY id").all();
    db.exec(readFileSync("src/db/migrations/011_library_knowledge.sql", "utf8"));
    const migrated = db.prepare("SELECT * FROM library_entries ORDER BY id").all();
    expect(migrated).toMatchObject(original);
    expect(migrated.every(row => row.task === "" && row.prompt_example === "" && row.pricing === "")).toBe(true);
    expect(db.prepare("SELECT count(*) AS n FROM library_entries WHERE published_at IS NOT NULL").get()?.n).toBe(2);
    expect(db.prepare("PRAGMA integrity_check").get()?.integrity_check).toBe("ok");
  } finally { db.close(); }
});

it("combines type and field searches across Chinese and full-width text", () => {
  const entry: LibraryEntry = { id: randomUUID(), kind: "guide", title: "核对纪要", task: "整理访谈", model: "Model A", tool: "ChatGPT",
    channel: "团队入口", outcome: "核对引文", promptExample: "提取行动项", pricing: "", region: "", body: "处理反馈", tags: "办公", url: "",
    version: "", license: "", publishedAt: null, updatedAt: "2026-11-01T02:30:00.000Z", author: "成员 02", editable: false };
  expect(entryMatches(entry, "guide", "  访谈   ＣＨＡＴＧＰＴ  ", "all")).toBe(true);
  expect(entryMatches(entry, "", "提取行动项", "all")).toBe(true);
  expect(entryMatches(entry, "case", "办公", "all")).toBe(false);
  expect(entryMatches(entry, "", "访谈", "model")).toBe(false);
  expect(entryMatches(entry, "", "model a", "model")).toBe(true);
  expect(entryMatches({ ...entry, kind: "channel", title: "采购目录", url: "https://tools.example/" }, "channel", "采购 tools", "channel")).toBe(true);
  expect(isChannelExperience(entry, "团队入口")).toBe(true);
  expect(isChannelExperience({ ...entry, kind: "case", channel: "  Ｗｅｂ " }, "web")).toBe(true);
  expect(isChannelExperience(entry, "团队")).toBe(false);
  expect(isChannelExperience({ ...entry, kind: "notice" }, "团队入口")).toBe(false);
  expect(entryMatches({ ...entry, kind: "release" }, "updates", "", "all")).toBe(true);
  expect(entryMatches(entry, "updates", "", "all")).toBe(false);
  expect(libraryFilter("toString")).toBe("");
});

it("keeps the share sign-in destination on a single entry of this instance", () => {
  const id = randomUUID();
  expect(librarySharePath(id)).toBe(`/share/${id}`);
  for (const other of [null, [id, id], `${id}\n`, "https://example.test/", `//example.test/${id}`, `${id}/extra`]) {
    expect(librarySharePath(other)).toBeNull();
  }
});
