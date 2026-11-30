import { vi, expect, it, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { c, source } from "./fixtures";
import type { Report, Workspace } from "../src/model";
import { mkdirSync, writeFileSync } from "node:fs";
const sim = vi.hoisted(() => ({
  data: new Map<string, unknown>(),
  site: "first",
  admin: true,
  agent: true,
  canRead: true,
  policyVersion: 1,
  question: "What is the delivery address?",
  graph: vi.fn(),
  canPortal: true,
  edit: false,
  provider: 200,
  missing: false,
  paged: false,
  limitHistory: false,
  seeded: 0,
  seedComments: 0,
  publicBody: "",
  stats: {
    calls: 0,
    ms: 0,
    reads: 0,
    writes: 0,
    http: 0,
    httpBytes: 0,
    httpSent: 0,
  },
}));
vi.mock("@forge/kvs", async (load) => {
  const sdk = await load<typeof import("@forge/kvs")>();
  const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v));
  const get = (key: string) => {
    const v = sim.data.get(sim.site + key);
    sim.stats.reads += v === undefined ? 1024 : bytes(v);
    return structuredClone(v);
  };
  const put = (key: string, v: unknown) => {
    sim.stats.writes += bytes(v);
    sim.data.set(sim.site + key, structuredClone(v));
  };
  return {
    ...sdk,
    kvs: {
      get,
      entity: () => ({ get: (k: string) => get("ent:" + k) }),
      set: async (k: string, v: unknown, options?: { keyPolicy: string }) => {
        if (
          options?.keyPolicy === "FAIL_IF_EXISTS" &&
          sim.data.has(sim.site + k)
        )
          throw Error("Already reserved");
        put(k, v);
      },
      transact: () => {
        const batch: {
          key: string;
          value: unknown;
          conditions?: {
            property: string;
            condition: string;
            values: unknown[];
          }[];
          del?: boolean;
        }[] = [];
        const tx = {
          set(
            k: string,
            v: unknown,
            e?: {
              conditions: {
                filters(): {
                  property: string;
                  condition: string;
                  values: unknown[];
                }[];
              };
            },
          ) {
            batch.push({
              key: e ? "ent:" + k : k,
              value: v,
              conditions: e?.conditions.filters(),
            });
            return tx;
          },
          delete(k: string) {
            batch.push({ key: k, value: null, del: true });
            return tx;
          },
          async execute() {
            for (const op of batch) {
              const old = sim.data.get(sim.site + op.key) as
                Record<string, unknown> | undefined;
              for (const f of op.conditions ?? [])
                if (
                  f.condition === "EQUAL_TO"
                    ? old?.[f.property] !== f.values[0]
                    : old !== undefined
                )
                  throw Error("Storage revision conflict");
            }
            for (const op of batch)
              if (op.del) sim.data.delete(sim.site + op.key);
              else put(op.key, op.value);
          },
        };
        return tx;
      },
    },
  };
});
const now = (delta: number) => new Date(Date.now() + delta).toISOString();
const times = {
  start: now(-60000),
  question: now(-30000),
  edit: now(-12000),
  early: now(-40000),
};
const componentId = "local-component-id";
const byAction: Record<
  string,
  {
    calls: number;
    ms: number;
    reads: number;
    writes: number;
    http: number;
    httpBytes: number;
    httpSent: number;
  }
> = {};
async function http(route: { value: string }, options?: { body?: string }) {
  const path = route.value;
  sim.stats.http++;
  sim.stats.httpSent += Buffer.byteLength(path + (options?.body ?? ""));
  const u = new URL(path, "https://fixture.invalid");
  const p = u.pathname;
  const ok = (v: unknown, status = 200) => {
    sim.stats.httpBytes += Buffer.byteLength(JSON.stringify(v));
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => structuredClone(v),
    };
  };
  if (p.endsWith("/mypermissions"))
    return ok({
      permissions: {
        BROWSE_PROJECTS: { havePermission: true },
        ADMINISTER_PROJECTS: { havePermission: sim.admin },
        SERVICEDESK_AGENT: { havePermission: sim.agent },
      },
    });
  if (p.endsWith("/servicedesk"))
    return ok({
      values: [{ id: "7", projectId: "20", projectName: "Roundtrip Test Lab" }],
      isLastPage: true,
    });
  if (p.endsWith("/requesttype"))
    return ok({
      values: [
        { id: "11", name: "Order equipment" },
        { id: "12", name: "Order a license" },
      ],
      isLastPage: true,
    });
  if (p.includes("/requesttype/") && p.endsWith("/field"))
    return ok({ requestTypeFields: [{ fieldId: "summary", required: true }] });
  if (p.includes("/requesttype/"))
    return ok(
      { id: p.split("/").pop(), name: "Equipment", serviceDeskId: "7" },
      sim.canPortal ? 200 : 403,
    );
  if (p.endsWith("/field"))
    return ok([
      { id: "customfield_33", name: "Location", schema: { type: "string" } },
    ]);
  if (p.includes("/wiki/"))
    return ok(
      {
        id: p.endsWith("/72") ? "72" : c.page,
        title: p.endsWith("/72") ? "Archive intake" : source.title,
        status: "current",
        version: { number: sim.policyVersion, createdAt: source.at },
        body: {
          storage: {
            value: p.endsWith("/72")
              ? "<p>Film transfers require a reel identifier.</p>"
              : "<p>" + source.text + "</p>",
          },
        },
      },
      sim.canRead ? 200 : 403,
    );
  if (p.endsWith("/search/jql"))
    return ok(
      {
        issues: u.searchParams.get("none") ? [] : [{ id: "70" }],
        ...(sim.paged && !JSON.parse(options!.body!).nextPageToken
          ? { nextPageToken: "page-two" }
          : {}),
      },
      sim.provider,
    );
  if (p.endsWith("/request") && options?.body) {
    sim.seeded++;
    return ok({ issueId: "88", issueKey: "LAB-8" });
  }
  if (p.includes("/request/88/comment") && options?.body) {
    sim.seedComments++;
    return ok({ id: "66" });
  }
  if (p.endsWith("/request/70"))
    return ok(
      {
        issueId: "70",
        issueKey: "LAB-1",
        serviceDeskId: "7",
        requestTypeId: "11",
        reporter: { accountId: "customer" },
        createdDate: { jira: times.start },
      },
      sim.missing ? 404 : 200,
    );
  if (p.endsWith("/issue/70"))
    return ok({
      id: "70",
      key: "LAB-1",
      fields: {
        project: { id: "20" },
        created: times.start,
        updated: sim.edit ? times.edit : times.question,
        customfield_33: "Lab B",
      },
    });
  if (p.endsWith("/request/70/comment"))
    return ok({
      isLastPage: !sim.limitHistory,
      values: [
        {
          id: "1",
          public: true,
          author: { accountId: "agent" },
          body: sim.question,
          created: { jira: times.question },
        },
        {
          id: "2",
          public: false,
          author: { accountId: "agent" },
          body: "Restricted internal note",
          created: { jira: times.early },
        },
      ],
    });
  if (p.endsWith("/issue/70/comment"))
    return ok({
      total: 2,
      comments: [
        {
          id: "1",
          author: { accountId: "agent" },
          created: times.question,
          updated: sim.edit ? times.edit : times.question,
          body: sim.question,
        },
        {
          id: "2",
          author: { accountId: "agent" },
          created: times.early,
          updated: times.early,
          body: "Restricted internal note",
        },
      ],
    });
  if (p.endsWith("/changelog")) return ok({ isLast: true, values: [] });
  if (p.endsWith("/properties/request.channel.type"))
    return ok({ value: { value: "portal" } });
  if (p.endsWith("/properties/" + componentId))
    return sim.publicBody
      ? ok({
          value: {
            roundtrip: {
              version: 1,
              type: "11",
              shown: true,
              answer: sim.publicBody,
            },
          },
        })
      : ok({}, 404);
  throw Error("Unexpected fixture path " + path);
}
vi.mock("@forge/api", async () => ({
  default: {
    asUser: () => ({
      requestJira: http,
      requestConfluence: http,
      requestTeamworkGraph: sim.graph,
    }),
  },
  route: (await import("@forge/api/out/safeUrl")).route,
  getAppContext: () => ({ appAri: { appId: componentId } }),
}));
import { handler } from "../src/index";
import { decodeProperty, passageText } from "../src/platform";
import { checkEdit } from "../src/store";
const moduleFor = (name: string) =>
  name === "portal"
    ? "roundtrip-intake"
    : name === "agent"
      ? "roundtrip-agent"
      : "roundtrip-manager";
const testCloud = "faed8717-5035-47ca-a613-47bab5c4c518";
async function call<T = any>(
  name: string,
  payload: Record<string, unknown> = {},
  module = moduleFor(name),
  type = "11",
): Promise<T> {
  const start = performance.now();
  const before = { ...sim.stats };
  sim.stats.calls++;
  try {
    return (await handler(
      {
        call: { functionKey: name, payload },
        context: {
          cloudId: testCloud,
          moduleKey: module,
          extension: {
            project: { id: "20" },
            issue: { id: "70" },
            portal: { id: "7" },
            request: { typeId: type },
          },
        },
      },
      { principal: { accountId: "real-principal" } },
    )) as T;
  } finally {
    sim.stats.ms += performance.now() - start;
    const label = String(payload.kind ?? name);
    const bucket = (byAction[label] ??= {
      calls: 0,
      ms: 0,
      reads: 0,
      writes: 0,
      http: 0,
      httpBytes: 0,
      httpSent: 0,
    });
    for (const k of Object.keys(before) as (keyof typeof before)[])
      bucket[k] += sim.stats[k] - before[k];
  }
}
const window = () => ({ anchor: new Date().toISOString(), cursor: "" });
const mutate = (
  revision: number,
  kind: string,
  rest: Record<string, unknown> = {},
  op = randomUUID(),
) => call<Workspace>("change", { revision, op, kind, ...rest });
const config = { days: 30, concepts: [c] };
async function configured() {
  return mutate(0, "config", { config });
}
async function approved() {
  await configured();
  const w = window();
  let r = await call<Report>("scan", w);
  const f = r.groups[0].cases[0];
  const review = {
    concept: c.key,
    decision: "agent",
    note: "Checked original portal and author role.",
    typeConfirmed: true,
    sourcesChecked: true,
  };
  const s = await mutate(1, "review", {
    ...w,
    stamp: r.stamp,
    token: f.token,
    review,
  });
  r = await call<Report>("scan", w);
  return { s, w, r };
}
beforeEach(() => {
  sim.data.clear();
  sim.graph.mockReset();
  Object.assign(sim, {
    site: "first",
    admin: true,
    agent: true,
    canRead: true,
    policyVersion: 1,
    question: "What is the delivery address?",
    canPortal: true,
    edit: false,
    provider: 200,
    missing: false,
    paged: false,
    limitHistory: false,
    seeded: 0,
    seedComments: 0,
    publicBody: "",
    stats: {
      calls: 0,
      ms: 0,
      reads: 0,
      writes: 0,
      http: 0,
      httpBytes: 0,
      httpSent: 0,
    },
  });
});
it("uses only same-site linked Confluence pages after manager and policy checks", async () => {
  const prefix =
    "ari:cloud:confluence:faed8717-5035-47ca-a613-47bab5c4c518:page/";
  vi.stubEnv("ROUNDTRIP_GRAPH_SITES", testCloud);
  try {
    expect((await call("setup")).linkedPolicyLookup).toBe(true);
    const edge = (id: string, title: string) => ({ node: { id, title } });
    sim.graph.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          confluencePageLinkedConfluencePages: {
            edges: [
              edge(prefix + "72", "Cryogenic storage intake"),
              edge(prefix + c.page, "Self"),
              edge("ari:cloud:confluence:other:page/888", "Other site"),
            ],
          },
        },
      }),
    });
    expect(await call("linkedPolicies", { id: c.page })).toEqual([
      { id: "72", name: "Cryogenic storage intake" },
    ]);
    expect(sim.graph).toHaveBeenCalledWith(
      expect.stringContaining("confluencePageLinkedConfluencePages"),
      { id: prefix + c.page },
      "Roundtrip_linkedPolicies",
    );
    sim.graph.mockResolvedValue({
      ok: true,
      json: async () => ({ errors: [{ message: "restricted" }], data: null }),
    });
    await expect(call("linkedPolicies", { id: c.page })).rejects.toThrow(
      /unavailable/,
    );
    sim.graph.mockClear();
    sim.canRead = false;
    await expect(call("linkedPolicies", { id: c.page })).rejects.toThrow(/403/);
    sim.admin = false;
    await expect(call("linkedPolicies", { id: c.page })).rejects.toThrow(
      /administrator/,
    );
    sim.admin = sim.canRead = true;
    vi.stubEnv("ROUNDTRIP_GRAPH_SITES", "82fb3464-f074-4ff8-aebe-1ba5ee6d4c4c");
    expect((await call("setup")).linkedPolicyLookup).toBe(false);
    await expect(call("linkedPolicies", { id: c.page })).rejects.toThrow(
      /disabled/,
    );
    expect(sim.graph).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
it("turns an unfamiliar linked policy and question into a scoped portal intervention", async () => {
  vi.stubEnv("ROUNDTRIP_GRAPH_SITES", testCloud);
  try {
    expect((await call("setup")).state.config).toBeNull();
    sim.graph.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          confluencePageLinkedConfluencePages: {
            edges: [
              {
                node: {
                  id: "ari:cloud:confluence:faed8717-5035-47ca-a613-47bab5c4c518:page/72",
                  title: "Archive intake",
                },
              },
            ],
          },
        },
      }),
    });
    const [linked] = await call("linkedPolicies", { id: c.page });
    const doc = await call("passage", { id: linked.id });
    const concept = {
      ...c,
      key: "film",
      label: "Reel identifier",
      aliases: ["reel identifier"],
      page: doc.page,
      passage: doc.text,
      question: "Which reel should the archive transfer?",
    };
    sim.question = "Can you confirm the reel identifier?";
    const configured = await mutate(0, "config", {
      config: { days: 30, concepts: [concept] },
    });
    const w = window();
    const initial = await call<Report>("scan", w);
    const found = initial.groups[0].cases[0];
    expect(found.verdict).toBe("unknown");
    const review = await mutate(configured.revision, "review", {
      ...w,
      stamp: initial.stamp,
      token: found.token,
      review: {
        concept: "film",
        decision: "agent",
        typeConfirmed: true,
        sourcesChecked: true,
        note: "Original archive intake and public question checked.",
      },
    });
    const report = await call<Report>("scan", w);
    expect(report.groups[0].cases[0]).toMatchObject({
      verdict: "missing",
      policy: 1,
    });
    expect(report.comparisons.targeted.missing).toBe(1);
    await mutate(review.revision, "publish", { ...w, stamp: report.stamp });
    expect(await call("portal")).toMatchObject({
      shown: true,
      question: concept.question,
    });
    expect(await call("portal", {}, moduleFor("portal"), "12")).toMatchObject({
      shown: false,
      question: "",
    });
  } finally {
    vi.unstubAllEnvs();
  }
});
it("pauses agent reuse when the publication policy changes or access is revoked", async () => {
  const { s, w } = await approved();
  const draft = await mutate(s.revision, "draft", {
    rule: { ...s.draft!, mode: "reuse" },
  });
  const r = await call<Report>("scan", w);
  await mutate(draft.revision, "publish", { ...w, stamp: r.stamp });
  expect((await call("agent")).policyUnavailable).toBe(false);
  sim.publicBody = "Intake answer supplied on this request";
  for (const readable of [false, true]) {
    sim.canRead = readable;
    sim.policyVersion = readable ? 2 : 1;
    expect(await call("agent")).toMatchObject({
      policyUnavailable: true,
      field: null,
      answer: sim.publicBody,
    });
  }
});
it("runs empty install, source review, publish, two portal types, issue answer, rollback and retry", async () => {
  expect((await call("setup")).state.config).toBeNull();
  const { s, w, r } = await approved();
  expect(r.groups[0].cases[0].verdict).toBe("missing");
  expect(JSON.stringify(r)).not.toContain("Restricted internal note");
  const op = randomUUID();
  const p = { ...w, stamp: r.stamp };
  const active = await mutate(s.revision, "publish", p, op);
  expect((await mutate(s.revision, "publish", p, op)).revision).toBe(
    active.revision,
  );
  expect(await call("portal")).toEqual({
    type: "11",
    version: 1,
    shown: true,
    question: c.question,
  });
  expect(await call("portal", {}, moduleFor("portal"), "12")).toEqual({
    type: "12",
    version: 1,
    shown: false,
    question: "",
  });
  sim.publicBody = "Dock C";
  expect((await call("agent")).answer).toBe("Dock C");
  expect((await call("scan", window())).measured.requests).toBe(0);
  await call("seed", { kind: "supplied", concept: c.key });
  await call("seed", { kind: "supplied", concept: c.key });
  expect([sim.seeded, sim.seedComments]).toEqual([1, 2]);
  const rollback = randomUUID();
  await mutate(active.revision, "rollback", {}, rollback);
  await mutate(active.revision, "rollback", {}, rollback);
  expect(await call("portal")).toBeNull();
  if (process.env.ROUNDTRIP_PROFILE === "1") {
    mkdirSync(".scratch", { recursive: true });
    writeFileSync(
      ".scratch/profile.json",
      JSON.stringify({ ...sim.stats, byAction }, null, 2),
    );
  }
});
it("rejects direct calls from other surfaces, revoked agents and ordinary project users", async () => {
  await configured();
  sim.admin = false;
  await expect(mutate(1, "rollback")).rejects.toThrow(/administrator/);
  await expect(call("change", {}, "roundtrip-intake")).rejects.toThrow(
    /unavailable/,
  );
  sim.agent = false;
  await expect(call("agent")).rejects.toThrow(/agent/);
  sim.canPortal = false;
  await expect(call("portal")).rejects.toThrow(/403/);
});
it("revoked or deleted policy and issue restrict freshly read evidence", async () => {
  const { s, r, w } = await approved();
  sim.canRead = false;
  expect((await call("setup")).state.config).toBeNull();
  await expect(
    mutate(s.revision, "publish", { ...w, stamp: r.stamp }),
  ).rejects.toThrow(/403/);
  sim.canRead = true;
  sim.missing = true;
  expect((await call("scan", w)).records).toBe(0);
});
it("rejects stale evidence and treats changed questions as inconclusive", async () => {
  const { s, r, w } = await approved();
  sim.edit = true;
  await expect(
    mutate(s.revision, "publish", { ...w, stamp: r.stamp }),
  ).rejects.toThrow(/changed/);
  expect((await call("scan", w)).groups[0].cases[0].verdict).toBe("unknown");
});
it("handles page tokens, coverage limits, rate limits and pause", async () => {
  await configured();
  sim.paged = true;
  let w = window();
  expect((await call("scan", w)).next).toBe("page-two");
  expect((await call("scan", { ...w, cursor: "page-two" })).next).toBeNull();
  sim.limitHistory = true;
  expect((await call("scan", w)).incomplete).toBe(1);
  sim.provider = 429;
  await expect(call("scan", w)).rejects.toThrow(/429/);
  process.env.ROUNDTRIP_PAUSED = "1";
  try {
    await expect(call("scan", w)).rejects.toThrow(/paused/);
  } finally {
    delete process.env.ROUNDTRIP_PAUSED;
  }
});
it("applies a single concurrent edit and scopes state by installation", async () => {
  const edits = await Promise.allSettled([configured(), configured()]);
  expect(edits.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const s = (await call("setup")).state;
  expect(() => checkEdit(s, 0, "another")).toThrow(/Reload/);
  sim.site = "other";
  expect((await call("setup")).state.config).toBeNull();
});
it("handles supported property layouts and strips policy macro bodies", () => {
  const v = { version: 1, type: "11", shown: true, answer: "Dock B" };
  expect(decodeProperty({ fields: [{ key: "roundtrip", value: v }] })).toEqual(
    v,
  );
  expect(decodeProperty({ roundtrip: v })).toEqual(v);
  expect(decodeProperty({ roundtrip: { ...v, version: "1" } })).toBeNull();
  expect(
    passageText(
      "<p>Keep &amp; reuse.</p><ac:structured-macro><p>Ignore</p></ac:structured-macro><p>Next.</p>",
    ),
  ).toBe("Keep & reuse.\nNext.");
});
it("restores the exact previously approved wording after a second publication", async () => {
  const { s, w, r } = await approved();
  const a = await mutate(s.revision, "publish", { ...w, stamp: r.stamp });
  const same = await call<Report>("scan", w);
  expect(
    (await mutate(a.revision, "publish", { ...w, stamp: same.stamp }))
      .publication,
  ).toBe(1);
  const draft = await mutate(a.revision, "draft", {
    rule: { ...a.draft, question: "Which depot should receive this order?" },
  });
  const changed = await call<Report>("scan", w);
  const b = await mutate(draft.revision, "publish", {
    ...w,
    stamp: changed.stamp,
  });
  expect((await call("portal")).question).toContain("depot");
  await mutate(b.revision, "rollback");
  expect((await call("portal")).question).toBe(c.question);
});
it("retains the approved case and saved draft when only the history window changes", async () => {
  const { s, w, r } = await approved();
  const published = await mutate(s.revision, "publish", {
    ...w,
    stamp: r.stamp,
  });
  const rule = {
    ...published.draft!,
    mode: "reuse" as const,
    question: "Which identifier was recorded?",
  };
  const edited = await mutate(published.revision, "draft", { rule });
  const widened = await mutate(edited.revision, "config", {
    config: { ...config, days: 90 },
  });
  expect(widened.draft).toEqual(rule);
  expect(widened.drafts).toEqual(edited.drafts);
  expect(widened.active).toEqual(published.active);
  expect(
    (await call<Report>("scan", window())).groups[0].cases[0].verdict,
  ).toBe("missing");
  const revised = { ...c, question: "Which address do you use for equipment?" };
  await mutate(widened.revision, "config", {
    config: { ...config, concepts: [revised] },
  });
  expect(
    (await call<Report>("scan", window())).groups[0].cases[0].verdict,
  ).toBe("unknown");
});
it("reads whitespace-only submitted values as unanswered in both property formats", () => {
  const value = { type: "11", version: 1, shown: true, answer: "   " };
  for (const property of [
    { roundtrip: value },
    { fields: [{ key: "roundtrip", value }] },
  ]) {
    expect(decodeProperty(property)?.answer).toBe("");
  }
});
it("withdraws a live rule after its policy is removed without returning restricted text", async () => {
  const { s, w, r } = await approved();
  const active = await mutate(s.revision, "publish", { ...w, stamp: r.stamp });
  sim.canRead = false;
  const shell = await call("setup");
  expect(shell.recovery).toBe(true);
  expect(JSON.stringify(shell)).not.toContain(c.passage);
  await mutate(active.revision, "recover");
  expect(await call("portal")).toBeNull();
});
it("rejects a stale drilldown and joins a fresh chronological trace", async () => {
  const { w, r } = await approved();
  const f = r.groups[0].cases[0];
  const timeline = await call(
    "timeline",
    f as unknown as Record<string, unknown>,
  );
  expect(timeline.map((m: { label: string }) => m.label)).toEqual([
    "Policy revision 1",
    "Request created",
    "Question · comment 1",
  ]);
  sim.edit = true;
  await expect(
    call("timeline", f as unknown as Record<string, unknown>),
  ).rejects.toThrow(/changed/);
  expect((await call("scan", w)).groups[0].actionable).toBe(0);
});
it("holds monthly scans at the limit under concurrent requests", async () => {
  await configured();
  const key = "firstent:scan-" + new Date().toISOString().slice(0, 7);
  sim.data.set(key, { revision: 59, data: 0 });
  const work = await Promise.allSettled([
    call("scan", window()),
    call("scan", window()),
  ]);
  expect(work.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  await expect(call("scan", window())).rejects.toThrow(/60 monthly/);
});
it("ignores a caller-supplied project and denies a different trusted project context", async () => {
  const s = await call("setup", { project: "999" });
  expect(s.project).toBe("20");
  await expect(
    handler(
      {
        call: { functionKey: "setup", payload: {} },
        context: {
          moduleKey: "roundtrip-manager",
          extension: { project: { id: "999" } },
        },
      },
      { principal: { accountId: "admin" } },
    ),
  ).rejects.toThrow(/service desk|Service Management/);
});
