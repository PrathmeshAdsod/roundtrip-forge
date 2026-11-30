import Resolver, { type Request } from "@forge/resolver";
import { z } from "zod";
import {
  action,
  empty,
  configSchema,
  id,
  ruleSchema,
  reviewSchema,
  type Config,
  type LiveRule,
  type Workspace,
} from "./model";
import { evaluate, agentValue, chronology, findings, digest } from "./evidence";
import {
  agentContext,
  authorize,
  catalog,
  discoverDesk,
  findPages,
  linkedPolicies,
  issueSource,
  policy,
  portalAccess,
  searchIssues,
  sources,
  SourceError,
} from "./platform";
import { checkEdit, commit, loadState, portalState, reserve } from "./store";
import { seed, samples } from "./sample";
const resolver = new Resolver();
const edit = z.object({
  revision: z.number().int().nonnegative(),
  op: z.uuid(),
});
const windowSpec = z.object({
  anchor: z.iso.datetime(),
  cursor: z.string().max(6000).default(""),
});
const signature = z.string().regex(/^[a-f0-9]{64}$/);
function surface(ctx: Request["context"], key: string) {
  if (ctx.moduleKey !== key || !ctx.accountId)
    throw Error("This action is unavailable in this view.");
}
function linkedLookupEnabled(ctx: Request["context"]) {
  const sites = (process.env.ROUNDTRIP_GRAPH_SITES ?? "").split(",");
  return Boolean(
    ctx.cloudId && sites.some((site) => site.trim() === ctx.cloudId),
  );
}
async function manager(ctx: Request["context"]) {
  surface(ctx, "roundtrip-manager");
  const project = id.parse(String(ctx.extension?.project?.id));
  await authorize(project);
  return discoverDesk(project);
}
async function readable(s: Workspace) {
  const pages = new Set(
    [
      ...(s.config?.concepts.map((c) => c.page) ?? []),
      s.active?.page,
      s.previous?.page,
    ].filter((x): x is string => !!x),
  );
  for (const page of pages) await policy(page);
}
function visible(s: Workspace) {
  return { ...s, reviews: {}, lastBaseline: null };
}
async function validateConfig(config: Config, d: string) {
  const { types, fields } = await catalog(d);
  const docs = await sources(config.concepts);
  for (const c of config.concepts) {
    if (
      c.types.some((t) => !types.some((v) => v.id === t)) ||
      (c.field && !fields.some((f) => f.id === c.field))
    )
      throw Error(
        "Select request types and a text field from the current catalog.",
      );
    if (!docs[c.page][0].text.includes(c.passage))
      throw Error("Copy an exact passage from the current published policy.");
  }
}
resolver.define("setup", async ({ context }) => {
  const d = await manager(context);
  const state = await loadState(d.id);
  let recovery = false;
  try {
    await readable(state);
  } catch (e) {
    if (!(e instanceof SourceError) || ![403, 404].includes(e.status)) throw e;
    recovery = true;
  }
  return {
    desk: d.id,
    project: d.projectId,
    name: d.projectName,
    ...(await catalog(d.id)),
    recovery,
    linkedPolicyLookup: linkedLookupEnabled(context),
    state: recovery ? { ...empty, revision: state.revision } : visible(state),
  };
});
resolver.define("pages", async ({ context, payload }) => {
  await manager(context);
  return findPages(z.string().trim().min(2).max(160).parse(payload.title));
});
resolver.define("passage", async ({ context, payload }) => {
  await manager(context);
  const p = await policy(id.parse(payload.id));
  return { ...p, text: p.text.slice(0, 12000) };
});
resolver.define("linkedPolicies", async ({ context, payload }) => {
  await manager(context);
  if (!linkedLookupEnabled(context))
    throw Error("Linked policy lookup is disabled for this site.");
  const page = id.parse(payload.id);
  await policy(page);
  await reserve();
  return linkedPolicies(String(context.cloudId), page);
});
resolver.define("seed", async ({ context, payload }) => {
  const d = await manager(context);
  await authorize(d.projectId, true);
  const state = await loadState(d.id);
  await readable(state);
  const c = state.config?.concepts.find((c) => c.key === payload.concept);
  if (!c) throw Error("Configure this concept before loading an example.");
  await reserve();
  return seed(d.id, d.projectName, c, z.enum(samples).parse(payload.kind));
});
type Desk = Awaited<ReturnType<typeof manager>>;
async function batch(d: Desk, state: Workspace, w: z.infer<typeof windowSpec>) {
  if (!state.config || !state.draft)
    throw Error("Save setup before analyzing.");
  const t = Date.parse(w.anchor);
  if (t > Date.now() + 10000 || Date.now() - t > 7200000)
    throw Error("Replay expired. Start a new scan.");
  await reserve();
  const from = t - state.config.days * 86400000;
  const config = {
    ...state.config,
    concepts: state.active
      ? [...state.config.concepts, state.active.definition]
      : state.config.concepts,
  };
  const [docs, page] = await Promise.all([
    sources(config.concepts, from),
    searchIssues(d.projectId, config.days, w.cursor),
  ]);
  const rows = [];
  for (const q of page.issues) {
    const row = await issueSource(q.id, d.projectId, d.id, config);
    if (row && Date.parse(row.created) >= from && Date.parse(row.created) <= t)
      rows.push(row);
  }
  const report = evaluate(
    rows,
    state,
    docs,
    w.anchor,
    w.cursor,
    page.nextPageToken ?? null,
    page.issues.length,
  );
  return { docs, report };
}
resolver.define("scan", async ({ context, payload }) => {
  const d = await manager(context);
  return (await batch(d, await loadState(d.id), windowSpec.parse(payload)))
    .report;
});
resolver.define("timeline", async ({ context, payload }) => {
  const d = await manager(context);
  const state = await loadState(d.id);
  const c = state.config?.concepts.find((c) => c.key === payload.concept);
  if (!c) throw Error("Concept unavailable.");
  await reserve();
  const row = await issueSource(
    id.parse(payload.issueId),
    d.projectId,
    d.id,
    state.config!,
  );
  if (!row) throw Error("Request unavailable.");
  const docs = await sources([c], Date.parse(row.created));
  const f = findings(row, c, docs[c.page], state.reviews).find(
    (f) => f.token === payload.token,
  );
  if (!f) throw Error("Sources changed. Refresh the evidence list.");
  return chronology(row, c, f, docs[c.page]);
});
resolver.define("change", async ({ context, payload }) => {
  const d = await manager(context);
  const old = await loadState(d.id);
  const { revision, op } = edit.parse(payload);
  if (payload.kind === "recover") {
    if (checkEdit(old, revision, op) === "repeat")
      return { ...empty, revision: old.revision };
    let inaccessible = false;
    try {
      await readable(old);
    } catch (e) {
      if (!(e instanceof SourceError) || ![403, 404].includes(e.status))
        throw e;
      inaccessible = true;
    }
    if (!inaccessible)
      throw Error("Source access was restored. Reload before making a change.");
    const reset = await commit(
      d.id,
      old,
      { ...structuredClone(empty), publication: old.publication + 1 },
      op,
    );
    return visible(reset);
  }
  await readable(old);
  if (checkEdit(old, revision, op) === "repeat") return visible(old);
  const next = structuredClone(old);
  switch (payload.kind) {
    case "config": {
      const config = configSchema.parse(payload.config);
      await validateConfig(config, d.id);
      if (JSON.stringify(old.config) === JSON.stringify(config))
        return visible(old);
      next.config = config;
      // Changing the scan window or completion filter does not change the evidence definitions.
      if (old.config && digest(old.config.concepts) === digest(config.concepts))
        break;
      next.drafts = [];
      next.reviews = {};
      const c =
        config.concepts.find((c) => c.key === old.draft?.concept) ??
        config.concepts[0];
      next.draft = {
        concept: c.key,
        mode: "targeted",
        exclude: [],
        question: c.question,
      };
      break;
    }
    case "draft": {
      const draft = ruleSchema.parse(payload.rule);
      const c = old.config?.concepts.find((c) => c.key === draft.concept);
      if (!c || draft.exclude.some((t) => !c.types.includes(t)))
        throw Error("Choose a configured concept and request types.");
      if (JSON.stringify(old.draft) === JSON.stringify(draft))
        return visible(old);
      next.drafts = old.draft
        ? [
            ...(old.drafts ?? []),
            { revision: old.revision, rule: old.draft },
          ].slice(-5)
        : [];
      next.draft = draft;
      break;
    }
    case "review":
    case "publish": {
      const { docs, report } = await batch(d, old, windowSpec.parse(payload));
      if (report.stamp !== signature.parse(payload.stamp))
        throw Error("Evidence or permissions changed. Run the replay again.");
      if (payload.kind === "review") {
        const token = signature.parse(payload.token);
        const review = reviewSchema.parse(payload.review);
        if (
          !report.groups
            .find((g) => g.concept === review.concept)
            ?.cases.some((f) => f.token === token)
        )
          throw Error("This question has changed. Refresh evidence.");
        if (Object.keys(old.reviews).length >= 64 && !old.reviews[token])
          throw Error("Review limit reached for this workspace.");
        next.reviews[token] = {
          ...review,
          reviewedAt: new Date().toISOString(),
        };
        break;
      }
      const r = old.draft!;
      const c = old.config!.concepts.find((i) => i.key === r.concept)!;
      if (report.groups.find((g) => g.concept === c.key)?.overlaps)
        throw Error(
          "Resolve overlapping matches by excluding a false match or adjusting the concept aliases.",
        );
      const p = docs[c.page][0];
      if (c.effectiveFrom && Date.parse(c.effectiveFrom) > Date.now())
        throw Error(
          "Wait until the policy is effective before publishing this rule.",
        );
      if (
        !p.text.includes(c.passage) ||
        !report.groups.find((g) => g.concept === c.key)?.actionable
      )
        throw Error(
          "Publication requires a current policy passage and at least one reviewed, actionable case on this page.",
        );
      const live: LiveRule = {
        ...r,
        version: old.publication + 1,
        since: new Date().toISOString(),
        types: c.types,
        required: c.required,
        field: c.field,
        page: c.page,
        policyVersion: p.version,
        label: c.label,
        definition: c,
      };
      if (
        old.active &&
        digest({ ...old.active, version: live.version, since: live.since }) ===
          digest(live)
      )
        return visible(old);
      next.previous = old.active;
      next.active = live;
      next.publication = live.version;
      next.lastBaseline = {
        at: report.anchor,
        requests: report.comparisons[r.mode].requests,
        occurrences: report.comparisons[r.mode].occurrences,
      };
      break;
    }
    case "rollback": {
      if (!old.active) return visible(old);
      if (
        old.previous &&
        (await policy(old.previous.page)).version !== old.previous.policyVersion
      )
        throw Error(
          "Prior policy changed. Review a new draft before restoring it.",
        );
      next.publication++;
      next.active = old.previous
        ? {
            ...old.previous,
            version: next.publication,
            since: new Date().toISOString(),
          }
        : null;
      next.previous = null;
      next.lastBaseline = null;
      break;
    }
    default:
      throw Error("Unknown change.");
  }
  return visible(await commit(d.id, old, next, op));
});
resolver.define("portal", async ({ context }) => {
  surface(context, "roundtrip-intake");
  const d = id.parse(String(context.extension?.portal?.id));
  const t = id.parse(String(context.extension?.request?.typeId));
  await portalAccess(d, t);
  const r = await portalState(d);
  if (!r || !r.types.includes(t) || r.exclude.includes(t)) return null;
  const shown = action(r, t) === "ask";
  return {
    type: t,
    version: r.version,
    shown,
    question: shown ? r.question : "",
  };
});
resolver.define("agent", async ({ context }) => {
  surface(context, "roundtrip-agent");
  const project = id.parse(String(context.extension?.project?.id));
  const issue = id.parse(String(context.extension?.issue?.id));
  await authorize(project, true, issue);
  const d = await discoverDesk(project);
  const s = await loadState(d.id);
  const info = await agentContext(issue, project, s.active);
  if (d.id !== info.desk) throw Error("Issue desk mismatch.");
  const r = s.active;
  const result = info.result;
  let field = null;
  let policyUnavailable = false;
  if (r && action(r, info.type) === "show") {
    try {
      const current = await policy(r.page);
      policyUnavailable =
        current.version !== r.policyVersion ||
        !current.text.includes(r.definition.passage);
    } catch (e) {
      if (!(e instanceof SourceError) || ![403, 404].includes(e.status))
        throw e;
      policyUnavailable = true;
    }
    if (!policyUnavailable) {
      const row = await issueSource(issue, project, d.id, {
        days: 1,
        concepts: [r.definition],
      });
      if (row) field = agentValue(row, r.definition, info.value);
    }
  }
  return {
    answer: result?.type === info.type && result.shown ? result.answer : "",
    version: result?.type === info.type ? result.version : null,
    field,
    policyUnavailable,
  };
});
export const handler = resolver.getDefinitions();
