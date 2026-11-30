import { createHash } from "node:crypto";
import {
  action,
  modes,
  type Change,
  type Comment,
  type Concept,
  type Finding,
  type LiveRule,
  type RecordData,
  type Replay,
  type Report,
  type Revision,
  type Rule,
  type Workspace,
} from "./model";

export const digest = (x: unknown) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
const time = (d: string) => Date.parse(d);
const clean = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const matches = (s: string, alias: string) =>
  (" " + clean(s) + " ").includes(" " + clean(alias) + " ");
export function candidate(body: string, c: Concept) {
  return (
    c.aliases.concat(c.label).some((a) => matches(body, a)) &&
    (body.includes("?") ||
      /\b(please (provide|send|share|confirm|specify)|need (the|your)|kindly (provide|share))\b/i.test(
        body,
      ))
  );
}
function explicitAnswer(body: string, c: Concept) {
  for (const line of body.split(/\r?\n/)) {
    const at = line.indexOf(":");
    if (
      at < 0 ||
      !c.aliases
        .concat(c.label)
        .some((a) => clean(a) === clean(line.slice(0, at)))
    )
      continue;
    const v = line.slice(at + 1).trim();
    if (
      !v ||
      /\?|\b(maybe|possibly|tbd|unknown|unsure|pending|n\/a|not sure|or)\b/i.test(
        v,
      )
    )
      return null;
    return v;
  }
  return undefined;
}
export function agentValue(record: RecordData, c: Concept, current: string) {
  if (!record.complete) return null;
  const facts = record.comments
    .filter((n) => n.public && n.actor && n.actor === record.reporter)
    .map((n) => ({ n, value: explicitAnswer(n.body, c) }))
    .filter((f) => f.value !== undefined);
  if (
    facts.some(
      (f) =>
        f.value === null ||
        !Number.isFinite(time(f.n.at)) ||
        time(f.n.updated) !== time(f.n.at),
    )
  )
    return null;
  const mapped = current
    ? explicitAnswer(c.label + ": " + current, c)
    : undefined;
  if (mapped === null) return null;
  const answers = new Set([
    ...(mapped ? [clean(mapped)] : []),
    ...facts.map((f) => clean(f.value!)),
  ]);
  if (answers.size !== 1) return null;
  const last = facts.at(-1);
  return current
    ? { name: c.label, id: c.field, value: current }
    : {
        name: c.label,
        id: "Public comment " + last!.n.id,
        value: last!.value!,
      };
}
export function fieldAt(changes: Change[], field: string, at: string) {
  const seq = changes
    .filter((c) => c.field === field)
    .sort((a, b) => time(a.at) - time(b.at));
  if (
    !seq.length ||
    seq.some((x) => !Number.isFinite(time(x.at)) || time(x.at) === time(at))
  )
    return undefined;
  for (let n = 1; n < seq.length; n++)
    if (
      seq[n].before !== seq[n - 1].after ||
      time(seq[n].at) === time(seq[n - 1].at)
    )
      return undefined;
  const past = seq.filter((x) => time(x.at) < time(at)).at(-1);
  return past
    ? { value: past.after, at: past.at, ref: "change " + past.id }
    : {
        value: seq[0].before,
        at: seq[0].at,
        ref: "prior value in change " + seq[0].id,
      };
}
export function findings(
  record: RecordData,
  c: Concept,
  policies: Revision[],
  reviews: Workspace["reviews"],
): Finding[] {
  if (!c.types.includes(record.type)) return [];
  const out: Finding[] = [];
  for (const q of record.comments.filter((v) => v.public)) {
    const token = digest([
      record.id,
      q,
      record.type,
      c,
      record.updated,
      record.changes,
      record.comments,
      policies.map((p) => [p.version, p.at, p.text]),
    ]);
    const review = reviews[token];
    if (review?.decision === "exclude" || (!candidate(q.body, c) && !review))
      continue;
    const current = policies.find((p) => time(p.at) <= time(q.at));
    const item: Finding = {
      issue: record.key,
      issueId: record.id,
      type: record.type,
      comment: q.id,
      at: q.at,
      text: q.body,
      token,
      concept: c.key,
      verdict: "unknown",
      why: "",
      source: "",
      sourceAt: "",
      actor: review ? "Manager-reviewed agent role" : "Unverified author role",
      policy: current?.version ?? null,
      reviewed: !!review,
    };
    const unknown = (why: string) => {
      item.why = why;
      out.push(item);
    };
    if (
      !record.complete ||
      !Number.isFinite(time(q.at)) ||
      time(q.updated) !== time(q.at)
    ) {
      unknown("Comment revision or source coverage is incomplete.");
      continue;
    }
    if (!current || !current.text.includes(c.passage)) {
      unknown(
        "The approved passage cannot be established at question time. Current policy is available for reference.",
      );
      continue;
    }
    if (!q.actor || !review || !review.typeConfirmed || record.typeChanged) {
      unknown(
        "Confirm the agent role and request type at question time against original evidence.",
      );
      continue;
    }
    if (review.decision === "clarification") {
      unknown("Reviewed as clarification of an ambiguous answer.");
      continue;
    }
    if (!c.required.includes(record.type)) {
      out.push({
        ...item,
        verdict: "irrelevant",
        why: "The reviewed policy excludes this request type.",
        source: c.passage,
        sourceAt: current.at,
      });
      continue;
    }
    const earlier = record.comments.filter(
      (n) => n.public && n.id !== q.id && time(n.at) <= time(q.at),
    );
    const ambiguous = earlier.some(
      (n) =>
        !Number.isFinite(time(n.updated)) ||
        time(n.updated) !== time(n.at) ||
        time(n.at) === time(q.at),
    );
    const facts = earlier
      .filter((n) => n.actor && n.actor === record.reporter)
      .map((n) => ({ v: explicitAnswer(n.body, c), n }))
      .filter((f) => f.v !== undefined);
    const field = c.field ? fieldAt(record.changes, c.field, q.at) : undefined;
    const values = new Set([
      ...facts.flatMap((f) => (f.v ? [clean(f.v)] : [])),
      ...(field?.value ? [clean(field.value)] : []),
    ]);
    if (
      ambiguous ||
      facts.some((f) => f.v === null) ||
      values.size > 1 ||
      (field?.value && explicitAnswer(c.label + ": " + field.value, c) === null)
    ) {
      unknown(
        "Earlier evidence is edited, ambiguous, simultaneous, or conflicting.",
      );
      continue;
    }
    const fact = facts.at(-1);
    if (fact || field?.value) {
      out.push({
        ...item,
        verdict: "available",
        why: "An explicit answer is evidenced before the question.",
        source: fact
          ? "Comment " + fact.n.id + " · " + fact.n.body
          : field!.ref + " · " + field!.value,
        sourceAt: fact?.n.at ?? field!.at,
      });
      continue;
    }
    if (!review.sourcesChecked || (c.field && !field)) {
      unknown(
        "An original intake source is missing or its prior value cannot be reconstructed.",
      );
      continue;
    }
    out.push({
      ...item,
      verdict: "missing",
      why: "Required by the reviewed policy. The reviewer checked original intake and visible sources for a prior answer.",
      source: review.note,
      sourceAt: review.reviewedAt ?? "",
    });
  }
  return out;
}
export function replay(
  records: RecordData[],
  cases: Finding[],
  c: Concept,
  rule: Rule,
): Replay {
  const scope = records.filter((r) => c.types.includes(r.type));
  const result: Replay = {
    requests: scope.length,
    occurrences: cases.length,
    missing: 0,
    available: 0,
    irrelevant: 0,
    burden: 0,
    unchanged: 0,
    unknown: 0,
  };
  for (const rec of scope) {
    const behavior = action(
      { ...rule, types: c.types, required: c.required },
      rec.type,
    );
    const found = cases.filter((i) => i.issueId === rec.id);
    if (behavior === "ask" && !found.some((i) => i.verdict === "missing"))
      result.burden++;
    for (const row of found) {
      if (row.verdict === "unknown") result.unknown++;
      else if (row.verdict === "missing" && behavior === "ask")
        result.missing++;
      else if (row.verdict === "available" && behavior === "show")
        result.available++;
      else if (
        row.verdict === "irrelevant" &&
        behavior === "none" &&
        !rule.exclude.includes(rec.type)
      )
        result.irrelevant++;
      else result.unchanged++;
    }
  }
  return result;
}
export function evaluate(
  records: RecordData[],
  state: Workspace,
  policies: Record<string, Revision[]>,
  anchor: string,
  cursor: string,
  next: string | null,
  seen: number,
): Report {
  if (!state.config || !state.draft)
    throw Error("Configure a concept and draft first.");
  const { draft, config } = state;
  const groups = config.concepts
    .map((c) => {
      const cases = records.flatMap((r) =>
        findings(r, c, policies[c.page] ?? [], state.reviews),
      );
      return {
        concept: c.key,
        cases,
        requests: new Set(cases.map((i) => i.issueId)).size,
        occurrences: cases.length,
        actionable: cases.filter((i) => i.verdict !== "unknown").length,
      };
    })
    .sort(
      (a, b) =>
        b.requests - a.requests ||
        b.actionable - a.actionable ||
        b.occurrences - a.occurrences ||
        a.concept.localeCompare(b.concept),
    );
  const c = config.concepts.find((i) => i.key === draft.concept)!;
  const cases = groups.find((g) => g.concept === c.key)!.cases;
  const comparisons = Object.fromEntries(
    modes.map((mode) => [mode, replay(records, cases, c, { ...draft, mode })]),
  ) as Report["comparisons"];
  const active = state.active;
  const after = records.filter(
    (r) =>
      active &&
      active.types.includes(r.type) &&
      time(r.created) >= time(active.since),
  );
  const marked = after.filter((r) => active && validCapture(r, active));
  const observed = active
    ? records.flatMap((r) =>
        findings(
          r,
          active.definition,
          policies[active.page] ?? [],
          state.reviews,
        ),
      )
    : [];
  const subsequent = observed.filter((f) =>
    after.some((r) => r.id === f.issueId),
  );
  const measured = {
    requests: after.length,
    marked: marked.length,
    prompts: marked.filter((r) => r.capture!.shown).length,
    answered: marked.filter((r) => r.capture!.shown && !!r.capture!.answer)
      .length,
    missingAnswers: marked.filter((r) => r.capture!.shown && !r.capture!.answer)
      .length,
    questions: subsequent.filter(
      (i) => i.reviewed && !i.why.startsWith("Reviewed as clarification"),
    ).length,
    unknown: subsequent.filter((i) => i.verdict === "unknown").length,
    irrelevantPrompts: marked.filter(
      (r) => r.capture!.shown && !active!.required.includes(r.type),
    ).length,
    channels: {} as Record<string, number>,
  };
  for (const r of after)
    measured.channels[r.channel] = (measured.channels[r.channel] ?? 0) + 1;
  const before = records.filter(
    (r) =>
      active &&
      active.types.includes(r.type) &&
      time(r.created) < time(active.since),
  );
  const historical = observed.filter(
    (f) =>
      before.some((r) => r.id === f.issueId) &&
      time(f.at) < time(active!.since),
  );
  const baseline = active
    ? {
        requests: before.length,
        questions: historical.filter((f) => f.reviewed).length,
        missing: historical.filter((f) => f.verdict === "missing").length,
        unknown: historical.filter((f) => f.verdict === "unknown").length,
        from: new Date(time(anchor) - config.days * 86400000).toISOString(),
        until: active.since,
      }
    : null;
  const policyChanged =
    !!active && policies[active.page]?.[0]?.version !== active.policyVersion;
  return {
    groups,
    records: records.length,
    seen,
    incomplete: records.filter((r) => !r.complete).length,
    internal: records.reduce(
      (s, r) => s + r.comments.filter((n) => !n.public).length,
      0,
    ),
    next,
    anchor,
    cursor,
    generated: new Date().toISOString(),
    comparisons,
    measured,
    baseline,
    policyChanged,
    stamp: digest([
      state.revision,
      records,
      policies,
      anchor,
      cursor,
      next,
      seen,
    ]),
  };
}
export function validCapture(r: RecordData, rule: LiveRule) {
  return (
    !!r.capture &&
    r.capture.version === rule.version &&
    r.capture.type === r.type &&
    rule.types.includes(r.type) &&
    r.capture.shown === (action(rule, r.type) === "ask") &&
    (r.capture.shown || !r.capture.answer)
  );
}
