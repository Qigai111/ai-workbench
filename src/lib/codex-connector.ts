import { z } from "zod";

export const connectorMode = z.enum(["mock", "local"]);
export type ConnectorMode = z.infer<typeof connectorMode>;
export const reportPath = "/api/codex-connector/snapshots";
export const reportTokenPattern = /^aiw_quota_[A-Za-z0-9_-]{43}$/;
export const freshnessMs = 24 * 60 * 60 * 1000;
export const futureSkewMs = 5 * 60 * 1000;

const timestamp = z.iso.datetime({ precision: 3 });
const windowSchema = z.strictObject({
  usedPercent: z.number().min(0).max(100).nullable(),
  durationMinutes: z.number().int().positive().max(525_600).nullable(),
  resetAt: timestamp.nullable(),
});

export const quotaSchema = z.strictObject({
  plan: z.literal("plus").nullable(),
  limits: z.array(z.strictObject({
    id: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/i),
    primary: windowSchema.nullable(),
    secondary: windowSchema.nullable(),
  })).max(16).refine((limits) => new Set(limits.map(({ id }) => id)).size === limits.length),
  credits: z.strictObject({
    balance: z.string().max(40).regex(/^-?\d+(?:\.\d+)?$/).nullable(),
    unlimited: z.boolean().nullable(),
  }).nullable(),
});

export const quotaReportSchema = z.strictObject({
  version: z.literal(1),
  mode: connectorMode,
  eventId: z.uuidv4(),
  sampledAt: timestamp,
  quota: quotaSchema,
});

export type QuotaReport = z.infer<typeof quotaReportSchema>;

export interface ConnectorState {
  mode: ConnectorMode;
  expiresAt: string | null;
  report: QuotaReport | null;
}

export function quotaIsStale(sampledAt: string, now: number, resetAt?: string | null) {
  return now - Date.parse(sampledAt) >= freshnessMs || Boolean(resetAt && now >= Date.parse(resetAt));
}

export function codexConnectorEnabled() {
  return process.env.AIW_CODEX_CONNECTOR_ENABLED === "true";
}

export function codexMockEnabled() {
  return process.env.AIW_CODEX_CONNECTOR_ALLOW_MOCK === "true";
}
