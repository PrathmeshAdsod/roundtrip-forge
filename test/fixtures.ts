import {
  empty,
  type Comment,
  type Concept,
  type LiveRule,
  type RecordData,
  type Revision,
  type Review,
  type Workspace,
} from "../src/model";
export const c: Concept = {
  key: "delivery",
  label: "Delivery location",
  aliases: ["delivery address", "where should we deliver", "ship to"],
  field: "",
  page: "42",
  passage: "Physical purchases require a delivery location.",
  types: ["11", "12"],
  required: ["11"],
  question: "Where should we deliver your order?",
};
export const source: Revision = {
  page: "42",
  version: 1,
  at: "2026-10-01T08:00:00Z",
  title: "Fulfilment policy",
  text: c.passage,
};
export const at = "2026-11-01T10:00:00Z",
  early = "2026-11-01T09:00:00Z",
  late = "2026-11-01T11:00:00Z";
export const comment = (
  id: string,
  body: string,
  when = at,
  actor = "agent",
  isPublic = true,
): Comment => ({ id, body, actor, at: when, updated: when, public: isPublic });
export const question = comment("2", "Please provide the delivery address.");
export const record = (patch: Partial<RecordData> = {}): RecordData => ({
  id: "70",
  key: "LAB-1",
  type: "11",
  created: "2026-11-01T08:00:00Z",
  updated: late,
  reporter: "requester",
  comments: [question],
  changes: [],
  complete: true,
  typeChanged: false,
  capture: null,
  channel: "portal",
  ...patch,
});
export const state = (): Workspace => ({
  ...structuredClone(empty),
  config: { days: 30, concepts: [c] },
  draft: {
    mode: "targeted",
    concept: c.key,
    exclude: [],
    question: c.question,
  },
});
export const approval: Review = {
  concept: c.key,
  decision: "agent",
  typeConfirmed: true,
  sourcesChecked: true,
  note: "Witnessed original intake and agent action in this fictional exercise.",
  reviewedAt: late,
};
export const live: LiveRule = {
  ...state().draft!,
  version: 1,
  since: "2026-11-01T07:00:00Z",
  types: c.types,
  required: c.required,
  field: "",
  label: c.label,
  page: c.page,
  policyVersion: 1,
  definition: c,
};
