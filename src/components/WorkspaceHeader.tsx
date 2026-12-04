"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useIsAdmin } from "@/components/AdminContext";
import { workspaces, type Workspace } from "@/lib/navigation";

export function WorkspaceHeader({ area, children }: { area: Workspace; children?: ReactNode }) {
  const pathname = usePathname();
  const isAdmin = useIsAdmin();
  const { label, views } = workspaces[area];
  const visibleViews = views.filter((view) => !view.adminOnly || isAdmin);
  return (
    <header className="workspace-header">
      <div className="workspace-title">
        <h1>{label}</h1>
        {children && <div className="workspace-actions">{children}</div>}
      </div>
      {visibleViews.length > 0 && (
        <nav className="workspace-views" aria-label={`${label}栏目`}>
          {visibleViews.map((view) => (
            <Link href={view.href} key={view.href} aria-current={pathname === view.href ? "page" : undefined}>
              {view.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
