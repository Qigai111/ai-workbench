import type { Metadata, Viewport } from "next";
import { SurveyForm } from "@/components/SurveyForm";

export const metadata: Metadata = {
  title: "AI 使用情况调查问卷 · 爱之家",
  description: "收集成员姓名、学号、每月 AI 花销、常用模型及网站共建维护意向",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function SurveyPage() {
  return <SurveyForm />;
}
