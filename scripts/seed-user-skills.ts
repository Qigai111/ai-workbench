/**
 * Idempotent seed script that publishes the owner's curated daily-use Skills
 * (sanitized SKILL.md + interactive trigger/output demo previews) into the team Skill catalog.
 *
 * Usage:
 *   node --env-file-if-exists=.env.local --import=tsx scripts/seed-user-skills.ts
 */
import { randomUUID } from "node:crypto";
import { getDb } from "../src/db/client";
import { indexPublishedShare, listWorkspaceUsers } from "../src/db/identity";
import { nowIso } from "../src/lib/time";
import { inWorkspace } from "../src/lib/workspace";

interface SeedSkillSpec {
  title: string;
  task: string;
  tool: string;
  version: string;
  license: string;
  tags: string;
  promptExample: string;
  outcome: string;
  body: string;
}

const CURATED_USER_SKILLS: readonly SeedSkillSpec[] = [
  {
    title: "Handoff · 跨会话/跨工具任务交接",
    task: "收工、暂停、明天继续或换 Agent 工具（Antigravity / Codex / OpenCode / Claude Code）时，把当前目标、已验证证据、踩坑决策与可执行下一步落盘到项目根目录 HANDOFF.md，实现零上下文无缝接力。",
    tool: "Antigravity, Claude Code, Codex, OpenCode",
    version: "1.0.0",
    license: "MIT",
    tags: "任务交接, 跨工具, 工作流, 工程效率",
    promptExample: "今天先收工了，帮我做个 handoff，把今天改动、踩过的坑和明天第一件事写清楚，明天可能换 Codex 继续。",
    outcome: `# HANDOFF — ai-workbench
> 更新: 2026-12-05 01:30 · 工具: Antigravity · 分支: main · 未提交改动: 无

## 1. 当前目标
完成 AI 推荐默认开启深度点评 + 实时榜单切换为 OpenLM Chatbot Arena，验收标准：vitest 全绿、next build 通过、线上同步展示 Claude Fable 5.2 #1。

## 2. 已完成
- [x] 加固站点 AI JSON 容错与自动重试 — 证据: src/lib/site-ai.ts:248 / site-ai.test.ts
- [x] AI 榜单切换至 OpenLM 主源 + AA 备源 — 证据: src/lib/ai-radar-parsers.ts:210 / ai-radar.test.ts

## 3. 关键决策与坑（勿推翻）
- 配额必须在 AI 校验成功后再扣减 — why: 避免上游首次抖动白扣用户当日次数
- 弃用 EvanZhouDev 镜像作为主源 — why: 该镜像滞后漏掉了 Claude Fable 5.2

## 4. 下一步（按序，第 1 条可直接执行）
1. 在项目根目录执行 \`npm run type-check && npm run lint && npx vitest run\` 确认全量测试通过
2. 本地起服务抽查 /discover、/discover/rankings、/discover/skills 桌面与手机端截图

---
[次日换 Codex / OpenCode 后只需说一句「接上昨天的进度」]
Agent 读取 HANDOFF.md → 自动运行 git status / git log 对照现实 →
回复：「目标是完成验证并上线，接下来第 1 步是跑全量单测与构建，确认后我立刻执行？」`,
    body: `---
name: handoff
description: 跨会话/跨工具任务交接。收工、暂停、保存进度、明天继续、换工具（ZCode↔OpenCode↔Codex↔Antigravity）、迁移任务、或接续之前的任务时使用——用户说"收工/交接/保存进度/换工具/接上/继续昨天的/handoff"任一意图都应触发。写模式更新项目根目录 HANDOFF.md；读模式读取并恢复任务，让任何 agent 零上下文接手。
---

# Handoff — 跨工具任务交接

用项目根目录的 \`HANDOFF.md\` 作为任务状态的唯一落盘点，让任务可以在 Antigravity、Claude Code、Codex、OpenCode、ZCode 等任何 agent 工具之间无损接力。

核心原则：**交接的不是会话，是任务状态。** 会话历史搬不动（各工具数据库独立），但"目标/进度/决策/下一步"五段状态文件任何 agent 都能读。

## 第一步：判定模式

- 用户想**结束/暂停/换工具**（"收工""保存进度""明天继续""转到 opencode"）→ **写模式**
- 用户想**继续/接上**（"继续昨天的""接上""接着做"）→ **读模式**
- 判定不了（如"处理一下 handoff"）→ 先问一句再动手。

## 写模式

1. 检查项目根目录是否已有 \`HANDOFF.md\`：有则**增量更新**——"已完成"清单累积、不删旧条目；无则按下方模板新建。
2. 按模板填写。信息来源：本会话实际做过的事、\`git log\`/\`git status\`、用户口述的目标与边界。
3. 更新元信息行（时间 / 工具 / 分支 / 未提交改动有无）。
4. 收尾告知用户一句：建议将 \`HANDOFF.md\` 加入全局 gitignore（\`~/.config/git/ignore\`），避免误提交；若需共享给协作者则可保留在仓库中。

### 质量标准（四条硬性）

1. **证据制**：每个"已完成"条目必须附可验证证据——commit sha、\`file:line\`、测试名三者之一。拿不出证据的条目降级写进"下一步"。
2. **第一动作可执行**："下一步"第 1 条必须具体到"改哪个文件、跑哪条命令"，新 agent 不需要追问就能动手。
3. **决策带 why**：关键决策和踩过的坑必须写原因，防止新 agent 出于好心推翻既定方向、或重踩同一个坑。
4. **禁空话**："继续完善""优化一下""收尾""打磨"都是空话。写不具体就追问用户，或自己拆解成具体动作再落笔。

### HANDOFF.md 模板

\`\`\`markdown
# HANDOFF — <项目名>
> 跨会话/跨工具交接区。收工更新，接活先读。
> 更新: <YYYY-MM-DD HH:mm> · 工具: <工具名> · 分支: <branch> · 未提交改动: <有/无>

## 1. 当前目标
<一段话说清做什么 + 验收标准（怎样算完成）>

## 2. 已完成
- [x] <条目> — 证据: <commit sha / file:line / 测试名>

## 3. 关键决策与坑（勿推翻）
- <决策/坑> — why: <原因>

## 4. 下一步（按序，第 1 条必须可直接执行）
1. <具体动作：文件 + 命令/操作>

## 5. 涉及文件
- <path> — <改过/新建/待删/只读参考>
\`\`\`

## 读模式

1. 读取项目根目录 \`HANDOFF.md\`。不存在则告知用户没有交接记录。
2. **现实对照（必做）**——交接记录可能落后于代码：运行 \`git status\` + \`git log --oneline -5\`，核对"已完成"证据与涉及文件是否与现实一致；有出入以代码现实为准。
3. 向用户**一句话复述**："目标是 X，接下来第一动作是 Y"，确认后再继续任务；不要凭记录直接大改。`,
  },
  {
    title: "Learn OpenSource · 系统带读开源项目",
    task: "刚 clone 一个陌生开源仓库时，按「5 分钟项目画像 → 追踪执行入口 → 剖析架构依赖 → 精读核心代码 → Feynman 复述收束」五阶段带你真正读懂它，并产出可查阅的 LEARNING_NOTES.md。",
    tool: "Codex, Antigravity, Claude Code, OpenCode",
    version: "1.0.0",
    license: "MIT",
    tags: "源码阅读, 学习开源, 架构剖析, 费曼学习",
    promptExample: "我刚把某个开源项目 clone 到当前目录了，带我系统读懂它的架构和核心实现，从第 0 阶段项目侦察开始。",
    outcome: `## 阶段 0：项目画像卡（耗时 2 分钟）
- 一句话定位：轻量级自托管 AI 订阅账单与多中转站用量工作台
- 技术栈：Next.js 16 (App Router) + TypeScript + node:sqlite + 独立 Worker 进程
- 规模：124 个源文件，约 1.8 万行代码（中型单体全栈应用）
- 目录骨架：
  - src/app/      → 页面路由与 REST API 入口
  - src/db/       → SQLite 迁移与用户/工作区数据访问层
  - src/lib/      → 中转站适配器、AI 引擎与榜单同步核心逻辑
  - worker/       → 独立后台轮询进程（定时刷新余额/资讯/榜单）
- 入口线索：下一步建议从 src/lib/adapters/registry.ts 和 worker/index.ts 追踪主调用链

画像对吗？想继续进入「阶段 1：追踪执行入口」，还是先在某块深入？

---
[依次完成 阶段 1 主调用链 → 阶段 2 ASCII 架构图 → 阶段 3 核心三问（做什么/怎么做/为什么这么设计）→ 阶段 4 费曼复述检查，最后自动生成 LEARNING_NOTES.md 并收束停下]`,
    body: `---
name: learn-opensource
description: 克隆/下载一个开源项目后，系统地带用户读懂它——分阶段侦察全景、追踪入口、剖析架构、精读核心代码、理解设计意图，目标是让用户能向别人讲清楚这个项目怎么工作。当用户说"帮我学习/看懂/研究这个开源项目""分析这个仓库""带我读源码""讲讲这个项目怎么实现的"，或刚 clone 完一个项目想搞懂它时使用。
---

# 学习开源项目

分阶段带读一个开源项目，从"完全陌生"到"能讲清楚它怎么工作、为什么这么设计"。这是**理解为主**的学习流——不含构建运行/改代码/提 PR 的动手实践，收束于"认知建模"。

## 目标与完成判据

唯一成功的标志：用户能用自己的话向别人讲清楚以下四点——

1. **定位**：这项目解决什么问题、属于什么领域
2. **架构**：分几个模块、各自职责、怎么协作
3. **核心机制**：关键流程从头到尾怎么跑通
4. **设计权衡**：为什么这么设计、有哪些有意思的取舍

学到这一步就算完成，**主动宣告"学习完成"并停下**，不要无限深挖。

## 三条铁律

1. **大项目不逐文件读**。先用目录树、文件统计、入口信号建全景，再选择性深读。一个上万文件的项目，核心代码往往不超过 10 个文件。
2. **先广度后深度，每阶段收束成一句话**。每个阶段结束时，必须能用一两句话概括"我现在知道了什么"，否则不算完成该阶段。
3. **分阶段推进，每阶段结束主动确认**。问用户"要继续下一阶段吗？还是想在当前这块深入？"——节奏由用户掌控，不要一口气把所有阶段跑完。

## 工作流

### 阶段 0：项目侦察（5 分钟建全景）
1. 读入口信号文件：\`README.md\`、\`AGENTS.md\`/\`CLAUDE.md\`、\`package.json\`/\`go.mod\`/\`Cargo.toml\`/\`CMakeLists.txt\`。
2. 统计顶层目录骨架、文件数与近期 git 提交节奏。
3. 产出「项目画像卡」（一句话定位 / 技术栈 / 规模 / 目录骨架 / 入口线索），确认后再进入下一阶段。

### 阶段 1：追踪执行入口
从 \`main()\` / 路由注册 / 脚本入口追 3–5 层主调用链，每步附 \`file:line\` 与职责，产出「主调用链」。

### 阶段 2：理解架构
从三个视角回答：**模块职责**（3–8 个核心模块）、**依赖关系**（谁依赖谁）、**数据流主线**（\`输入 → [模块A] → [模块B] → 输出\`），产出 ASCII 模块依赖图。

### 阶段 3：核心代码精读（只挑 3–5 个核心文件）
每个文件回答三问：**做什么**、**怎么做的**（附 \`file:line\`）、**为什么这么设计**（识别 trade-off）。

### 阶段 4：学习收束
做 Feynman 复述检查（定位 / 架构 / 机制 / 权衡四问），整理输出 \`LEARNING_NOTES.md\`，随后明确宣告完成并停下。

## 贯穿规则
- 中文输出；所有代码结论必须带 \`file:line\` 证据；没读过的模块明说"未精读"，绝不编造。`,
  },
  {
    title: "电赛信号三人协作包 · NUEDC Signal Team",
    task: "面向全国大学生电子设计竞赛（信号处理/测量类赛题），按硬件/软件/算法三人分工自动生成可审计的「先审核后实施」赛题方案包，含需求追溯、STM32F407 最小闭环、带 ID 任务卡与共享接口冻结。",
    tool: "Codex, Antigravity, Claude Code",
    version: "1.0.0",
    license: "MIT",
    tags: "电赛, 嵌入式, STM32F407, 信号处理, 三人协作",
    promptExample: "这是今年电赛信号类赛题 PDF（双路正弦/三角波频率与相位差测量），按硬件/软件/算法三人分工先出一套审核包，主控 STM32F407。",
    outcome: `已生成「首轮审核包」（未提前生成源码/原理图，等待审核门放行）：

├── 00_审题需求追溯.md     # 逐条摘录题面要求（标注页码/基础项/发挥项/保守假设）
├── 01_总体方案.md         # STM32F407 + 已准入 ADC/AFE 模块最小闭环与供电预算
├── 02_硬件任务包.md       # [H-01] 模拟前端调理与示波器实测准入（含替代路径）
├── 03_软件任务包.md       # [S-01] DMA 双缓冲帧状态机 (FREE→FILLING→READY→PROCESSING)
├── 04_算法任务包.md       # [A-01] 纯 C FFT+插值测频/相位差（附 PC 理想/噪声测试向量）
├── 05_接口_联调_验收.md   # 冻结帧格式 v1.0、采样率、缩放量纲与串口屏只读字段
├── 06_模块验收记录.md     # 实测电平/纹波/通道偏置签收表
└── 07_三人交接与阻塞看板.md
    | 任务卡 | 负责人 | 状态       | 阻塞解除条件 / 补位策略 |
    | H-01   | 硬件   | READY      | 示波器输出 1Vpp 无削波波形后签收 |
    | S-01   | 软件   | READY      | 等待硬件期间先用假帧跑通 UART 与状态机 |
    | A-01   | 算法   | READY      | 先交付 PC 端纯 C 向量与误差验证报告 |

请审阅上述 8 份文档；确认无误后回复「审核通过：基础功能」，再展开 F407 工程骨架与联调实施。`,
    body: `---
name: nuedc-signal-team
description: Create an auditable three-person execution package for Chinese NUEDC signal-processing or measurement problems. Use when a user provides a contest problem as PDF, image, text, or link and needs requirement tracing, F407-first module selection, detailed hardware/software/algorithm task cards, display/report ownership, handoff and blocker management, shared data-interface rules, module acceptance records, or approval-gated implementation.
---

# 电赛信号三人协作

创建“审题后先审核、批准后再实施”的信号类赛题方案包。默认团队为硬件、软件、算法各一人，默认主控为 STM32F407，默认用开发板与已验收模块拼接最小闭环。

## 找到工作区

1. 从当前工作区查找赛题模块库基线文档（若当前目录没有，要求用户提供库存清单；不要猜测库存）。
2. 对 F407 实施任务保持 \`Core / APP / ALGO / BSP\` 分层；仅当用户明确改选或 F407 不可用时再切换其他主控。
3. 为每道赛题创建独立目录，避免覆盖已有赛题方案。

## 审题与审核包

1. 从题面逐条摘录要求，在 \`00_审题需求追溯.md\` 标注页码、图号或截图位置。区分题面事实、待澄清问题和保守假设。
2. 按评分关系拆成基础与扩展；先证明基础闭环可在时间、数量、供电和计算预算内完成。扩展不得阻塞基础。
3. 以 F407 为主控设计最小闭环。优先使用已准入库存模块；现成模块、开发板、洞洞板和必要的小转接/滤波板优先于新主板设计。
4. 只将“已准入”的模块放入关键路径。商家标称、模糊型号、未知电平或数量冲突必须写入风险，并由硬件负责人完成 \`06_模块验收记录.md\`。
5. 生成并填写八份 Markdown：需求追溯、总体方案、硬件任务包、软件任务包、算法任务包、接口联调验收、模块验收记录、三人交接与阻塞看板。

## 详细任务包

1. 把每个角色任务拆为有唯一 ID 的任务卡（如 \`H-01\`、\`S-01\`、\`A-01\`）。不要只写“完成硬件”“实现算法”。
2. 每张任务卡必须写清：开始条件、3 至 6 个具体操作、交付证据、通过判据、接收人、BLOCKED 时的条件补位。
3. 让软件与算法在等待硬件时先完成假帧、接口、PC 测试和故障路径；不要让任何角色纯等待。
4. 固定主责：硬件签收模块/示波器结论，软件签收固件集成/状态机，算法签收向量/算法正确性。补位者只能提交辅助证据，不能替代主责签字。
5. 在 \`07_三人交接与阻塞看板.md\` 为每张任务卡列出 \`NOT_READY\` / \`READY\` / \`BLOCKED\` / \`ACCEPTED\` 状态、交付物、接收人和解除阻塞条件。

## 共享接口

1. 在 \`05_接口_联调_验收.md\` 冻结版本号、通道数、采样率、帧长、样本类型、量纲/缩放、结果字段、状态码和运行时间预算。
2. 明确帧生命周期为 \`FREE -> FILLING -> READY -> PROCESSING -> FREE\`，禁止用单个 ready 标志管理 DMA 与算法并发所有权。
3. 算法先提供 PC 可运行的理想、边界和噪声测试向量；软件先用假帧跑通接口；硬件再提供已知物理信号。结果不一致时按该顺序定位。
4. 保持 \`ALGO\` 为纯 C：不包含 HAL、BSP、生成配置头，也不直接操作外设。

## 审核门与后续实施

- 首轮只交付审核包与简短总结；不要提前生成修改工程的源码、原理图或扩展实现。
- 只有用户明确输入「审核通过：基础功能」后，才生成基础闭环的详细接线、F407 工程骨架、算法实现和联调步骤。
- 只有基础验收表全部通过且用户输入「审核通过：扩展功能」后，才生成扩展部分。`,
  },
];

function seedCuratedUserSkills() {
  const users = listWorkspaceUsers();
  if (users.length === 0) {
    console.error("未找到任何工作区用户，请先初始化登录账号后再运行。");
    process.exitCode = 1;
    return;
  }

  const owner = users.find((u) => u.id === 1) ?? users[0];
  const now = nowIso();
  let inserted = 0;
  let updated = 0;

  inWorkspace(owner.id, () => {
    const db = getDb();
    for (const skill of CURATED_USER_SKILLS) {
      const existing = db
        .prepare("SELECT id, published_at FROM library_entries WHERE kind = 'skill' AND title = ?")
        .get(skill.title) as { id: string; published_at: string | null } | undefined;

      if (existing) {
        const publishedAt = existing.published_at || now;
        db.prepare(`
          UPDATE library_entries
          SET body = ?, tags = ?, tool = ?, version = ?, license = ?, task = ?,
              outcome = ?, prompt_example = ?, published_at = ?, updated_at = ?
          WHERE id = ?
        `).run(
          skill.body,
          skill.tags,
          skill.tool,
          skill.version,
          skill.license,
          skill.task,
          skill.outcome,
          skill.promptExample,
          publishedAt,
          now,
          existing.id,
        );
        indexPublishedShare(existing.id, owner.id);
        updated += 1;
      } else {
        const id = randomUUID();
        db.prepare(`
          INSERT INTO library_entries(
            id, kind, title, body, url, tags, tool, version, license,
            task, model, channel, outcome, prompt_example, pricing, region,
            published_at, updated_at
          ) VALUES (?, 'skill', ?, ?, '', ?, ?, ?, ?, ?, '', '', ?, ?, '', '', ?, ?)
        `).run(
          id,
          skill.title,
          skill.body,
          skill.tags,
          skill.tool,
          skill.version,
          skill.license,
          skill.task,
          skill.outcome,
          skill.promptExample,
          now,
          now,
        );
        indexPublishedShare(id, owner.id);
        inserted += 1;
      }
    }
  });

  console.log(`SEED_USER_SKILLS_OK owner=${owner.id} (${owner.teamAlias || "owner"}) inserted=${inserted} updated=${updated} total=${CURATED_USER_SKILLS.length}`);
}

seedCuratedUserSkills();
