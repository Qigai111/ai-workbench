# 本站模型调用榜

「AI 榜单与比价」页里的「本站调用」标签，把全体成员在 Sub2API 中转站、Codex 与 Gemini 上的模型调用汇总成一张榜单，回答“团队最近在用什么模型、各用了多少”。

![本站模型调用榜：统一排行行、近 7 天趋势与悬停提示](../screenshots/site-model-usage.png)

## 入口

- 页面：`/discover/rankings?tab=usage`
- 路径：顶部导航「AI 发现」→「AI 榜单与比价」→「本站调用」
- 权限：登录后即可查看；原有「AI 最强榜单 / 新模型上线 / 订阅比价」三个标签和默认页签保持不变

## 功能

### 周期与指标

- 周期：今日 / 本周 / 本月，默认本周，复用 `usageRange()` 的 Asia/Shanghai 口径
- 指标：请求数 / Tokens / API 实扣，默认请求数
- 实扣支持多币种切换（如 CNY、USD）；切换后只展示该币种有实扣记录的模型，避免出现 `CNY 0.00` 的空行

### 榜单行

第 1 名到最后一名的行样式完全一致，不再单独拆分前三名。每行包含：

| 列 | 内容 |
| --- | --- |
| `#` | 名次 |
| 模型 | 模型名，下方显示「N 人在用」 |
| 近 7 天 | 按天用量趋势，列宽自适应，按模型自身峰值归一化 |
| 占比 | 该模型占当前榜单合计的比例 |
| 环比 | 与上一个等长周期相比的涨跌；首次上榜显示 `NEW` |
| 用量 | 当前指标值 + 相对榜首的占比条 |

同名模型跨来源合并为一行，但如果同一模型在多个来源都有数据，调用量会相加。来源徽标本期未展示，数据层保留了 `sources` 字段以备后续使用。

### 成员明细

点击模型行就地展开 Top 5 使用成员：头像、团队别名、该模型用量和占该模型总量的比例。成员明细全员可见，但只展示前 5 名，不暴露完整个人用量。

### 趋势悬停

鼠标在「近 7 天」曲线上移动时：

- 出现竖向参考线和定位圆点
- 浮层显示日期与对应数值（如 `12-03 · 160 次`）
- 浮层淡入 + 轻微缩放上浮，圆点与参考线在日期间平滑滑动
- 浮层通过 portal 渲染到 `body`，不会被列表的 `overflow: hidden` 裁切
- 系统开启「减少动态效果」时自动降级为静态显示

## 数据口径

### 来源

| 来源 | 读取位置 | 模型维度 | 金额 |
| --- | --- | --- | --- |
| Sub2API 中转站 | 每个成员工作区的 `usage_daily_model` | 有 | `actual_cost`，按行内币种 |
| Codex | 身份库 `codex_usage_daily` | 有 | 无 |
| Gemini | 身份库 `shared_quota_buckets` | 有 | `cost_usd`（按内置价目表估算） |
| GLM Coding Plan | — | 无 | — |

GLM 本期未纳入：当前调用的 `/api/monitor/usage/model-usage` 返回的是按时间的 `x_time` / `modelCallCount` / `tokensUsage` 聚合序列，没有模型名字段；`usage_daily_glm` 也只存每天的总请求数与 Tokens。未来如果智谱提供模型级明细，新增一个 reader 即可接入。

### 合并与去重

- 模型名：`trim → 小写 → 连续空白折叠` 后作为合并键；展示名取出现次数最多的原始写法
- Gemini：同一设备、同一 bucket、同一模型的多次上报取 `MAX`，再跨天求和，与团队用量页口径一致
- 人数：按 `user_id` 去重
- 金额：统一换算成 `SUB2API_MONEY_SCALE`（1e8）的整数，便于复用 `formatUsageCost()`
- 环比：与上一个等长周期比较；「今日」对比昨天，「本周」对比上周，「本月」对比上月

### 覆盖提示

如果中转站某些日期只同步了日汇总、没有同步模型明细（`usage_daily_sub2api.models_sampled_at IS NULL`），榜单底部会提示“有 N 天的中转站模型明细尚未同步，相关模型的实际用量可能偏低”。

## API

```http
GET /api/discover/model-usage?period=week
```

参数：

| 参数 | 说明 |
| --- | --- |
| `period` | `day` / `week` / `month`，默认 `week` |
| `date` | 可选，`YYYY-MM-DD`，默认今天（Asia/Shanghai） |

权限：必须登录，否则返回 401。服务端按 `period:date` 做 60 秒内存缓存，最多保留 24 个键。

响应结构（节选）：

```jsonc
{
  "period": "week",
  "start": "2026-11-30",
  "end": "2026-12-06",
  "previousStart": "2026-11-23",
  "previousEnd": "2026-11-29",
  "dates": ["2026-11-30", "..."],
  "rows": [
    {
      "key": "gpt-5.3-codex",
      "model": "gpt-5.3-codex",
      "requests": 1180,
      "tokens": 16755000,
      "costs": { "CNY": 18955000000 },
      "userCount": 2,
      "members": [{ "userId": 1, "requests": 700, "tokens": 9800000, "costs": { "CNY": 12000000000 } }],
      "daily": [{ "date": "2026-11-30", "requests": 150, "tokens": 2100000, "costs": { "CNY": 2300000000 } }],
      "previous": { "requests": 900, "tokens": 12800000, "costs": { "CNY": 14500000000 } },
      "sources": ["codex", "sub2api"]
    }
  ],
  "users": [{ "id": 1, "label": "Float", "avatarData": "data:image/..." }],
  "partialModelDays": 1
}
```

`costs` 中的金额是缩放后的整数（除以 `100_000_000` 得到实际金额），与项目其他用量接口一致。

## 代码结构

| 文件 | 职责 |
| --- | --- |
| `src/lib/site-model-usage.ts` | 纯聚合：合并模型名、周期拆分、成员与每日序列、环比计算 |
| `src/lib/site-model-usage.test.ts` | 聚合逻辑单测 |
| `src/db/site-model-usage.ts` | 跨工作区读取 Sub2API，并读取 Codex、Gemini 数据 |
| `src/app/api/discover/model-usage/route.ts` | 登录校验、参数校验、60 秒缓存 |
| `src/components/SiteModelBoard.tsx` | 榜单 UI、周期/指标切换、趋势悬停、成员展开 |
| `src/app/(workbench)/discover/discover.module.css` | 榜单样式（深色模式全部使用主题变量） |
| `src/components/AiRadarBoard.tsx` | 新增「本站调用」标签并挂载榜单 |

## 本地验证

```bash
npm run lint
npm run type-check
npx vitest run src/lib/site-model-usage.test.ts
npm run build
```

注意：

- 生产构建和完整测试需要 Node ≥ 22.19（`undici@8.12.4` 的要求）
- Windows 上有两个既有测试失败：POSIX 文件权限断言与 `backup.sh` 的 glob 行为
- `codex.test.ts` 需要本机安装官方 Codex CLI

## 已知限制

- GLM 没有模型级明细，本期不参与排名
- Codex 没有金额数据，实扣视角下不会出现
- Gemini 的 `cost_usd` 是按内置价目表估算的，不是真实账单
- 榜单按请求实时遍历所有成员工作区，成员较多时依赖 60 秒缓存；如果团队规模继续增长，可以改为 Worker 预聚合表
- 模型明细未同步的日期只能提示，无法回填

## 后续可扩展

- 来源徽标与来源筛选（数据层已保留 `sources`）
- 厂商 / 来源占比条
- 模型详情抽屉（价格、上下文、外部榜单名次）
- 趋势浮层同时展示请求数、Tokens 与占比
- 榜单快照 / 周报 / CSV 导出
