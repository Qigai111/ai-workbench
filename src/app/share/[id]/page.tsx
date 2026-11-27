import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { EntryByline, EntryCopyAction, EntrySource, LibraryEntryContent } from "@/components/LibraryEntryContent";
import { readSharedEntry } from "@/db/library";
import { currentUser } from "@/lib/auth";
import { informationKinds, librarySharePath } from "@/lib/library";
import { inWorkspace } from "@/lib/workspace";

export const metadata = { title: "团队分享 · AI Workbench", robots: { index: false, follow: false } };

export default async function SharedEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id.toLowerCase();
  if (!librarySharePath(id)) notFound();
  const user = await currentUser();
  if (!user) redirect(`/login?entry=${id}`);
  const entry = inWorkspace(user.id, () => readSharedEntry(id));
  if (!entry) notFound();
  const information = Object.hasOwn(informationKinds, entry.kind);
  return <AppShell username={user.username} teamAlias={user.teamAlias}>
    <article className="library-reader">
      <Link className="text-link" href={information ? "/information" : "/resources"}>{information ? "返回信息中心" : "返回资源库"}</Link>
      <EntryByline entry={entry} /><h1>{entry.title}</h1>
      {entry.tags && <p className="secondary-text">标签 · {entry.tags}</p>}
      <LibraryEntryContent entry={entry} /><div className="library-actions"><EntrySource entry={entry} /><EntryCopyAction entry={entry} /></div>
    </article>
  </AppShell>;
}
