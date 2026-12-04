import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { LibraryEntry } from "@/lib/library";
import { buildSkillSlug, packSkillZip, parseSkillMarkdown, renderSkillMdContent } from "@/lib/skill-package";

const baseEntry: LibraryEntry = {
  id: randomUUID(),
  kind: "skill",
  title: "PR Code Reviewer",
  task: "自动审查 Pull Request 中的安全与性能风险",
  body: "# PR Reviewer\n\n检查边界条件与 SQL 注入。",
  url: "https://github.com/example/pr-reviewer",
  tags: "代码审查, Git",
  tool: "Claude Code, Antigravity",
  version: "1.2.0",
  license: "MIT",
  model: "",
  channel: "",
  outcome: "",
  promptExample: "",
  pricing: "",
  region: "",
  publishedAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  author: "站长",
  editable: true,
};

describe("skill-package", () => {
  it("parses YAML frontmatter from SKILL.md", () => {
    const raw = `---
name: git-commit-helper
description: "生成符合 Conventional Commits 规范的提交信息"
version: 2.0.1
license: Apache-2.0
tags: [git, workflow]
---

# Git Commit Helper

分析暂存区 diff 并产出中文提交信息。`;

    const parsed = parseSkillMarkdown(raw, "SKILL.md");
    expect(parsed.title).toBe("git-commit-helper");
    expect(parsed.task).toBe("生成符合 Conventional Commits 规范的提交信息");
    expect(parsed.version).toBe("2.0.1");
    expect(parsed.license).toBe("Apache-2.0");
    expect(parsed.tags).toBe("git, workflow");
    expect(parsed.body).toContain("# Git Commit Helper");
  });

  it("falls back to heading or filename when frontmatter is absent", () => {
    const parsed = parseSkillMarkdown("# 电路原理图核对\n\n检查电源去耦电容。", "schematic-check.md");
    expect(parsed.title).toBe("电路原理图核对");
    const noHeading = parseSkillMarkdown("纯文本规则", "pcb-review.md");
    expect(noHeading.title).toBe("pcb-review");
  });

  it("sanitizes slugs safely against traversal and non-ASCII titles", () => {
    expect(buildSkillSlug("../../etc/passwd", "12345678-aaaa-4bbb-8ccc-111111111111")).toBe("etc-passwd");
    expect(buildSkillSlug("嵌入式排查助手", "abcdef12-3456-4789-8abc-111111111111")).toBe("skill-abcdef12");
    expect(buildSkillSlug("PR Code Reviewer", baseEntry.id)).toBe("pr-code-reviewer");
  });

  it("generates a valid PKZIP containing SKILL.md with frontmatter and INSTALL.txt", () => {
    const md = renderSkillMdContent(baseEntry, "pr-code-reviewer");
    expect(md.startsWith("---\nname: pr-code-reviewer\n")).toBe(true);

    const packed = packSkillZip(baseEntry);
    expect(packed.filename).toBe("pr-code-reviewer.zip");
    // PKZIP local file header magic
    expect(packed.buffer.readUInt32LE(0)).toBe(0x04034b50);
    const contentText = packed.buffer.toString("utf8");
    expect(contentText).toContain("pr-code-reviewer/SKILL.md");
    expect(contentText).toContain("pr-code-reviewer/INSTALL.txt");
    expect(contentText).toContain("检查边界条件与 SQL 注入");
  });
});
