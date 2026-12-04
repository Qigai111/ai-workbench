"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WorkbenchBrand } from "@/components/WorkbenchBrand";
import { activeWorkspace, primaryWorkspaces, workspaces } from "@/lib/navigation";
import { Bot, Compass, LayoutDashboard, LogOut, Settings2, UsersRound, Wallet } from "lucide-react";

const icons = { home: LayoutDashboard, ai: Bot, finance: Wallet, discover: Compass, team: UsersRound };

export function AppShell({ children, username, teamAlias }: { children: React.ReactNode; username: string; teamAlias: string }) {
  const pathname = usePathname();
  const active = activeWorkspace(pathname);
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signingOut) return;
    setSigningOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (response.ok) {
        window.location.replace("/login");
        return;
      }
    } catch {
      // Fall through to re-enable the button so the user can retry.
    }
    setSigningOut(false);
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace-content">跳到主要内容</a>
      <header className="shell-header">
        <div className="shell-inner">
          <Link className="brand-link" href="/"><WorkbenchBrand /></Link>
          <nav className="nav" aria-label="主导航">{primaryWorkspaces.map((key) => {
            const { href, label } = workspaces[key];
            const Icon = icons[key];
            return <Link key={key} href={href} className="nav-link" aria-current={active === key ? (href === pathname ? "page" : "location") : undefined}>
              <Icon size={17} aria-hidden="true" /><span>{label}</span>
            </Link>;
          })}</nav>
          <div className="shell-session"><Link href="/settings" className="shell-profile" title={`个人设置 · @${username}`} aria-label={`个人设置，${teamAlias || username}`} aria-current={active === "settings" ? "location" : undefined}>
            <Settings2 size={16} aria-hidden="true" /><span className="shell-identity"><strong>{teamAlias || username}</strong><small>个人设置</small></span>
          </Link>
            <form action="/api/auth/logout" method="post" onSubmit={handleLogout}><button className="button shell-switch" type="submit" disabled={signingOut} title="退出当前账号并切换登录用户" aria-label="退出并切换账号"><LogOut size={16} /><span>{signingOut ? "正在退出…" : "切换账号"}</span></button></form>
          </div>
        </div>
      </header>
      <main className="main" id="workspace-content" tabIndex={-1}>{children}</main>
    </div>
  );
}
