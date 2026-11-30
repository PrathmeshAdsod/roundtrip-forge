import React, { useEffect, useState } from "react";
import { type Api } from "./client";
import { Settings } from "./settings";
import {
  modes,
  type Finding,
  type Mode,
  type Moment,
  type Report,
  type Rule,
  type Setup,
} from "../src/model";
export const modeName: Record<Mode, string> = {
  targeted: "Ask where required",
  everyone: "Ask all selected types",
  reuse: "Show an existing answer",
  suppress: "Suppress managed question",
};
const verdictName = {
  missing: "Missing necessary information",
  available: "Already available",
  irrelevant: "Unnecessary",
  unknown: "Inconclusive",
};
type Tab = "Evidence" | "Improvement Studio" | "Outcomes" | "Setup";
const date = (v: string) => new Date(v).toLocaleString();
export function Manager({ api }: { api: Api }) {
  const [setup, load] = useState<Setup | null>(null),
    [tab, show] = useState<Tab>("Evidence"),
    [report, result] = useState<Report | null>(null);
  const [busy, wait] = useState(false),
    [err, error] = useState(""),
    [notice, notify] = useState(""),
    [selected, select] = useState(""),
    [caseId, pick] = useState("");
  const [draft, edit] = useState<Rule | null>(null),
    [note, setNote] = useState(""),
    [typeOk, verifyType] = useState(false),
    [sourceOk, verifySource] = useState(false);
  const [timeline, setTimeline] = useState<{
    token: string;
    items: Moment[];
  } | null>(null);
  async function run(f: () => Promise<void>) {
    if (busy) return;
    wait(true);
    error("");
    notify("");
    try {
      await f();
    } catch (e) {
      error(e instanceof Error ? e.message : String(e));
      result(null);
    } finally {
      wait(false);
    }
  }
  async function start() {
    const v = await api.setup();
    load(v);
    edit(v.state.draft);
    select(v.state.draft?.concept ?? "");
    show(v.state.config ? "Evidence" : "Setup");
    result(null);
  }
  useEffect(() => {
    void run(start);
  }, [api]);
  async function scan(cursor = "", anchor = new Date().toISOString()) {
    const r = await api.scan({ anchor, cursor });
    result(r);
    pick("");
    select(r.groups[0]?.concept ?? "");
  }
  async function change(data: Record<string, unknown>) {
    if (!setup) return;
    const s = await api.change({
      ...data,
      op: crypto.randomUUID(),
      revision: setup.state.revision,
    });
    load({ ...setup, state: s });
    edit(s.draft);
    result(null);
    pick("");
    return s;
  }
  const state = setup?.state,
    group =
      report?.groups.find((g) => g.concept === selected) ?? report?.groups[0];
  const row = group?.cases.find((f) => f.token === caseId);
  const moments =
    timeline && timeline.token === row?.token ? timeline.items : [];
  const c = state?.config?.concepts.find((v) => v.key === draft?.concept);
  function openCase(f: Finding) {
    pick(f.token);
    setNote("");
    verifyType(false);
    verifySource(false);
    setTimeline(null);
  }
  const evidenceArgs = report
    ? { stamp: report.stamp, anchor: report.anchor, cursor: report.cursor }
    : {};
  async function review(decision: string) {
    if (!row) return;
    await change({
      kind: "review",
      ...evidenceArgs,
      token: row.token,
      review: {
        concept: row.concept,
        decision,
        note,
        typeConfirmed: typeOk,
        sourcesChecked: sourceOk,
      },
    });
    await scan(report!.cursor, report!.anchor);
    notify("Review saved and evidence recomputed.");
  }
  return (
    <div className="workspace">
      <header>
        <div className="brand">
          <img src="./mark.svg" alt="" />
          <strong>Roundtrip</strong>
        </div>
        <span>{setup?.name ?? "Service improvement"}</span>
      </header>
      {setup && (
        <nav aria-label="Workspace">
          {(
            ["Evidence", "Improvement Studio", "Outcomes", "Setup"] as Tab[]
          ).map((t) => (
            <button
              aria-current={t === tab ? "page" : undefined}
              disabled={busy || (!state?.config && t !== "Setup")}
              onClick={() => show(t)}
              key={t}
            >
              {t}
            </button>
          ))}
        </nav>
      )}
      {err && (
        <div className="alert" role="alert">
          {err}{" "}
          <button disabled={busy} onClick={() => run(start)}>
            Reload workspace
          </button>
        </div>
      )}
      {busy && (
        <div className="status" role="status">
          Working…
        </div>
      )}
      {notice && (
        <div className="status" role="status">
          {notice}
        </div>
      )}
      {report?.policyChanged && (
        <div className="alert">
          The active intervention references an older policy revision. Review
          the changed page before publishing another version.
        </div>
      )}
      {setup?.recovery && (
        <section>
          <h1>Policy access changed</h1>
          <p>
            Restore access to the selected Confluence page and reload. If the
            source has been removed, you can withdraw the intervention and
            replace this desk’s setup. This clears its saved rules and reviews.
          </p>
          <button disabled={busy} onClick={() => run(start)}>
            Recheck access
          </button>{" "}
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await change({ kind: "recover" });
                await start();
              })
            }
          >
            Withdraw rule and clear setup
          </button>
        </section>
      )}
      {setup && !setup.recovery && tab === "Setup" && (
        <Settings
          key={state!.revision}
          api={api}
          setup={setup}
          busy={busy}
          save={(cfg) =>
            run(async () => {
              await change({ kind: "config", config: cfg });
              show("Evidence");
              notify(
                "Setup saved. Scan the selected history to find questions.",
              );
            })
          }
        />
      )}
      {setup && tab === "Evidence" && (
        <section>
          <div className="heading">
            <div>
              <h1>Repeated questions</h1>
              <p>
                Inspect what the agent could verify when each question was
                asked.
              </p>
            </div>
            <button
              className="primary"
              disabled={busy}
              onClick={() => run(() => scan())}
            >
              {report ? "Refresh evidence" : "Scan requests"}
            </button>
          </div>
          {!report && (
            <div className="empty">
              <h2>Which questions keep coming back?</h2>
              <p>
                Scan the last {state?.config?.days} days in {setup.name}. Open a
                case to review the request and policy side by side.
              </p>
            </div>
          )}
          {report && (
            <>
              <div className="coverage">
                <strong>
                  {countLabel(report.records, "in-scope request")}
                </strong>{" "}
                of {report.seen} inspected on this page · {report.incomplete}{" "}
                partial histories · {report.historyRecords} eligible for
                historical replay · {report.internal} internal notes excluded
              </div>
              <div className="evidence-grid">
                <aside>
                  <h2>Friction groups</h2>
                  {report.groups.map((g) => (
                    <button
                      key={g.concept}
                      className={"topic " + (group === g ? "selected" : "")}
                      onClick={() => {
                        select(g.concept);
                        pick("");
                      }}
                    >
                      <strong>
                        {
                          state!.config!.concepts.find(
                            (c) => c.key === g.concept,
                          )?.label
                        }
                      </strong>
                      <small>
                        {countLabel(g.requests, "request")} ·{" "}
                        {countLabel(g.occurrences, "question")} · {g.actionable}{" "}
                        actionable
                      </small>
                    </button>
                  ))}
                  <p className="hint">
                    Ranked by affected requests, then actionable cases and
                    occurrences.
                  </p>
                </aside>
                <div>
                  <h2>
                    {
                      state!.config!.concepts.find(
                        (c) => c.key === group?.concept,
                      )?.label
                    }
                  </h2>
                  {group?.suggestion && (
                    <div className="suggestion">
                      <h3>{modeName[group.suggestion.mode]}</h3>
                      <p>{group.suggestion.reason}</p>
                      <button
                        onClick={() => {
                          const topic = state!.config!.concepts.find(
                            (v) => v.key === group.concept,
                          )!;
                          edit({
                            concept: topic.key,
                            question: topic.question,
                            mode: group.suggestion!.mode,
                            exclude: [],
                          });
                          show("Improvement Studio");
                        }}
                      >
                        Explore this intervention
                      </button>
                    </div>
                  )}
                  {!group?.cases.length && (
                    <p>
                      No matching public questions on this page. Review aliases
                      in Setup or inspect another page.
                    </p>
                  )}
                  {!!group?.overlaps && (
                    <p className="alert">
                      {group.overlaps} occurrences also match another concept.
                      Review the matches before publication.
                    </p>
                  )}
                  {group?.cases.map((f) => (
                    <button
                      className="case"
                      key={f.token}
                      onClick={() => openCase(f)}
                    >
                      <span>
                        {f.issue}{" "}
                        <b className={"tag " + f.verdict}>
                          {verdictName[f.verdict]}
                        </b>
                      </span>
                      <strong>{f.text}</strong>
                      <small>{date(f.at)}</small>
                    </button>
                  ))}
                  {row && (
                    <article className="detail">
                      <h2>Case evidence</h2>
                      <p>{row.why}</p>
                      <dl>
                        <dt>Question · {row.actor}</dt>
                        <dd>
                          {date(row.at)} · Comment {row.comment}
                          <blockquote>{row.text}</blockquote>
                        </dd>
                        <dt>
                          {row.passageVerified
                            ? "Policy at question time"
                            : "Configured passage · historical applicability unverified"}
                        </dt>
                        <dd>
                          {row.policy
                            ? "Revision " + row.policy
                            : "Historical version unverified"}
                          <blockquote>
                            {
                              state!.config!.concepts.find(
                                (v) => v.key === row.concept,
                              )?.passage
                            }
                          </blockquote>
                        </dd>
                        {row.source && (
                          <>
                            <dt>Supporting evidence</dt>
                            <dd>
                              {row.source} · {date(row.sourceAt)}
                            </dd>
                          </>
                        )}
                      </dl>
                      <div className="actions">
                        <button
                          disabled={busy}
                          onClick={() =>
                            run(async () =>
                              setTimeline({
                                token: row.token,
                                items: await api.timeline(row),
                              }),
                            )
                          }
                        >
                          Read timeline
                        </button>
                        <button
                          onClick={() =>
                            run(async () => {
                              await api.open(
                                "/browse/" +
                                  row.issue +
                                  "?focusedCommentId=" +
                                  row.comment,
                              );
                            })
                          }
                        >
                          Open request
                        </button>
                        <button
                          onClick={() =>
                            run(async () => {
                              await api.open(
                                "/wiki/pages/viewpage.action?pageId=" +
                                  state!.config!.concepts.find(
                                    (v) => v.key === row.concept,
                                  )!.page,
                              );
                            })
                          }
                        >
                          Open current policy
                        </button>
                      </div>
                      {!!moments.length && (
                        <ol className="timeline">
                          {moments.map((m, i) => (
                            <li key={i}>
                              <small>{date(m.at)}</small>
                              <strong>{m.label}</strong>
                              <p>{m.text}</p>
                            </li>
                          ))}
                        </ol>
                      )}
                      <details>
                        <summary>Review interpretation</summary>
                        <label>
                          Source and reason
                          <textarea
                            value={note}
                            maxLength={260}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Identify the original source that supports your review."
                          />
                        </label>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={typeOk}
                            onChange={(e) => verifyType(e.target.checked)}
                          />
                          I verified the request type, agent role and policy in
                          force at the time.
                        </label>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={sourceOk}
                            onChange={(e) => verifySource(e.target.checked)}
                          />
                          I checked original intake and relevant prior sources
                          for an answer.
                        </label>
                        <div className="actions">
                          {[
                            ["agent", "Confirm agent question"],
                            ["clarification", "Necessary clarification"],
                            ["exclude", "Exclude match"],
                          ].map(([v, l]) => (
                            <button
                              key={v}
                              disabled={
                                busy ||
                                note.trim().length < 8 ||
                                (v === "agent" && !typeOk)
                              }
                              onClick={() => run(() => review(v))}
                            >
                              {l}
                            </button>
                          ))}
                        </div>
                      </details>
                    </article>
                  )}
                  {!!group?.cases.length && (
                    <button
                      className="primary"
                      onClick={() => show("Improvement Studio")}
                    >
                      Compare interventions
                    </button>
                  )}
                </div>
              </div>
              <footer>
                <span>Checked {date(report.generated)}</span>
                <button
                  disabled={busy || !report.next}
                  onClick={() => run(() => scan(report.next!, report.anchor))}
                >
                  Next request page
                </button>
              </footer>
            </>
          )}
        </section>
      )}
      {tab === "Improvement Studio" && draft && state && (
        <section>
          <h1>Improvement Studio</h1>
          <p>
            Compare the same request history under different rules, then approve
            the exact wording employees will see.
          </p>
          <div className="studio">
            <div>
              <h2>Draft rule</h2>
              {!!state.drafts?.length && (
                <details>
                  <summary>Earlier drafts</summary>
                  {state.drafts.map((v) => (
                    <button
                      key={v.revision}
                      disabled={busy}
                      onClick={() => edit(v.rule)}
                    >
                      Use draft {v.revision} · {v.rule.question}
                    </button>
                  ))}
                </details>
              )}
              <label>
                Concept
                <select
                  value={draft.concept}
                  onChange={(e) => {
                    const c = state.config!.concepts.find(
                      (i) => i.key === e.target.value,
                    )!;
                    edit({
                      ...draft,
                      concept: c.key,
                      question: c.question,
                      exclude: [],
                    });
                  }}
                >
                  {state.config!.concepts.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Intervention
                <select
                  value={draft.mode}
                  onChange={(e) =>
                    edit({ ...draft, mode: e.target.value as Mode })
                  }
                >
                  {modes.map((m) => (
                    <option key={m} value={m}>
                      {modeName[m]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Portal question
                <input
                  value={draft.question}
                  maxLength={180}
                  onChange={(e) => edit({ ...draft, question: e.target.value })}
                />
              </label>
              <details>
                <summary>Exclude request types</summary>
                {c?.types.map((t) => (
                  <label className="check" key={t}>
                    <input
                      type="checkbox"
                      checked={draft.exclude.includes(t)}
                      onChange={(e) =>
                        edit({
                          ...draft,
                          exclude: e.target.checked
                            ? [...draft.exclude, t]
                            : draft.exclude.filter((v) => v !== t),
                        })
                      }
                    />
                    {setup?.types.find((v) => v.id === t)?.name}
                  </label>
                ))}
              </details>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await change({ kind: "draft", rule: draft });
                    await scan(report?.cursor ?? "", report?.anchor);
                    notify("Draft saved. Replay uses this version.");
                  })
                }
              >
                Save draft and replay
              </button>
            </div>
            <div>
              <h2>Historical replay</h2>
              {report &&
              JSON.stringify(draft) === JSON.stringify(state.draft) ? (
                <>
                  <p>
                    {countLabel(
                      report.comparisons[draft.mode].requests,
                      "request",
                    )}{" "}
                    ·{" "}
                    {countLabel(
                      report.comparisons[draft.mode].occurrences,
                      "candidate question occurrence",
                    )}{" "}
                    on this page.
                  </p>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Intervention</th>
                          <th>Missing addressed</th>
                          <th>Available reused</th>
                          <th>Irrelevant unprompted</th>
                          <th>Extra prompts¹</th>
                          <th>Unchanged</th>
                          <th>Unknown</th>
                        </tr>
                      </thead>
                      <tbody>
                        {modes.map((m) => {
                          const r = report.comparisons[m];
                          return (
                            <tr
                              className={m === draft.mode ? "chosen" : ""}
                              key={m}
                            >
                              <th>{modeName[m]}</th>
                              {[
                                r.missing,
                                r.available,
                                r.irrelevant,
                                r.burden,
                                r.unchanged,
                                r.unknown,
                              ].map((v, i) => (
                                <td key={i}>{v}</td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <small>
                    ¹ Requests that would receive a prompt without an evidenced
                    missing-information case. Other outcome columns count
                    question occurrences. Replay estimates coverage.
                  </small>
                  <h3>Approved behavior preview</h3>
                  {c?.types.map((t) => (
                    <p key={t}>
                      <strong>
                        {setup?.types.find((i) => i.id === t)?.name}
                      </strong>{" "}
                      · {preview(draft, c, t)}
                    </p>
                  ))}
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const s = await change({
                          kind: "publish",
                          ...evidenceArgs,
                        });
                        notify("Published version " + s?.publication);
                        show("Outcomes");
                      })
                    }
                  >
                    Publish reviewed rule
                  </button>
                </>
              ) : (
                <p>Save the draft and replay to preview its effects.</p>
              )}
            </div>
          </div>
        </section>
      )}
      {tab === "Outcomes" && state && (
        <section>
          <div className="heading">
            <div>
              <h1>Observed outcomes</h1>
              <p>
                {state.active
                  ? "Version " +
                    state.active.version +
                    " active since " +
                    date(state.active.since)
                  : "No active intervention."}
              </p>
            </div>
            <button
              disabled={busy || !state.active}
              onClick={() => run(() => scan())}
            >
              Measure recent requests
            </button>
          </div>
          {state.active && (
            <>
              <h2>{modeName[state.active.mode]}</h2>
              <blockquote>{state.active.question}</blockquote>
            </>
          )}
          {report && state.active && (
            <>
              {report.baseline && (
                <>
                  <h2>Historical baseline</h2>
                  <p>
                    {countLabel(report.baseline.requests, "request")} ·{" "}
                    {countLabel(
                      report.baseline.questions,
                      "reviewed occurrence",
                    )}{" "}
                    ·{" "}
                    {countLabel(
                      report.baseline.missing,
                      "missing-information case",
                    )}{" "}
                    · {report.baseline.unknown} inconclusive.{" "}
                    {date(report.baseline.from)} to{" "}
                    {date(report.baseline.until)} on this page.
                  </p>
                </>
              )}
              <h2>Requests since publication</h2>
              <p>
                {report.measured.requests} in scope on this page.{" "}
                {countLabel(
                  report.measured.marked,
                  "matching submission marker",
                )}
                .{" "}
                {countLabel(
                  report.measured.irrelevantPrompts,
                  "recorded prompt",
                )}{" "}
                outside the approved policy requirement.
              </p>
              <dl className="metrics">
                {Object.entries({
                  "Prompts recorded": report.measured.prompts,
                  "With an answer": report.measured.answered,
                  "Without an answer": report.measured.missingAnswers,
                  "Reviewed agent questions": report.measured.questions,
                  "Requests with evidenced missing information":
                    report.measured.missingRequests +
                    " / " +
                    report.measured.requests,
                  "Inconclusive occurrences": report.measured.unknown,
                }).map(([k, v]) => (
                  <React.Fragment key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </React.Fragment>
                ))}
              </dl>
              <p>
                Channels ·{" "}
                {Object.entries(report.measured.channels)
                  .map(([k, v]) => k + " " + v)
                  .join(", ") || "No subsequent requests"}
              </p>
              {report.measured.meanAnswerSeconds !== null && (
                <p>
                  Mean time from the first reviewed missing-information question
                  to the next explicit public answer:{" "}
                  {Math.round(report.measured.meanAnswerSeconds)} seconds across{" "}
                  {report.measured.responsePairs} requests.
                </p>
              )}
              <small>
                Measured {date(report.generated)}. Issue properties are
                editable. Small samples describe observed activity only.
              </small>
              {report.next && (
                <button
                  disabled={busy}
                  onClick={() => run(() => scan(report.next!, report.anchor))}
                >
                  Measure next page
                </button>
              )}
            </>
          )}
          {state.active && (
            <div className="actions">
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await change({ kind: "rollback" });
                    notify(
                      "Rollback saved. The portal will use the restored configuration.",
                    );
                  })
                }
              >
                {state.previous
                  ? "Restore prior intervention"
                  : "Roll back to no intervention"}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
import { action, type Concept } from "../src/model";
function countLabel(n: number, singular: string) {
  return n + " " + singular + (n === 1 ? "" : "s");
}
function preview(rule: Rule, c: Concept, t: string) {
  const a = action({ ...rule, types: c.types, required: c.required }, t);
  return a === "ask"
    ? rule.question
    : a === "show"
      ? "Agent sees a verified existing answer"
      : "No Roundtrip prompt";
}
