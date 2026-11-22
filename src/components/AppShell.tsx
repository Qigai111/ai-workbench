"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WorkbenchBrand } from "@/components/WorkbenchBrand";
import { BookOpen, Bot, ChartNoAxesColumnIncreasing, CreditCard, LayoutDashboard, LogOut, Newspaper, Settings2, UsersRound, Wallet } from "lucide-react";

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

export function AppShell({ children, username, teamAlias }: { children: React.ReactNode; username: string; teamAlias: string }) {
  const pathname = usePathname();
  return (
    <div className="app-shell">
      <header className="shell-header">
        <div className="shell-inner">
          <Link className="brand-link" href="/"><WorkbenchBrand /></Link>
          <nav className="nav" aria-label="主导航">
            {links.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return <Link className="nav-link" aria-current={active ? "page" : undefined} href={href} key={href}><Icon size={16} aria-hidden="true" /><span>{label}</span></Link>;
            })}
          </nav>
          <div className="shell-session"><span className="shell-identity" title={`登录名 @${username}`}><strong>{teamAlias || username}</strong>{teamAlias && <small>@{username}</small>}</span>
            <form action="/api/auth/logout" method="post"><button className="button shell-switch" type="submit" title="退出当前账号并切换登录用户" aria-label="退出并切换账号"><LogOut size={16} /><span>切换账号</span></button></form>
          </div>
        </div>
      </header>
      <main className="main">{children}</main>
    </div>
  );
}
