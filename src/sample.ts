import { kvs } from "@forge/kvs";
import { seedRequest, seedComment, sampleFields } from "./platform";
import { type Concept } from "./model";
export const samples = ["missing", "supplied", "other-type"] as const;
type Sample = (typeof samples)[number];
interface Receipt {
  phase: "reserved" | "created" | "done";
  issue?: string;
}
export async function seed(d: string, name: string, c: Concept, kind: Sample) {
  if (!/^Roundtrip\b.*\bLab$/i.test(name))
    throw Error(
      "Samples require a dedicated service desk named Roundtrip … Lab.",
    );
  const key = "sample:" + d + ":" + kind;
  const existing = await kvs.get<Receipt>(key);
  if (existing?.phase === "done")
    return { issue: existing.issue!, existing: true };
  if (existing)
    throw Error(
      "Earlier creation has an uncertain outcome. Inspect the lab " +
        (existing.issue ?? "queue") +
        " before making further sample requests.",
    );
  const t =
    kind === "other-type"
      ? c.types.find((v) => !c.required.includes(v))
      : c.required[0];
  if (!t)
    throw Error(
      "Select a suitable required or excluded-by-policy request type in Setup.",
    );
  const summary =
    "Roundtrip fictional example · " +
    {
      missing: "First supply order",
      supplied: "Second supply order",
      "other-type": "Service information",
    }[kind];
  const fields = await sampleFields(
    d,
    t,
    summary,
    "Fictional onboarding example for " + c.label + ".",
  );
  await kvs.set(key, { phase: "reserved" }, { keyPolicy: "FAIL_IF_EXISTS" });
  const req = await seedRequest(d, t, fields);
  await kvs.set(key, { phase: "created", issue: req.issueKey });
  if (kind === "supplied")
    await seedComment(req.issueId, c.label + ": Lab A17");
  await seedComment(req.issueId, c.question);
  await kvs.set(key, { phase: "done", issue: req.issueKey });
  return { issue: req.issueKey, existing: false };
}
