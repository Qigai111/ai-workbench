import Link from "next/link";

export default function UnavailableShare() {
  return <main className="main"><section className="library-reader"><h1>这条团队分享暂不可用</h1>
    <p>请核对链接，或联系作者确认发布状态。</p><Link className="text-link" href="/resources">返回团队空间</Link>
  </section></main>;
}
