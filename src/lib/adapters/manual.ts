import type { Account } from "@/lib/types";
import type { Adapter, AdapterCapabilities, AdapterResult } from "@/lib/adapters/types";

export class ManualAdapter implements Adapter {
  async probe(account: Account, secret: string): Promise<{ capabilities: AdapterCapabilities; quotaPerUnit: number | null }> {
    void account;
    void secret;
    return { capabilities: { status: false, account: false, todayUsage: false, plan: false }, quotaPerUnit: null };
  }

  async fetchUsage(account: Account, secret: string): Promise<AdapterResult> {
    void account;
    void secret;
    throw new Error("手动账户不支持自动同步");
  }
}
