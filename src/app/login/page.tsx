import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { WorkbenchBrand } from "@/components/WorkbenchBrand";

export const metadata = { title: "登录 · AI Workbench" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ updated?: string }> }) {
  if (await currentUser()) redirect("/");
  const { updated } = await searchParams;
  return <main className="login-page">
    <div className="login-card">
      <div className="login-identity"><WorkbenchBrand /><div className="login-art" aria-hidden="true" /></div>
      <div className="login-content">
        <h1>登录工作台</h1>
        <p>查看你的 AI 用量、余额和套餐额度。</p>
        {updated === "1" && <div className="notice" role="status">登录信息已更新，请重新登录。</div>}
        <LoginForm />
        <p className="login-invite">首次使用？请联系管理员开通账户。</p>
      </div>
    </div>
  </main>;
}
