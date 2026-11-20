"use client";

import { useState } from "react";
import Link from "next/link";
import { ChartNoAxesColumnIncreasing, ChevronDown, Pencil, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { ClientPage, apiRequest, useApi } from "@/components/ClientPage";
import { Modal } from "@/components/Modal";
import { ResourceCard } from "@/components/ResourceCard";
import { Sub2ApiDetails } from "@/components/Sub2ApiUsage";
import { UsageTrend } from "@/components/UsageTrend";
import { useAccountRefresh } from "@/components/useAccountRefresh";
import type { Account, Subscription } from "@/lib/types";

interface AccountResponse { accounts: Account[]; }
interface SubscriptionResponse { subscriptions: Subscription[]; }

const initialAccount = { name: "", kind: "relay" as Account["kind"], adapter: "newapi" as Account["adapter"], baseUrl: "", currency: "USD", siteTimezone: "Asia/Shanghai", credential: "", credentialKind: "account_token" as "account_token" | "model_key" };
const initialSubscription = { name: "", priceMinor: null as number | null, currency: "CNY", billingCycle: "monthly", renewDate: "", autoRenew: true, manualUsed: "", notes: "" };

function capabilityLabel(key: string, adapter: Account["adapter"]): string {
  if (adapter === "sub2api" && key === "account") return "Key 用量接口";
  if (adapter === "glmcoding") return ({ account: "账户认证", plan: "套餐用量", fiveHour: "5 小时额度", weekly: "周额度", mcp: "MCP 额度" } as Record<string, string>)[key] || key;
  return ({ status: "站点状态", account: "账户余额", todayUsage: "今日消费", plan: "套餐计划" } as Record<string, string>)[key] || key;
}

export default function AiPage() {
  const accounts = useApi<AccountResponse>("/api/accounts", { accounts: [] });
  const subscriptions = useApi<SubscriptionResponse>("/api/subscriptions", { subscriptions: [] });
  const [accountForm, setAccountForm] = useState(initialAccount);
  const [subscriptionForm, setSubscriptionForm] = useState(initialSubscription);
  const [modal, setModal] = useState<"account" | "subscription" | null>(null);
  const [editingAccount, setEditingAccount] = useState<number | null>(null);
  const [editingSubscription, setEditingSubscription] = useState<number | null>(null);
  const [manualAccount, setManualAccount] = useState<Account | null>(null);
  const [manualForm, setManualForm] = useState({ consumedQuota: "", balanceQuota: "", remainingQuota: "" });
  const [message, setMessage] = useState("");
  const { refreshAccount, refreshing } = useAccountRefresh(accounts.refresh, setMessage);

  const reload = async () => { await Promise.all([accounts.refresh(), subscriptions.refresh()]); };
  const probeAccount = async (account: Account) => {
    if (account.adapter === "manual") { setMessage("手动账户不需要连接测试"); return; }
    try {
      const result = await apiRequest<{ capabilities: Record<string, boolean> }>(`/api/accounts/${account.id}/probe`, { method: "POST" });
      await accounts.refresh();
      setMessage(Object.entries(result.capabilities).filter(([, supported]) => supported).map(([key]) => capabilityLabel(key, account.adapter)).join("、") || "站点未返回可用能力");
    } catch (error) { setMessage(error instanceof Error ? error.message : "连接测试失败"); }
  };
  const saveManualUsage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!manualAccount) return;
    const toValue = (value: string) => value.trim() ? Math.round(Number(value)) : null;
    try {
      await apiRequest(`/api/accounts/${manualAccount.id}/manual-usage`, { method: "POST", body: JSON.stringify({ consumedQuota: toValue(manualForm.consumedQuota), balanceQuota: toValue(manualForm.balanceQuota), remainingQuota: toValue(manualForm.remainingQuota) }) });
      setManualAccount(null);
      await accounts.refresh();
      setMessage("手动额度已更新");
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); }
  };
  const editAccount = (account: Account) => {
    setEditingAccount(account.id);
    setAccountForm({ name: account.name, kind: account.kind, adapter: account.adapter, baseUrl: account.baseUrl || "", currency: account.currency, siteTimezone: account.siteTimezone, credential: "", credentialKind: account.credentialKind || "account_token" });
    setModal("account");
  };
  const removeAccount = async (account: Account) => {
    if (!window.confirm(`归档“${account.name}”？历史数据会保留。`)) return;
    try { await apiRequest(`/api/accounts/${account.id}`, { method: "DELETE" }); await accounts.refresh(); setMessage("账户已归档"); } catch (error) { setMessage(error instanceof Error ? error.message : "归档失败"); }
  };
  const createAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const body = accountForm.adapter === "codex" ? { name: accountForm.name, kind: "relay", adapter: "codex" } : { ...accountForm, baseUrl: accountForm.baseUrl || null, credential: accountForm.credential || undefined };
      if (editingAccount) await apiRequest(`/api/accounts/${editingAccount}`, { method: "PATCH", body: JSON.stringify(body) });
      else await apiRequest("/api/accounts", { method: "POST", body: JSON.stringify(body) });
      setAccountForm(initialAccount); setEditingAccount(null); setModal(null); await accounts.refresh(); setMessage(editingAccount ? "账户已更新" : "AI 账户已添加");
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); }
  };
  const createSubscription = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const body = { ...subscriptionForm, renewDate: subscriptionForm.renewDate || null };
      if (editingSubscription) await apiRequest(`/api/subscriptions/${editingSubscription}`, { method: "PATCH", body: JSON.stringify(body) });
      else await apiRequest("/api/subscriptions", { method: "POST", body: JSON.stringify(body) });
      setSubscriptionForm(initialSubscription); setEditingSubscription(null); setModal(null); await subscriptions.refresh(); setMessage(editingSubscription ? "订阅已更新" : "官方订阅已添加");
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败"); }
  };
  const editSubscription = (item: Subscription) => {
    setEditingSubscription(item.id);
    setSubscriptionForm({ name: item.name, priceMinor: item.priceMinor, currency: item.currency, billingCycle: item.billingCycle, renewDate: item.renewDate || "", autoRenew: item.autoRenew, manualUsed: item.manualUsed, notes: item.notes });
    setModal("subscription");
  };
  const archiveSubscription = async (item: Subscription) => {
    if (!window.confirm(`归档“${item.name}”？历史数据会保留。`)) return;
    try { await apiRequest(`/api/subscriptions/${item.id}`, { method: "DELETE" }); await subscriptions.refresh(); setMessage("订阅已归档"); } catch (error) { setMessage(error instanceof Error ? error.message : "归档失败"); }
  };

  const isSub2Api = accountForm.adapter === "sub2api";
  const isCodex = accountForm.adapter === "codex";
  const isPlan = accountForm.adapter === "glmcoding" || accountForm.adapter === "opencodego";
  const relayAccounts = accounts.data.accounts.filter((account) => account.kind === "relay");
  const addAccount = () => { setEditingAccount(null); setAccountForm(initialAccount); setModal("account"); };
  return <ClientPage>
    <div className="topbar"><h1>AI 资源</h1><div className="topbar-actions">
      <Link className="button" href="/ai/usage"><ChartNoAxesColumnIncreasing size={15} aria-hidden="true" />用量分析</Link>
      <button className="icon-button" onClick={() => void reload()} aria-label="刷新列表" title="刷新列表"><RefreshCw size={16} /></button>
      <button className="button primary" onClick={addAccount}><Plus size={15} />添加账户</button>
    </div></div>
    {(accounts.error || subscriptions.error) && <div className="notice page-error" role="alert">{accounts.error || subscriptions.error}</div>}
    <div className="page-grid"><section aria-label="中转站与套餐账户">
      {relayAccounts.length ? <div className="resource-grid">{relayAccounts.map((account) => <ResourceCard key={account.id} account={account} onRefresh={refreshAccount} refreshing={refreshing.has(account.id)}>
        {account.adapter === "sub2api" ? <Sub2ApiDetails usage={account.sub2apiUsage} /> : account.adapter !== "glmcoding" && account.adapter !== "codex" && <div className="trend-wrap"><div className="trend-heading">最近 7 日消耗</div><UsageTrend accountId={account.id} quotaPerUnit={account.quotaPerUnit} currency={account.currency} updatedAt={account.usage?.updatedAt} /></div>}
        {account.adapter === "codex" && <>
          <p className="secondary">在运行工作台的服务器上完成设备授权。将命令里的 <code>用户名</code> 换成你的工作台登录名。</p>
          <div className="notice"><code>npm run codex -- login 用户名 {account.id}</code></div>
          <div className="detail-meta">
            <a className="text-link" href="https://chatgpt.com/codex/settings/usage" target="_blank" rel="noreferrer">Codex 官方用量</a>
            <a className="text-link" href="https://chatgpt.com/Billing" target="_blank" rel="noreferrer">ChatGPT 账单与钱包</a>
            <a className="text-link" href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noreferrer">OpenAI API 账单</a>
          </div>
        </>}
        {(account.credentialHint || account.lastOkAt || Object.keys(account.capabilities).length > 0) && <div className="detail-meta">
          {account.credentialHint && <span>{account.credentialKind === "model_key" ? "模型 Key" : "账户凭据"} · ****{account.credentialHint}</span>}
          {account.lastOkAt && <span>验证于 {new Date(account.lastOkAt).toLocaleDateString("zh-CN")}</span>}
          {Object.values(account.capabilities).some(Boolean) && (account.adapter !== "glmcoding" || account.glmCodingUsage?.snapshot) && <span>支持：{Object.entries(account.capabilities).filter(([, supported]) => supported).map(([key]) => capabilityLabel(key, account.adapter)).join("、")}</span>}
        </div>}
          <div className="detail-actions">
            {account.adapter !== "manual" && account.adapter !== "codex" && <button className="button small" onClick={() => void probeAccount(account)}><ShieldCheck size={13} />测试连接</button>}
            {account.adapter !== "sub2api" && account.adapter !== "glmcoding" && account.adapter !== "codex" && <button className="button small" onClick={() => { setManualAccount(account); setManualForm({ consumedQuota: account.usage?.consumedQuota?.toString() || "", balanceQuota: account.usage?.balanceQuota?.toString() || "", remainingQuota: account.usage?.planRemainingQuota?.toString() || "" }); }} title="手动修正额度">手动额度</button>}
            <button className="button small" onClick={() => editAccount(account)}><Pencil size={13} />编辑</button><button className="button small danger" onClick={() => void removeAccount(account)}><Trash2 size={13} />归档</button>
          </div>
      </ResourceCard>)}</div> : <div className="empty empty-line">{accounts.loading ? "正在读取账户…" : "暂无 AI 账户"}</div>}
    </section>
    <section className="panel"><div className="panel-header"><div><h2>官方订阅</h2><p>额度状态手动维护，续费日和价格单独追踪。</p></div><button className="button small" onClick={() => { setEditingSubscription(null); setSubscriptionForm(initialSubscription); setModal("subscription"); }}><Plus size={14} />添加订阅</button></div>{subscriptions.data.subscriptions.length ? <div className="table-wrap"><table><thead><tr><th>服务</th><th>费用</th><th>续费日</th><th>自动续费</th><th>手动用量</th><th /></tr></thead><tbody>{subscriptions.data.subscriptions.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><div className="secondary">{item.notes || "无备注"}</div></td><td>{item.priceMinor === null ? "价格未知" : `${item.currency} ${(item.priceMinor / 100).toFixed(2)} / ${item.billingCycle === "yearly" ? "年" : item.billingCycle === "monthly" ? "月" : "自定义"}`}</td><td className="secondary">{item.renewDate || "未设置"}</td><td>{item.autoRenew ? "已开启" : "未开启"}</td><td className="secondary">{item.manualUsed || "未填写"}{item.manualUpdatedAt && <div>更新于 {new Date(item.manualUpdatedAt).toLocaleDateString("zh-CN")}</div>}</td><td><div style={{ display: "flex", gap: 4 }}><button className="icon-button" onClick={() => editSubscription(item)} title="编辑"><Pencil size={14} /></button><button className="icon-button" onClick={() => void archiveSubscription(item)} title="归档"><Trash2 size={14} /></button></div></td></tr>)}</tbody></table></div> : <div className="empty">还没有官方订阅。</div>}</section></div>
    {manualAccount && <Modal title={`手动更新额度 · ${manualAccount.name}`} onClose={() => setManualAccount(null)}><form className="form" onSubmit={saveManualUsage}><div className="notice">填写中转站显示的原始 quota 单位；留空的字段保持未知。币种/单位换算沿用站点配置。</div><div className="field"><label>今日消耗 quota</label><input type="number" min="0" step="1" value={manualForm.consumedQuota} onChange={(event) => setManualForm({ ...manualForm, consumedQuota: event.target.value })} /></div><div className="field"><label>当前余额 quota</label><input type="number" min="0" step="1" value={manualForm.balanceQuota} onChange={(event) => setManualForm({ ...manualForm, balanceQuota: event.target.value })} /></div><div className="field"><label>套餐剩余 quota</label><input type="number" min="0" step="1" value={manualForm.remainingQuota} onChange={(event) => setManualForm({ ...manualForm, remainingQuota: event.target.value })} /></div><div className="form-actions"><button type="button" className="button" onClick={() => setManualAccount(null)}>取消</button><button className="button primary">保存额度</button></div></form></Modal>}
    {modal === "account" && <Modal title={editingAccount ? "编辑账户" : "添加账户"} onClose={() => setModal(null)}><form className="form" onSubmit={createAccount}>
      <div className="field"><label htmlFor="account-name">显示名称</label><input id="account-name" required value={accountForm.name} onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })} placeholder="例如：主力中转站" /></div>
      <div className="field"><label htmlFor="account-adapter">适配器</label><select id="account-adapter" value={accountForm.adapter} disabled={Boolean(editingAccount && isCodex)} onChange={(event) => setAccountForm({ ...accountForm, adapter: event.target.value as Account["adapter"], credential: "" })}>
        <option value="newapi">New API</option><option value="oneapi">One API</option><option value="sub2api">Sub2API（模型 Key）</option><option value="opencodego">OpenCode Go</option><option value="glmcoding">GLM Coding Plan</option><option value="codex" disabled={Boolean(editingAccount && !isCodex)}>ChatGPT · Codex</option><option value="manual">手动</option>
      </select></div>
      {(isSub2Api || accountForm.adapter === "newapi" || accountForm.adapter === "oneapi") && <div className="field"><label htmlFor="account-url">站点地址</label><input id="account-url" type="url" required value={accountForm.baseUrl} onChange={(event) => setAccountForm({ ...accountForm, baseUrl: event.target.value })} placeholder={isSub2Api ? "https://example.com/v1" : "https://example.com"} /></div>}
      {isCodex ? <div className="notice">保存后，在账户的「明细与管理」里查看服务器授权命令。</div> : <div className="field"><label htmlFor="account-key">{isSub2Api ? "模型 API Key" : isPlan ? "API Key" : "账户访问凭据"}</label><input id="account-key" type="password" required={!editingAccount && accountForm.adapter !== "manual"} autoComplete="new-password" value={accountForm.credential} onChange={(event) => setAccountForm({ ...accountForm, credential: event.target.value })} placeholder={editingAccount ? "留空保留原凭据" : undefined} /></div>}
      {!isSub2Api && !isCodex && <details className="form-options"><summary>高级设置 <ChevronDown size={14} aria-hidden="true" /></summary><div className="form-row">
        <div className="field"><label htmlFor="account-currency">币种</label><input id="account-currency" value={accountForm.currency} onChange={(event) => setAccountForm({ ...accountForm, currency: event.target.value.toUpperCase() })} /></div>
        <div className="field"><label htmlFor="account-timezone">站点时区</label><input id="account-timezone" value={accountForm.siteTimezone} onChange={(event) => setAccountForm({ ...accountForm, siteTimezone: event.target.value })} /></div>
        <div className="field"><label htmlFor="account-credential-type">凭据类型</label><select id="account-credential-type" value={accountForm.credentialKind} onChange={(event) => setAccountForm({ ...accountForm, credentialKind: event.target.value as typeof accountForm.credentialKind })}><option value="account_token">账户访问凭据</option><option value="model_key">模型调用 Key</option></select></div>
      </div></details>}
      <div className="form-actions"><button type="button" className="button" onClick={() => setModal(null)}>取消</button><button className="button primary">保存账户</button></div>
    </form></Modal>}
    {modal === "subscription" && <Modal title={editingSubscription ? "编辑官方订阅" : "添加官方订阅"} onClose={() => setModal(null)}><form className="form" onSubmit={createSubscription}><div className="field"><label>服务名称</label><input required value={subscriptionForm.name} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, name: event.target.value })} placeholder="ChatGPT Plus / Claude Pro" /></div><div className="form-row"><div className="field"><label htmlFor="subscription-price">价格（当前币种）</label><input id="subscription-price" type="number" min="0" step="0.01" placeholder="留空表示未知" value={subscriptionForm.priceMinor === null ? "" : subscriptionForm.priceMinor / 100} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, priceMinor: event.target.value === "" ? null : Math.round(event.target.valueAsNumber * 100) })} /></div><div className="field"><label>币种</label><input value={subscriptionForm.currency} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, currency: event.target.value.toUpperCase() })} /></div></div><div className="form-row"><div className="field"><label>续费日期</label><input type="date" value={subscriptionForm.renewDate} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, renewDate: event.target.value })} /></div><div className="field"><label>周期</label><select value={subscriptionForm.billingCycle} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, billingCycle: event.target.value })}><option value="monthly">每月</option><option value="yearly">每年</option><option value="custom">自定义</option></select></div></div><div className="field"><label>自动续费</label><div className="filters"><button type="button" className={`filter ${subscriptionForm.autoRenew ? "active" : ""}`} onClick={() => setSubscriptionForm({ ...subscriptionForm, autoRenew: true })}>开启</button><button type="button" className={`filter ${!subscriptionForm.autoRenew ? "active" : ""}`} onClick={() => setSubscriptionForm({ ...subscriptionForm, autoRenew: false })}>关闭</button></div></div><div className="field"><label>当前手动用量</label><input value={subscriptionForm.manualUsed} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, manualUsed: event.target.value })} placeholder="例如：本窗口已用 40/80 条" /></div><div className="field"><label>备注</label><textarea value={subscriptionForm.notes} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, notes: event.target.value })} /></div><div className="form-actions"><button type="button" className="button" onClick={() => setModal(null)}>取消</button><button className="button primary">保存订阅</button></div></form></Modal>}
    {message && <button className="toast" onClick={() => setMessage("")}>{message}</button>}
  </ClientPage>;
}
