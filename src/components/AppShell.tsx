"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminProvider } from "@/components/AdminContext";
import { FeedbackModal } from "@/components/FeedbackModal";
import { WorkbenchBrand } from "@/components/WorkbenchBrand";
import { activeWorkspace, primaryWorkspaces, workspaces } from "@/lib/navigation";
import { Bot, Compass, LayoutDashboard, LogOut, MessageSquarePlus, Settings2, Shield, UsersRound, Wallet } from "lucide-react";

const icons = { home: LayoutDashboard, ai: Bot, finance: Wallet, discover: Compass, team: UsersRound };

export function AppShell({ children, username, teamAlias, isAdmin = false }: { children: React.ReactNode; username: string; teamAlias: string; isAdmin?: boolean }) {
  const pathname = usePathname();
  const active = activeWorkspace(pathname);
  const [signingOut, setSigningOut] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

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
    <AdminProvider isAdmin={isAdmin}>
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
            <div className="shell-session">
              <button
                type="button"
                className="button small shell-feedback-btn"
                onClick={() => setFeedbackOpen(true)}
                title="反馈体验问题或功能建议"
                aria-label="意见反馈"
              >
                <MessageSquarePlus size={15} aria-hidden="true" />
                <span>反馈</span>
              </button>
              {isAdmin && (
                <Link
                  href="/settings/admin"
                  className="button small shell-admin-btn"
                  title="站长管理后台：成员分配、用户反馈、邀请链接与站点 AI 配置"
                  aria-label="站长管理后台"
                  aria-current={pathname === "/settings/admin" ? "page" : undefined}
                >
                  <Shield size={15} aria-hidden="true" />
                  <span>管理</span>
                </Link>
              )}
              <Link href="/settings" className="shell-profile" title={`个人设置 · @${username}`} aria-label={`个人设置，${teamAlias || username}`} aria-current={active === "settings" && pathname !== "/settings/admin" ? "location" : undefined}>
                <Settings2 size={16} aria-hidden="true" /><span className="shell-identity"><strong>{teamAlias || username}</strong><small>{isAdmin ? "站长 · 设置" : "个人设置"}</small></span>
              </Link>
              <form action="/api/auth/logout" method="post" onSubmit={handleLogout}><button className="button shell-switch" type="submit" disabled={signingOut} title="退出当前账号并切换登录用户" aria-label="退出并切换账号"><LogOut size={16} /><span>{signingOut ? "正在退出…" : "切换账号"}</span></button></form>
            </div>
          </div>
        </header>
        <main className="main" id="workspace-content" tabIndex={-1}>{children}</main>
        {feedbackOpen && <FeedbackModal pathname={pathname} onClose={() => setFeedbackOpen(false)} />}
      </div>
    </AdminProvider>
  );
}
