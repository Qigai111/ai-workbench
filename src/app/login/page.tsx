import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { ToastProvider } from "@/components/ToastProvider";
import { WorkbenchBrand } from "@/components/WorkbenchBrand";
import { isEmailDeliveryConfigured } from "@/lib/email";
import { librarySharePath } from "@/lib/library";

export const metadata = { title: "登录 · 爱之家" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ updated?: string; entry?: string | string[] }> }) {
  const { updated, entry } = await searchParams;
  const destination = librarySharePath(entry) ?? "/";
  if (await currentUser()) redirect(destination);
  const emailVerificationAvailable = isEmailDeliveryConfigured();
  return <main className="login-page">
    <div className="login-card">
      <div className="login-identity"><WorkbenchBrand /><div className="login-art" aria-hidden="true" /></div>
      <div className="login-content">
        <h1>登录爱之家</h1>
        <p>{destination === "/" ? "查看你的 AI 用量、余额和套餐额度，支持邮箱验证登录与头像更换。" : "使用自己的工作台账号登录后，即可查看团队分享。"}</p>
        {updated === "1" && <div className="notice" role="status">登录信息已更新，请重新登录。</div>}
        <ToastProvider>
          <LoginForm destination={destination} emailVerificationAvailable={emailVerificationAvailable} />
        </ToastProvider>
        <p className="login-invite">首次使用？请联系管理员开通账户。</p>
      </div>
    </div>
  </main>;
}
