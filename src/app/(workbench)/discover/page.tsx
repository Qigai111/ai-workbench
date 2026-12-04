import { Suspense } from "react";
import { AiAdvisor } from "@/components/AiAdvisor";

export default function DiscoverPage() {
  return (
    <Suspense fallback={<p className="empty">正在加载 AI 选型中心…</p>}>
      <AiAdvisor />
    </Suspense>
  );
}
