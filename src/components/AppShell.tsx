"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { WorkbenchBrand } from "@/components/WorkbenchBrand";
import { BookOpen, Bot, ChartNoAxesColumnIncreasing, CreditCard, LayoutDashboard, LogOut, Menu, Newspaper, Settings2, UsersRound, Wallet, X } from "lucide-react";

const links = [
  { href: "/", label: "总览", icon: LayoutDashboard },
  { href: "/finance", label: "月账单", icon: Wallet },
  { href: "/subscriptions", label: "订阅", icon: CreditCard },
  { href: "/ai/usage", label: "用量分析", icon: ChartNoAxesColumnIncreasing },
  { href: "/team", label: "团队排行", icon: UsersRound },
  { href: "/ai", label: "账户", icon: Bot },
  { href: "/resources", label: "资源库", icon: BookOpen },
  { href: "/information", label: "信息", icon: Newspaper },
  { href: "/settings", label: "设置", icon: Settings2 },
];

function Navigation({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const section = links.find(({ href }) => href === pathname) ?? links.find(({ href }) => href !== "/" && pathname.startsWith(`${href}/`));
  const Icon = open ? X : Menu;
  return <>
    <button className="button nav-toggle" type="button" ref={toggle} aria-controls="main-navigation" aria-expanded={open}
      onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }} onClick={() => setOpen(!open)}>
      <Icon size={18} aria-hidden="true" />导航
    </button>
    <nav id="main-navigation" className={`nav${open ? " nav-open" : ""}`} aria-label="主导航" onKeyDown={(event) => {
      if (event.key === "Escape" && open) { setOpen(false); toggle.current?.focus(); }
    }}>
      {links.map(({ href, label, icon: LinkIcon }) => <Link key={href} href={href} className="nav-link"
        aria-current={href === pathname ? "page" : section?.href === href ? "location" : undefined}
        onClick={() => { if (open) { setOpen(false); toggle.current?.focus(); } }}>
        <LinkIcon size={16} aria-hidden="true" /><span>{label}</span>
      </Link>)}
    </nav>
  </>;
}

export function AppShell({ children, username, teamAlias }: { children: React.ReactNode; username: string; teamAlias: string }) {
  const pathname = usePathname();
  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace-content">跳到主要内容</a>
      <header className="shell-header">
        <div className="shell-inner">
          <Link className="brand-link" href="/"><WorkbenchBrand /></Link>
          <Navigation key={pathname} pathname={pathname} />
          <div className="shell-session"><span className="shell-identity" title={`登录名 @${username}`}><strong>{teamAlias || username}</strong>{teamAlias && <small>@{username}</small>}</span>
            <form action="/api/auth/logout" method="post"><button className="button shell-switch" type="submit" title="退出当前账号并切换登录用户" aria-label="退出并切换账号"><LogOut size={16} /><span>切换账号</span></button></form>
          </div>
        </div>
      </header>
      <main className="main" id="workspace-content" tabIndex={-1}>{children}</main>
    </div>
  );
}
