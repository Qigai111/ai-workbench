import Link from "next/link";
import { redirect } from "next/navigation";
import { inspectInviteToken } from "@/db/identity";
import { currentUser } from "@/lib/auth";
import { InviteRegisterForm } from "@/components/InviteRegisterForm";
import { WorkbenchBrand } from "@/components/WorkbenchBrand";

export const metadata = {
  title: "受邀注册 · AI Workbench",
  robots: { index: false, follow: false },
};

const statusMessages: Record<string, string> = {
  not_found: "该邀请链接不存在或格式有误，请联系站长重新发送。",
  revoked: "该邀请链接已被站长撤销。",
  expired: "该邀请链接已过期，请联系站长重新生成。",
  exhausted: "该邀请链接的使用名额已用完，请联系站长重新生成。",
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  if (await currentUser()) redirect("/");
  const { token } = await params;
  const info = inspectInviteToken(token);

  return (
    <main className="login-page">
      <div className="login-card">
        <div className="login-identity">
          <WorkbenchBrand />
          <div className="login-art" aria-hidden="true" />
        </div>
        <div className="login-content">
          <h1>受邀开通独立工作区</h1>
          {info.valid ? (
            <>
              <p>
                {info.note ? `邀请备注：${info.note} · ` : ""}
                剩余可用名额 {info.remainingUses} 个。注册后将拥有独立的 AI 账户、账单与资料工作区。
              </p>
              <InviteRegisterForm token={token} />
              <p className="login-invite">
                已有账号？<Link className="text-link" href="/login">返回登录</Link>
              </p>
            </>
          ) : (
            <>
              <p className="notice" role="alert">{statusMessages[info.status] ?? "该邀请链接当前不可用。"}</p>
              <p className="login-invite">
                已有账号？<Link className="text-link" href="/login">直接登录工作台</Link>
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
