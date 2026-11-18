import { AsyncLocalStorage } from "node:async_hooks";

const workspace = new AsyncLocalStorage<number>();

export function workspaceId(): number {
  return workspace.getStore() ?? 1;
}

export function inWorkspace<T>(id: number, action: () => T): T {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("工作区编号无效");
  return workspace.run(id, action);
}
