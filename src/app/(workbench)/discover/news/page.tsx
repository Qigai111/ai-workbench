import { Suspense } from "react";
import { NewsAndChannels } from "@/components/NewsAndChannels";

export default function DiscoverNewsPage() {
  return (
    <Suspense fallback={<p className="empty">正在加载资讯与渠道…</p>}>
      <NewsAndChannels />
    </Suspense>
  );
}
