export interface ReleaseNote {
  id: number;
  version: string;
  publishedAt: string;
  title: string;
  changes: readonly { title: string; description: string }[];
}

export const releaseNotes: readonly ReleaseNote[] = [
  {
    id: 1,
    version: "0.1.0",
    publishedAt: "2026-12-05T17:13:14+08:00",
    title: "订阅账单、团队排行与周额度提醒",
    changes: [
      { title: "订阅和账单放到一起", description: "每项订阅可展开查看所选月份的分摊和已登记实付。点「记付款」即可把一笔已经发生的扣款关联到该订阅。" },
      { title: "团队花费按实际口径统计", description: "中转站的 USD 计量按 1:1 记为人民币，月付和年付订阅按日分摊，有效账期内的费用计入排行。" },
      { title: "首页提醒周额度即将重置", description: "周额度旁显示北京时间和倒计时。距离重置不超过 24 小时且剩余至少 50% 时，会提示「需要开蹬」。" },
    ],
  },
];

export const latestReleaseId = releaseNotes[0]?.id ?? 0;
