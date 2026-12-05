import { acknowledgeRelease, readReleaseId } from "@/db/release-reads";
import { isCurrentSession, withWorkspace } from "@/lib/auth";
import { readAuthBody } from "@/lib/auth-body";
import { latestReleaseId, releaseNotes } from "@/lib/release-notes";
import { assertSameOrigin } from "@/lib/validation";
import { workspaceId } from "@/lib/workspace";

// Keep the date field for browser tabs still running the previous release.
const notes = releaseNotes.map((note) => ({ ...note, date: note.publishedAt.slice(0, 10) }));

export const GET = withWorkspace(() => Response.json({ releaseId: latestReleaseId, readId: readReleaseId(workspaceId()), notes }));

export const POST = withWorkspace(async (request) => {
  try { assertSameOrigin(request); } catch { return Response.json({ error: "请求来源无效" }, { status: 403 }); }
  const body = await readAuthBody(request, 1024).catch(() => null) as { releaseId?: unknown } | null;
  const releaseId = releaseNotes.find((entry) => entry.id === body?.releaseId)?.id;
  if (releaseId === undefined) return Response.json({ error: "更新公告不存在" }, { status: 400 });
  if (!isCurrentSession(request)) return Response.json({ error: "请先登录" }, { status: 401 });
  return Response.json({ readId: acknowledgeRelease(workspaceId(), releaseId) });
});
