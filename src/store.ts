import { kvs, Filter, FilterConditions } from "@forge/kvs";
import { empty, type Workspace, type LiveRule } from "./model";
interface Entry {
  revision: number;
  data: Workspace;
}
export const loadState = async (d: string) =>
  (await kvs.entity<Entry>("workspace").get(d))?.data ?? structuredClone(empty);
export function checkEdit(state: Workspace, revision: number, op: string) {
  if (op === state.lastOp) return "repeat";
  if (revision !== state.revision)
    throw Error(
      "Another change was saved. Reload the workspace and review it.",
    );
  return "new";
}
export async function commit(
  d: string,
  old: Workspace,
  next: Workspace,
  op: string,
) {
  const revision = old.revision + 1;
  const result = { ...next, revision, lastOp: op };
  if (Buffer.byteLength(JSON.stringify(result)) > 48000)
    throw Error(
      "Workspace size limit reached. Narrow the concept list or review fewer cases.",
    );
  const conditions = new Filter<Entry>().and(
    "revision",
    old.revision
      ? FilterConditions.equalTo(old.revision)
      : FilterConditions.notExists(),
  );
  const tx = kvs
    .transact()
    .set(
      d,
      { revision, data: result },
      { entityName: "workspace", conditions },
    );
  if (
    result.active !== old.active &&
    JSON.stringify(result.active) !== JSON.stringify(old.active)
  ) {
    const r = result.active;
    if (r)
      tx.set("portal:" + d, {
        version: r.version,
        question: r.question,
        mode: r.mode,
        types: r.types,
        required: r.required,
        exclude: r.exclude,
      });
    else tx.delete("portal:" + d);
  }
  await tx.execute();
  return result;
}
export const portalState = (d: string) =>
  kvs.get<
    Pick<
      LiveRule,
      "version" | "question" | "mode" | "types" | "required" | "exclude"
    >
  >("portal:" + d);
interface Counter {
  revision: number;
  data: number;
}
export async function reserve() {
  if (process.env.ROUNDTRIP_PAUSED === "1")
    throw Error("Expensive operations are paused by the app owner.");
  const key = "scan-" + new Date().toISOString().slice(0, 7);
  const current =
    (await kvs.entity<Counter>("workspace").get(key))?.revision ?? 0;
  if (current >= 60)
    throw Error(
      "This installation used its 60 monthly analysis and publication batches.",
    );
  const conditions = new Filter<Counter>().and(
    "revision",
    current ? FilterConditions.equalTo(current) : FilterConditions.notExists(),
  );
  try {
    await kvs
      .transact()
      .set(
        key,
        { revision: current + 1, data: 0 },
        { entityName: "workspace", conditions },
        { ttl: { value: 40, unit: "DAYS" } },
      )
      .execute();
  } catch {
    throw Error(
      "Another batch is starting or storage is unavailable. Retry once it finishes.",
    );
  }
}
