"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { workspaces, type Workspace } from "@/lib/navigation";

export function WorkspaceHeader({ area, children }: { area: Workspace; children?: ReactNode }) {
  const pathname = usePathname();
  const { label, views } = workspaces[area];
  return <header className="workspace-header">
    <div className="workspace-title"><h1>{label}</h1>{children && <div className="workspace-actions">{children}</div>}</div>
    {views.length > 0 && <nav className="workspace-views" aria-label={`${label}栏目`}>
      {views.map((view) => <Link href={view.href} key={view.href} aria-current={pathname === view.href ? "page" : undefined}>{view.label}</Link>)}
    </nav>}
  </header>;
}
