import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Workbench",
  description: "AI 账户额度、账单订阅与团队空间工作台",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
