import { readAccessibleEntry } from "@/db/library";
import { withWorkspace } from "@/lib/auth";
import { librarySharePath } from "@/lib/library";
import { packSkillZip } from "@/lib/skill-package";

export const GET = withWorkspace(async (_request, context: unknown) => {
  const { id } = await (context as { params: Promise<{ id: string }> }).params;
  if (!librarySharePath(id)) {
    return Response.json({ error: "Skill 编号无效" }, { status: 400 });
  }
  const entry = readAccessibleEntry(id.toLowerCase());
  if (!entry || entry.kind !== "skill") {
    return Response.json({ error: "找不到可下载的 Skill" }, { status: 404 });
  }
  const { filename, buffer } = packSkillZip(entry);
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
