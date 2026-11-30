import { makeInvoke, router, view } from "@forge/bridge";
import type {
  Option,
  Report,
  Revision,
  Setup,
  Workspace,
  Finding,
  Moment,
} from "../src/model";
export interface Api {
  setup(): Promise<Setup>;
  timeline(f: Finding): Promise<Moment[]>;
  pages(title: string): Promise<Option[]>;
  linkedPolicies(id: string): Promise<Option[]>;
  passage(id: string): Promise<Revision>;
  scan(w: { anchor: string; cursor: string }): Promise<Report>;
  change(input: Record<string, unknown>): Promise<Workspace>;
  open(path: string): Promise<unknown>;
  seed(
    concept: string,
    kind: string,
  ): Promise<{ issue: string; existing: boolean }>;
}
export type Prompt = {
  type: string;
  version: number;
  shown: boolean;
  question: string;
};
export type AgentInfo = {
  policyUnavailable: boolean;
  answer: string;
  version: number | null;
  field: { name: string; id: string; value: string } | null;
};
export const invoke = makeInvoke<{
  setup: () => Setup;
  timeline: (p: {
    issueId: string;
    concept: string;
    token: string;
  }) => Moment[];
  pages: (p: { title: string }) => Option[];
  linkedPolicies: (p: { id: string }) => Option[];
  passage: (p: { id: string }) => Revision;
  scan: (w: { anchor: string; cursor: string }) => Report;
  change: (p: Record<string, unknown>) => Workspace;
  agent: () => AgentInfo;
  portal: () => Prompt | null;
  seed: (p: { concept: string; kind: string }) => {
    issue: string;
    existing: boolean;
  };
}>();
export const client: Api = {
  setup: () => invoke("setup"),
  timeline: (f) =>
    invoke("timeline", {
      issueId: f.issueId,
      concept: f.concept,
      token: f.token,
    }),
  pages: (title) => invoke("pages", { title }),
  linkedPolicies: (id) => invoke("linkedPolicies", { id }),
  passage: (id) => invoke("passage", { id }),
  seed: (concept, kind) => invoke("seed", { concept, kind }),
  scan: (w) => invoke("scan", w),
  change: (p) => invoke("change", p),
  open: async (path) => {
    const ctx = await view.getContext();
    await router.open(new URL(path, ctx.siteUrl).toString());
  },
};
