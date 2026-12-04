import type { LibraryEntry } from "@/lib/library";
import { buildZip } from "@/lib/zip";

export interface ParsedSkillMarkdown {
  title: string;
  task: string;
  tags: string;
  version: string;
  license: string;
  tool: string;
  body: string;
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Parses an imported SKILL.md file (supporting standard YAML frontmatter `--- ... ---`
 * and plain Markdown fallback) into fields ready for the library editor.
 */
export function parseSkillMarkdown(raw: string, filename = ""): ParsedSkillMarkdown {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  const meta: Record<string, string> = {};
  let content = normalized;

  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\s*(?:\n|$)/);
  if (fmMatch) {
    const fmLines = fmMatch[1].split("\n");
    let currentKey = "";
    for (const line of fmLines) {
      const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (kv) {
        currentKey = kv[1].toLowerCase();
        meta[currentKey] = stripQuotes(kv[2]);
      } else if (currentKey && /^\s+/.test(line)) {
        const cont = line.trim();
        if (cont.startsWith("- ")) {
          const item = stripQuotes(cont.slice(2));
          meta[currentKey] = meta[currentKey] ? `${meta[currentKey]}, ${item}` : item;
        } else if (cont) {
          meta[currentKey] = meta[currentKey] ? `${meta[currentKey]} ${cont}` : cont;
        }
      }
    }
    content = normalized.slice(fmMatch[0].length).trim();
  }

  const headingMatch = content.match(/^#\s+(.+)$/m);
  const fallbackTitle = filename
    .replace(/\.md$/i, "")
    .replace(/^skill$/i, "")
    .trim();

  const title = (meta.name || headingMatch?.[1]?.trim() || fallbackTitle || "未命名 Skill").slice(0, 120);
  const task = (meta.description || meta.summary || "").slice(0, 300);
  const tags = (meta.tags || meta.keywords || "").replace(/^\[|\]$/g, "").slice(0, 160);
  const version = (meta.version || "").slice(0, 60);
  const license = (meta.license || "").slice(0, 100);
  const tool = (meta.tool || meta.tools || meta.compatibility || "").slice(0, 100);

  return {
    title,
    task,
    tags,
    version,
    license,
    tool,
    body: normalized.slice(0, 60_000),
  };
}

/**
 * Generates a safe ASCII directory slug for ZIP packaging without path traversal.
 */
export function buildSkillSlug(title: string, entryId: string): string {
  const ascii = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  if (ascii && ascii.length >= 2) return ascii;
  const idPart = entryId.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 8) || "item";
  return `skill-${idPart}`;
}

function escapeYamlScalar(value: string): string {
  const clean = value.replace(/\r?\n/g, " ").trim();
  if (!clean) return '""';
  if (/[:#[\]{}&*!|>'"%@`]/.test(clean) || clean.startsWith("-") || clean.startsWith(" ")) {
    return JSON.stringify(clean);
  }
  return clean;
}

export function renderSkillMdContent(entry: LibraryEntry, slug: string): string {
  const body = entry.body.replace(/\r\n/g, "\n").trim();
  if (/^---\n[\s\S]*?\n---/.test(body)) {
    return `${body}\n`;
  }
  const lines = [
    "---",
    `name: ${escapeYamlScalar(slug)}`,
    `description: ${escapeYamlScalar(entry.task || entry.title)}`,
  ];
  if (entry.version) lines.push(`version: ${escapeYamlScalar(entry.version)}`);
  if (entry.license) lines.push(`license: ${escapeYamlScalar(entry.license)}`);
  lines.push("---", "");
  if (body) {
    lines.push(body);
  } else {
    lines.push(`# ${entry.title}`, "");
    if (entry.task) lines.push(entry.task, "");
    if (entry.url) lines.push(`源码地址：${entry.url}`, "");
  }
  return `${lines.join("\n").trim()}\n`;
}

export function packSkillZip(entry: LibraryEntry): { filename: string; slug: string; buffer: Buffer } {
  const slug = buildSkillSlug(entry.title, entry.id);
  const skillMd = renderSkillMdContent(entry, slug);
  const installLines = [
    `Skill: ${entry.title}`,
    `Slug: ${slug}`,
    entry.tool ? `适用工具: ${entry.tool}` : "",
    entry.version ? `版本: ${entry.version}` : "",
    entry.url ? `源码地址: ${entry.url}` : "",
    "",
    "安装方式（解压后将整个目录放入以下任一路径即可）：",
    `  - Antigravity / 通用 Agent: ~/.agents/skills/${slug}/`,
    `  - Claude Code: ~/.claude/skills/${slug}/ 或项目内 .claude/skills/${slug}/`,
    `  - Codex CLI: ~/.codex/skills/${slug}/`,
    `  - Cursor: .cursor/skills/${slug}/`,
    "",
    "确保目录中包含 SKILL.md 文件，重启或新建会话即可生效。",
  ].filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""));

  const buffer = buildZip([
    { name: `${slug}/SKILL.md`, data: Buffer.from(skillMd, "utf8") },
    { name: `${slug}/INSTALL.txt`, data: Buffer.from(`${installLines.join("\n")}\n`, "utf8") },
  ]);

  return {
    filename: `${slug}.zip`,
    slug,
    buffer,
  };
}
