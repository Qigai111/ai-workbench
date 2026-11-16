import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Workbench",
  description: "个人 AI 资源与任务工作台",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
