import type { Metadata } from "next";
import { AntigravityCursorMount } from "@/components/AntigravityCursor";
import "./globals.css";

export const metadata: Metadata = {
  title: "爱之家 · AI 工作台",
  description: "爱之家 — AI 账户额度、账单订阅、选型发现与团队空间",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <AntigravityCursorMount />
        {children}
      </body>
    </html>
  );
}
