import { describe, it, expect } from "vitest";
import {
  action,
  configSchema,
  type Concept,
  type RecordData,
} from "../src/model";
import {
  candidate,
  agentValue,
  evaluate,
  fieldAt,
  findings,
  replay,
  validCapture,
} from "../src/evidence";
import {
  approval,
  at,
  c,
  comment,
  early,
  late,
  live,
  question,
  record,
  source,
  state,
} from "./fixtures";
function classify(r: RecordData, topic = c, review = approval) {
  const base = findings(r, topic, [source], {});
  return findings(
    r,
    topic,
    [source],
    Object.fromEntries(base.map((f) => [f.token, review])),
  );
}
it("counts completed historical requests and admits new open requests for follow-up", () => {
  const ws = state();
  ws.config!.historyScope = "completed";
  const rows = [
    record({ completed: true }),
    record({ id: "71", completed: false }),
  ];
  expect(
    evaluate(rows, ws, { "42": [source] }, late, "", null, 2).comparisons
      .targeted.requests,
  ).toBe(1);
  const running = { ...ws, active: live };
  const after = evaluate(rows, running, { "42": [source] }, late, "", null, 2);
  expect(after.historyRecords).toBe(2);
  expect(after.measured.requests).toBe(2);
});
it("refuses conflicting lines inside a single answer and unbounded field values", () => {
  const row = record({
    comments: [
      comment(
        "1",
        "Delivery location: Dock A\nDelivery location: Dock B",
        early,
        "requester",
      ),
      question,
    ],
  });
  expect(classify(row)[0].verdict).toBe("unknown");
  expect(agentValue(row, c, "")).toBeNull();
  expect(agentValue(record(), c, "x".repeat(401))).toBeNull();
});
it("does not declare a portal answer historically absent from a mutable property", () => {
  const row = record({
    capture: { type: "11", version: 1, shown: true, answer: "Dock A" },
  });
  expect(classify(row)[0].verdict).toBe("unknown");
});
it.each(["REEL/41", "reel-41"])(
  "keeps a conflicting identifier %s inconclusive",
  (other) => {
    const row = record({
      comments: [
        comment("first", "Delivery location: REEL-41", early, "requester"),
        comment("second", "Delivery location: " + other, early, "requester"),
        question,
      ],
    });
    expect(classify(row)[0].verdict).toBe("unknown");
    expect(agentValue(row, c, "")).toBeNull();
  },
);
describe("temporal review", () => {
  it("discovers without manual labels and keeps unidentified roles unknown", () =>
    expect(findings(record(), c, [source], {})[0].verdict).toBe("unknown"));
  it("requires original-source review before asserting absence", () =>
    expect(
      classify(record(), c, { ...approval, sourcesChecked: false })[0].verdict,
    ).toBe("unknown"));
  it("distinguishes late answers from available answers", () => {
    for (const [t, v] of [
      [early, "available"],
      [late, "missing"],
    ]) {
      const r = record({
        comments: [
          comment("1", "Delivery location: Depot 8", t, "requester"),
          question,
        ],
      });
      expect(classify(r)[0].verdict).toBe(v);
    }
  });
  it("uses historic policy and approved request types", () =>
    expect(classify(record({ type: "12" }))[0].verdict).toBe("irrelevant"));
  it("does not apply a later policy backwards", () =>
    expect(findings(record(), c, [{ ...source, at: late }], {})[0].policy).toBe(
      null,
    ));
  it("checks a matching older revision", () =>
    expect(
      findings(
        record(),
        c,
        [{ ...source, at: late, version: 2, text: "Revised" }, source],
        {},
      )[0].policy,
    ).toBe(1));
  it("marks missing passages unknown", () =>
    expect(
      findings(record(), c, [{ ...source, text: "Different text" }], {})[0]
        .verdict,
    ).toBe("unknown"));
  it("excludes private notes from discovery", () =>
    expect(
      classify(record({ comments: [{ ...question, public: false }] })),
    ).toEqual([]));
  it("rejects ambiguous and conflicting answers", () => {
    for (const values of [
      ["Maybe Dock 7"],
      ["Dock 7 or 8"],
      ["Dock 7", "Dock 8"],
    ]) {
      const notes = values.map((v, i) =>
        comment(String(i), "Delivery location: " + v, early, "requester"),
      );
      expect(
        classify(record({ comments: [...notes, question] }))[0].verdict,
      ).toBe("unknown");
    }
  });
  it("excludes a reviewed false positive", () =>
    expect(classify(record(), c, { ...approval, decision: "exclude" })).toEqual(
      [],
    ));
  it("preserves necessary clarification as uncertainty", () =>
    expect(
      classify(record(), c, { ...approval, decision: "clarification" })[0].why,
    ).toContain("ambiguous"));
  it.each([
    record({ complete: false }),
    record({ typeChanged: true }),
    record({ comments: [{ ...question, updated: late }] }),
    record({
      comments: [
        comment("1", "Delivery location: Dock", at, "requester"),
        question,
      ],
    }),
    record({
      comments: [
        {
          ...comment("1", "Delivery location: Dock", early, "requester"),
          updated: late,
        },
        question,
      ],
    }),
  ])("fails closed for incomplete or changed history", (r) =>
    expect(classify(r)[0].verdict).toBe("unknown"),
  );
  it("invalidates reviews on source change", () => {
    const token = findings(record(), c, [source], {})[0].token;
    expect(
      findings(record({ updated: at }), c, [source], { [token]: approval })[0]
        .reviewed,
    ).toBe(false);
  });
  it("does not backdate present-day field values", () =>
    expect(
      classify(record({ currentValue: "Depot" }), {
        ...c,
        field: "customfield_12",
      })[0].verdict,
    ).toBe("unknown"));
  it("reads a prior field value from an authentic subsequent change", () => {
    const field = "customfield_12";
    const history = [
      { id: "8", at: late, field, before: "Depot", after: null },
    ];
    expect(fieldAt(history, field, at)?.value).toBe("Depot");
    expect(
      classify(record({ changes: history }), { ...c, field })[0].verdict,
    ).toBe("available");
    expect(
      fieldAt(
        [
          ...history,
          { id: "1", at: early, field, before: null, after: "Other" },
        ],
        field,
        at,
      ),
    ).toBeUndefined();
  });
});
describe("replay, live rules and observation", () => {
  it("changes the portal by request type and respects exclusions", () => {
    expect(action(live, "11")).toBe("ask");
    expect(action(live, "12")).toBe("none");
    expect(action({ ...live, mode: "everyone" }, "12")).toBe("ask");
    expect(action({ ...live, mode: "reuse" }, "11")).toBe("show");
    expect(action({ ...live, exclude: ["11"] }, "11")).toBe("none");
    expect(action({ ...live, mode: "suppress" }, "11")).toBe("none");
  });
  it("counts distinct requests separately from occurrences and includes requests without a question", () => {
    const a = record({
        comments: [question, { ...question, id: "3", at: late, updated: late }],
      }),
      b = record({ id: "71", type: "12", comments: [] });
    const cases = classify(a);
    expect(
      replay([a, b], cases, c, { ...state().draft!, mode: "everyone" }),
    ).toMatchObject({ requests: 2, occurrences: 2, missing: 2, burden: 1 });
    expect(replay([a, b], cases, c, state().draft!).burden).toBe(0);
  });
  it("measures only actual matching-version markers, and separates other channels", () => {
    const p = record({
        capture: { type: "11", version: 1, shown: true, answer: "Dock 2" },
      }),
      mail = record({ id: "71", channel: "email" });
    const ws = { ...state(), active: live };
    const r = evaluate([p, mail], ws, { "42": [source] }, late, "", null, 2);
    expect(r.measured).toMatchObject({
      requests: 2,
      marked: 1,
      answered: 1,
      prompts: 1,
      channels: { portal: 1, email: 1 },
    });
    expect(
      validCapture({ ...p, capture: { ...p.capture!, version: 3 } }, live),
    ).toBe(false);
  });
  it("flags published-policy drift", () =>
    expect(
      evaluate(
        [],
        { ...state(), active: live },
        { "42": [{ ...source, version: 2 }] },
        late,
        "",
        null,
        0,
      ).policyChanged,
    ).toBe(true));
  it("supports a second department and distinct aliases", () => {
    const topic: Concept = {
      ...c,
      key: "asset",
      label: "Equipment identifier",
      aliases: ["asset tag"],
      question: "What is the asset tag?",
      passage: source.text,
    };
    const f = classify(
      record({ comments: [comment("3", "Please provide the asset tag.")] }),
      topic,
    );
    expect(f[0].verdict).toBe("missing");
    expect(f[0].concept).toBe("asset");
  });
  it("rejects invalid type rules", () =>
    expect(
      configSchema.safeParse({
        days: 3,
        concepts: [{ ...c, required: ["999"] }],
      }).success,
    ).toBe(false));
});
export const heldOut: [string, boolean][] = [
  ["Could you share the delivery address for these cartons?", true],
  ["Which delivery location should appear on the order?", true],
  ["Where should we deliver the replacement unit?", true],
  ["Please confirm the delivery location.", true],
  ["Which site should receive this crate?", true],
  ["Send me the drop-off point.", true],
  ["Any idea which receiving bay to use?", true],
  ["Please share the delivery address.", true],
  ["Delivery location: East wing", false],
  ["The delivery address was already on the order.", false],
  ["Did the delivery address field disappear from my screen?", false],
  ["Do we need more licenses?", false],
];
it("records held-out paraphrase behavior including misses", () => {
  const predicted = heldOut.map(([s]) => candidate(s, c));
  expect(predicted).toEqual([
    true,
    true,
    true,
    true,
    false,
    false,
    false,
    true,
    false,
    false,
    true,
    false,
  ]);
});
it("lets a manager recover the missed vocabulary and dismiss the unrelated UI question", () => {
  const configured = {
    ...c,
    aliases: [
      ...c.aliases,
      "which site should receive",
      "drop-off point",
      "receiving bay",
    ],
  };
  const misses = heldOut.filter(
    ([s, expected]) => expected && !candidate(s, c),
  );
  expect(misses).toHaveLength(3);
  expect(misses.every(([s]) => candidate(s, configured))).toBe(true);
  const report = classify(
    record({
      comments: [
        comment(
          "12",
          "Did the delivery address field disappear from my screen?",
        ),
      ],
    }),
    configured,
    { ...approval, decision: "exclude" },
  );
  expect(report).toEqual([]);
});
describe("current-only sources and observations", () => {
  it("keeps a later-dated policy outside the historical decision", () => {
    expect(
      classify(record(), {
        ...c,
        effectiveFrom: new Date(late).toISOString(),
      })[0].verdict,
    ).toBe("unknown");
  });
  it("excludes non-portal properties from observed prompts", () => {
    expect(
      validCapture(
        record({
          channel: "email",
          capture: { type: "11", version: 1, shown: true, answer: "Dock" },
        }),
        live,
      ),
    ).toBe(false);
  });
  it("uses a current submitted form answer only on the agent surface", () => {
    const topic = { ...c, formKey: "dock" };
    const r = record({
      formAnswers: [
        { id: "form-1", key: "dock", value: "East", updated: late },
      ],
    });
    expect(agentValue(r, topic, "")?.value).toBe("East");
    expect(classify(r, topic)[0].verdict).toBe("unknown");
    expect(agentValue(r, topic, "West")).toBe(null);
  });
  it("detects overlap across two configured concepts", () => {
    const ws = state();
    ws.config!.concepts.push({ ...c, key: "second" });
    expect(
      evaluate(
        [record()],
        ws,
        { [c.page]: [source] },
        late,
        "",
        null,
        1,
      ).groups.map((g) => g.overlaps),
    ).toEqual([1, 1]);
  });
});
