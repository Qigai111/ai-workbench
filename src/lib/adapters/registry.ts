import type { AdapterName } from "@/lib/types";
import type { Adapter } from "@/lib/adapters/types";
import { ManualAdapter } from "@/lib/adapters/manual";
import { NewApiAdapter } from "@/lib/adapters/newapi";
import { OpenCodeGoAdapter } from "@/lib/adapters/opencodego";
import { GlmCodingAdapter } from "@/lib/adapters/glmcoding";

export function getAdapter(name: AdapterName): Adapter {
  if (name === "newapi" || name === "oneapi") return new NewApiAdapter();
  if (name === "opencodego") return new OpenCodeGoAdapter();
  if (name === "glmcoding") return new GlmCodingAdapter();
  return new ManualAdapter();
}
