"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, CheckSquare, LayoutDashboard, Settings2 } from "lucide-react";

const links = [
  { href: "/", label: "今日", icon: LayoutDashboard },
  { href: "/ai", label: "AI 资源", icon: Bot },
  { href: "/tasks", label: "任务", icon: CheckSquare },
  { href: "/settings", label: "设置", icon: Settings2 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="app-shell">
      <header className="shell-header">
        <div className="shell-inner">
          <Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">A</span>AI Workbench</Link>
          <nav className="nav" aria-label="主导航">
            {links.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
              return <Link className="nav-link" aria-current={active ? "page" : undefined} href={href} key={href}><Icon size={16} aria-hidden="true" /><span>{label}</span></Link>;
            })}
          </nav>
        </div>
      </header>
      <main className="main">{children}</main>
    </div>
  );
}
