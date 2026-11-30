import { z } from "zod";

export const id = z.string().regex(/^\d{1,18}$/);
const short = z.string().trim().min(2).max(120);
export const modes = ["targeted", "everyone", "reuse", "suppress"] as const;
export type Mode = (typeof modes)[number];
export const conceptSchema = z
  .object({
    key: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
    label: short,
    formKey: z.string().trim().max(100).optional(),
    effectiveFrom: z.iso.datetime().optional(),
    aliases: z.array(short).min(1).max(16),
    field: z
      .string()
      .regex(/^customfield_\d+$/)
      .or(z.literal("")),
    page: id,
    passage: z.string().trim().min(8).max(650),
    types: z.array(id).min(1).max(16),
    required: z.array(id).max(16),
    question: z.string().trim().min(4).max(180),
  })
  .refine(
    (c) => c.required.every((t) => c.types.includes(t)),
    "Required types must be in scope.",
  );
export type Concept = z.infer<typeof conceptSchema>;
export const configSchema = z
  .object({
    days: z.number().int().min(1).max(90),
    historyScope: z.enum(["completed", "all"]).optional(),
    concepts: z.array(conceptSchema).min(1).max(5),
  })
  .refine(
    (c) => new Set(c.concepts.map((v) => v.key)).size === c.concepts.length,
    "Use unique concept keys.",
  );
export type Config = z.infer<typeof configSchema>;
export const ruleSchema = z.object({
  concept: z.string().max(40),
  mode: z.enum(modes),
  question: z.string().trim().min(4).max(180),
  exclude: z.array(id).max(16),
});
export type Rule = z.infer<typeof ruleSchema>;
export type LiveRule = Rule & {
  version: number;
  since: string;
  types: string[];
  required: string[];
  field: string;
  page: string;
  policyVersion: number;
  label: string;
  definition: Concept;
};
export function action(
  rule: Pick<LiveRule, "mode" | "types" | "required" | "exclude">,
  type: string,
) {
  if (!rule.types.includes(type) || rule.exclude.includes(type)) return "none";
  if (rule.mode === "everyone") return "ask";
  if (rule.mode === "suppress" || !rule.required.includes(type)) return "none";
  return rule.mode === "reuse" ? "show" : "ask";
}
export interface Revision {
  page: string;
  version: number;
  at: string;
  text: string;
  title: string;
}
export interface Comment {
  id: string;
  at: string;
  updated: string;
  public: boolean;
  actor: string;
  body: string;
}
export interface Change {
  id: string;
  at: string;
  field: string;
  before: string | null;
  after: string | null;
}
export interface Capture {
  version: number;
  type: string;
  shown: boolean;
  answer: string;
}
export interface RecordData {
  completed?: boolean;
  formAnswers?: { id: string; key: string; value: string; updated: string }[];
  id: string;
  key: string;
  type: string;
  created: string;
  updated: string;
  reporter: string;
  comments: Comment[];
  changes: Change[];
  complete: boolean;
  typeChanged: boolean;
  capture: Capture | null;
  channel: string;
  currentValue?: string;
}
export type Verdict = "missing" | "available" | "irrelevant" | "unknown";
export interface Moment {
  at: string;
  label: string;
  text: string;
}
export const reviewSchema = z.object({
  concept: z.string().max(40),
  decision: z.enum(["agent", "clarification", "exclude"]),
  note: z.string().trim().min(8).max(260),
  typeConfirmed: z.boolean(),
  sourcesChecked: z.boolean(),
});
export type Review = z.infer<typeof reviewSchema> & { reviewedAt?: string };
export interface Finding {
  issue: string;
  issueId: string;
  type: string;
  comment: string;
  at: string;
  text: string;
  token: string;
  concept: string;
  verdict: Verdict;
  why: string;
  source: string;
  sourceAt: string;
  actor: string;
  policy: number | null;
  passageVerified: boolean;
  reviewed: boolean;
}
export interface Group {
  overlaps: number;
  suggestion: { mode: Mode; reason: string } | null;
  concept: string;
  cases: Finding[];
  occurrences: number;
  requests: number;
  actionable: number;
}
export interface Replay {
  requests: number;
  occurrences: number;
  missing: number;
  available: number;
  irrelevant: number;
  burden: number;
  unchanged: number;
  unknown: number;
}
export interface Report {
  historyRecords: number;
  groups: Group[];
  records: number;
  seen: number;
  incomplete: number;
  internal: number;
  next: string | null;
  stamp: string;
  anchor: string;
  cursor: string;
  generated: string;
  comparisons: Record<Mode, Replay>;
  measured: {
    missingRequests: number;
    responsePairs: number;
    meanAnswerSeconds: number | null;
    requests: number;
    marked: number;
    prompts: number;
    answered: number;
    missingAnswers: number;
    questions: number;
    unknown: number;
    irrelevantPrompts: number;
    channels: Record<string, number>;
  };
  baseline: {
    requests: number;
    questions: number;
    missing: number;
    unknown: number;
    from: string;
    until: string;
  } | null;
  policyChanged: boolean;
}
export interface Workspace {
  revision: number;
  config: Config | null;
  draft: Rule | null;
  drafts: { revision: number; rule: Rule }[];
  reviews: Record<string, Review>;
  active: LiveRule | null;
  previous: LiveRule | null;
  lastOp: string;
  publication: number;
  lastBaseline: { at: string; requests: number; occurrences: number } | null;
}
export const empty: Workspace = {
  revision: 0,
  config: null,
  draft: null,
  drafts: [],
  active: null,
  previous: null,
  reviews: {},
  lastOp: "",
  publication: 0,
  lastBaseline: null,
};
export interface Option {
  id: string;
  name: string;
}
export interface Setup {
  linkedPolicyLookup?: boolean;
  recovery?: boolean;
  desk: string;
  project: string;
  name: string;
  types: Option[];
  fields: Option[];
  state: Workspace;
}
