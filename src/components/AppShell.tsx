"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, CheckSquare, LayoutDashboard, Settings2 } from "lucide-react";

const links = [
  { href: "/", label: "今日工作台", icon: LayoutDashboard },
  { href: "/ai", label: "AI 资源", icon: Bot },
  { href: "/tasks", label: "任务安排", icon: CheckSquare },
  { href: "/settings", label: "设置", icon: Settings2 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="app-shell">
      <aside className="rail">
        <div className="brand">
          <div className="brand-mark">A</div>
          <div className="brand-copy">
            <div className="brand-title">AI Workbench</div>
            <div className="brand-subtitle">个人资源工作台</div>
          </div>
        </div>
        <nav className="nav" aria-label="主导航">
          {links.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === href : pathname.startsWith(href);
            return <Link className={`nav-link${active ? " active" : ""}`} href={href} key={href} title={label}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></Link>;
          })}
        </nav>
        <div className="rail-footer">本地数据<br />默认仅监听 127.0.0.1</div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
