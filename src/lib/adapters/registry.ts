import type { AdapterName } from "@/lib/types";
import type { Adapter } from "@/lib/adapters/types";
import { ManualAdapter } from "@/lib/adapters/manual";
import { NewApiAdapter } from "@/lib/adapters/newapi";

export function getAdapter(name: AdapterName): Adapter {
  if (name === "newapi" || name === "oneapi") return new NewApiAdapter();
  return new ManualAdapter();
}
