import { getDb } from "@/db/client";
import { currencyCode, minorToCost, summarizeBill, type CashEntry, type CostRow, type MonthBill } from "@/lib/finance";
import { dailyCharge } from "@/lib/team-spend";
import { usageDates, usageRange } from "@/lib/usage-analytics";

type Terms = { effective_on: string; price_minor: number | null; currency: string; billing_cycle: string; auto_renew: number; renew_date: string | null; included_account_id: number | null };
type RankedRow = Omit<CostRow, "gap"> & { reasons: Set<string> };
const finishRows = (rows: Map<string, RankedRow>): CostRow[] => [...rows.values()].map(({ reasons, ...row }) => ({ ...row, gap: [...reasons].join("、") }));

function addDay(rows: Map<string, RankedRow>, source: Omit<CostRow, "amount" | "dates" | "gap">, date: string, amount: number | null, reason = "") {
  const key = `${source.kind}:${source.key}:${source.currency ?? "unknown"}`;
  const row = rows.get(key) ?? { ...source, key, amount: null, dates: [], reasons: new Set<string>() };
  if (amount !== null) row.amount = (row.amount ?? 0) + amount;
  if (reason) {
    row.dates.push(date);
    row.reasons.add(reason);
  }
  rows.set(key, row);
}

export function readSubscriptionCosts(start: string, end: string) {
  const db = getDb();
  const dates = usageDates(start, end);
  const rows = new Map<string, RankedRow>();
  const included = new Map<number, Set<string>>();
  const subscriptions = db.prepare(`SELECT id, name, date(created_at, '+8 hours') AS created_on, date(archived_at, '+8 hours') AS archived_on
    FROM subscriptions WHERE date(created_at, '+8 hours') <= ? AND (archived_at IS NULL OR date(archived_at, '+8 hours') > ?) ORDER BY id`).all(end, start);
  const readTerms = db.prepare("SELECT * FROM subscription_terms WHERE subscription_id = ? AND effective_on <= ? ORDER BY effective_on DESC");
  for (const sub of subscriptions) {
    const terms = readTerms.all(sub.id, end) as unknown as Terms[];
    const source = { key: String(sub.id), title: String(sub.name), kind: "subscription" as const };
    for (const day of dates) {
      if (day < String(sub.created_on) || (sub.archived_on && day >= String(sub.archived_on))) continue;
      const term = terms.find((entry) => entry.effective_on <= day);
      if (!term) {
        addDay(rows, { ...source, currency: null }, day, null, "历史价格或账期未记录");
        continue;
      }
      if (!term.auto_renew && term.renew_date && day > term.renew_date) continue;
      if (term.included_account_id !== null && (term.auto_renew || term.renew_date)) {
        const covered = included.get(term.included_account_id) ?? new Set<string>();
        covered.add(day);
        included.set(term.included_account_id, covered);
      }
      const currency = currencyCode(term.currency);
      const price = term.price_minor === null ? null : minorToCost(term.price_minor);
      const cycle = term.billing_cycle;
      if (currency && price !== null && Number.isSafeInteger(price) && price >= 0
        && (cycle === "monthly" || cycle === "yearly") && (term.auto_renew || term.renew_date)) {
        addDay(rows, { ...source, currency }, day, dailyCharge(cycle, price, day));
      } else addDay(rows, { ...source, currency }, day, null, "缺少金额、币种或可核实的账期");
    }
  }
  return { rows: finishRows(rows), included };
}

function readCosts(start: string, end: string): CostRow[] {
  const db = getDb();
  const dates = usageDates(start, end);
  const rows = new Map<string, RankedRow>();
  const { rows: subscriptions, included } = readSubscriptionCosts(start, end);
  const accounts = db.prepare(`SELECT id, name, adapter,
      date(created_at, '+8 hours') AS created_on,
      date(archived_at, '+8 hours') AS archived_on,
      (SELECT MIN(usage_date) FROM usage_daily_sub2api WHERE account_id = accounts.id) AS first_date
    FROM accounts WHERE adapter IN ('sub2api', 'newapi', 'oneapi', 'manual') OR EXISTS (
      SELECT 1 FROM usage_daily_sub2api WHERE account_id = accounts.id AND usage_date BETWEEN ? AND ?
    ) ORDER BY id`).all(start, end);
  const readDays = db.prepare("SELECT usage_date, actual_cost, currency FROM usage_daily_sub2api WHERE account_id = ? AND usage_date BETWEEN ? AND ?");
  for (const account of accounts) {
    const source = { key: String(account.id), title: String(account.name), kind: "api" as const };
    const actual = new Map(readDays.all(account.id, start, end).map((row) => [String(row.usage_date), row]));
    const covered = included.get(Number(account.id));
    const createdOn = String(account.created_on);
    const firstDate = account.first_date == null ? null : String(account.first_date);
    const trackedFrom = firstDate && firstDate < createdOn ? firstDate : createdOn;
    const isTrackedSource = account.adapter === "sub2api" || actual.size > 0;
    for (const day of dates) {
      if (covered?.has(day)) continue;
      const record = actual.get(day);
      if (!record && account.archived_on && day > String(account.archived_on)) continue;
      if (!record && trackedFrom > end) continue;
      if (!record && !isTrackedSource && day < createdOn) continue;
      const currency = currencyCode(record?.currency as string | null | undefined);
      const amount = record && currency ? record.actual_cost as number | null : null;
      const reason = amount !== null ? "" : !record && day < trackedFrom ? "未接入且无历史记录" :
        record ? "缺少实扣或币种" : isTrackedSource ? "缺少账户日记录" : "该来源未同步实际扣款";
      addDay(rows, { ...source, currency, ...(!isTrackedSource ? { untracked: true } : {}) }, day, amount, reason);
    }
  }

  return [...subscriptions, ...finishRows(rows)];
}

export function readMonthBill(month: string, today: string): MonthBill {
  const { start, end } = usageRange("month", `${month}-01`, today);
  const db = getDb();
  const cash = db.prepare(`SELECT id, paid_on AS paidOn, title, kind, currency, amount_minor AS amountMinor FROM cash_entries
    WHERE paid_on BETWEEN ? AND ? ORDER BY paid_on DESC, id DESC`).all(start, end) as unknown as CashEntry[];
  const budgets = db.prepare("SELECT currency, limit_minor AS limitMinor FROM monthly_budgets WHERE month = ?").all(month)
    .map(({ currency, limitMinor }) => ({ currency: String(currency), limitMinor: Number(limitMinor) }));
  const explicitCurrencies = new Set(budgets.map((b) => b.currency));
  const priorRows = db.prepare(`
    SELECT b.currency, b.limit_minor AS limitMinor, b.month AS fromMonth
    FROM monthly_budgets b
    INNER JOIN (
      SELECT currency, MAX(month) AS max_month
      FROM monthly_budgets
      WHERE month < ?
      GROUP BY currency
    ) latest ON latest.currency = b.currency AND latest.max_month = b.month
    ORDER BY b.currency
  `).all(month);
  const inheritedBudgets = priorRows
    .map((row) => ({ currency: String(row.currency), limitMinor: Number(row.limitMinor), fromMonth: String(row.fromMonth) }))
    .filter((row) => !explicitCurrencies.has(row.currency));
  const rows = readCosts(start, end);
  return {
    month, today, start, end, rows,
    currencies: summarizeBill(rows, cash, budgets),
    cash,
    ...(inheritedBudgets.length > 0 ? { inheritedBudgets } : {}),
  };
}

export function setMonthlyBudget(month: string, currency: string, limit: number | null, clearInherited = false) {
  if (limit === null) {
    if (clearInherited) {
      getDb().prepare("DELETE FROM monthly_budgets WHERE month <= ? AND currency = ?").run(month, currency);
    } else {
      getDb().prepare("DELETE FROM monthly_budgets WHERE month = ? AND currency = ?").run(month, currency);
    }
  } else {
    getDb().prepare(`INSERT INTO monthly_budgets VALUES (?, ?, ?)
      ON CONFLICT(month, currency) DO UPDATE SET limit_minor = excluded.limit_minor`).run(month, currency, limit);
  }
}

export function saveCashEntry(entry: Omit<CashEntry, "id">, id?: number): boolean {
  const values = [entry.paidOn, entry.kind, entry.title, entry.currency, entry.amountMinor] as const;
  if (id === undefined) return Boolean(getDb().prepare("INSERT INTO cash_entries(paid_on, kind, title, currency, amount_minor) VALUES (?, ?, ?, ?, ?)").run(...values).changes);
  return Boolean(getDb().prepare("UPDATE cash_entries SET paid_on = ?, kind = ?, title = ?, currency = ?, amount_minor = ? WHERE id = ?").run(...values, id).changes);
}

export function removeCashEntry(id: number): boolean {
  return Boolean(getDb().prepare("DELETE FROM cash_entries WHERE id = ?").run(id).changes);
}
