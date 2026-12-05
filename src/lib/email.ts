import { Resend } from "resend";

let resend: Resend | null = null;

function getResend(): Resend {
  if (!resend) {
    if (!process.env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY 环境变量未设置");
    }
    resend = new Resend(process.env.RESEND_API_KEY);
  }
  return resend;
}

export async function sendChampionNotification(
  userEmail: string,
  userName: string,
  quoteLink: string
): Promise<void> {
  try {
    const resendClient = getResend();
    await resendClient.emails.send({
      from: "AI Workbench <noreply@aiworkbench.app>",
      to: userEmail,
      subject: "🏆 恭喜！你成为了今日 AI 之王",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #f59e0b; text-align: center;">🏆 恭喜！</h1>
          <p style="font-size: 16px; line-height: 1.6;">亲爱的 <strong>${userName}</strong>，</p>
          <p style="font-size: 16px; line-height: 1.6;">
            恭喜你成为今日 AI 之王！你在今天的 token 消费中排名第一，表现卓越！
          </p>
          <p style="font-size: 16px; line-height: 1.6;">
            作为今日冠军，你有机会留下一句名言，与所有成员分享你的智慧。
          </p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${quoteLink}" 
               style="background-color: #f59e0b; color: white; padding: 12px 24px; 
                      text-decoration: none; border-radius: 6px; font-weight: bold; 
                      display: inline-block;">
              填写我的名言
            </a>
          </div>
          <p style="font-size: 14px; color: #666; line-height: 1.6;">
            温馨提示：名言限制在 50 字以内，且只能提交一次，请认真思考后再提交哦！
          </p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;" />
          <p style="font-size: 12px; color: #999; text-align: center;">
            此邮件由 AI Workbench 自动发送，请勿回复
          </p>
        </div>
      `,
      text: `
恭喜 ${userName}！

你成为了今日 AI 之王！你在今天的 token 消费中排名第一，表现卓越！

作为今日冠军，你有机会留下一句名言，与所有成员分享你的智慧。

请访问以下链接填写你的名言：
${quoteLink}

温馨提示：名言限制在 50 字以内，且只能提交一次，请认真思考后再提交哦！

此邮件由 AI Workbench 自动发送，请勿回复
      `.trim(),
    });
  } catch (error) {
    // 记录错误但不抛出，避免中断主流程
    console.error("发送冠军通知邮件失败:", error);
    throw error;
  }
}
