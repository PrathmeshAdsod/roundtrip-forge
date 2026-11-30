import React, { useState } from "react";
import {
  configSchema,
  type Concept,
  type Config,
  type Setup,
} from "../src/model";
import type { Api } from "./client";
const blank = (): Concept => ({
  key: "topic-" + crypto.randomUUID().slice(0, 8),
  label: "",
  aliases: [],
  page: "",
  passage: "",
  field: "",
  types: [],
  required: [],
  question: "",
});
interface Props {
  setup: Setup;
  api: Api;
  save: (config: Config) => Promise<void>;
  busy: boolean;
}
export function Settings({ setup, api, save, busy }: Props) {
  const [concepts, set] = useState<Concept[]>(
    setup.state.config?.concepts ?? [blank()],
  );
  const [days, window] = useState(setup.state.config?.days ?? 30);
  const [historyScope, setHistoryScope] = useState<"all" | "completed">(
    setup.state.config
      ? (setup.state.config.historyScope ?? "all")
      : "completed",
  );
  const [selected, select] = useState(0);
  const c = concepts[selected];
  const [splitAlias, chooseAlias] = useState("");
  const sameScope = (a: Concept, b: Concept) =>
    a.page === b.page &&
    a.field === b.field &&
    a.formKey === b.formKey &&
    a.effectiveFrom === b.effectiveFrom &&
    a.passage === b.passage &&
    JSON.stringify([...a.types].sort()) ===
      JSON.stringify([...b.types].sort()) &&
    JSON.stringify([...a.required].sort()) ===
      JSON.stringify([...b.required].sort());
  const [title, search] = useState(""),
    [results, found] = useState<{ id: string; name: string }[]>([]),
    [body, passage] = useState(""),
    [msg, message] = useState(""),
    [loading, wait] = useState(false);
  const edit = (patch: Partial<Concept>) =>
    set((prev) =>
      prev.map((v, i) => (i === selected ? { ...v, ...patch } : v)),
    );
  function move(i: number) {
    select(i);
    passage("");
    found([]);
    search("");
    message("");
    chooseAlias("");
  }
  async function run(f: () => Promise<void>) {
    wait(true);
    message("");
    try {
      await f();
    } catch (e) {
      message(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <h1>Configure this service desk</h1>
      <p>
        Choose the question you want to investigate and the policy that
        determines when it belongs on a request.
      </p>
      <div className="setup-grid">
        <aside>
          <fieldset
            disabled={busy || loading}
            aria-label="Concept selection and history"
          >
            <h2>Information concepts</h2>
            {concepts.map((v, i) => (
              <button
                className={i === selected ? "topic selected" : "topic"}
                key={v.key}
                onClick={() => move(i)}
              >
                {v.label || "Untitled concept"}
              </button>
            ))}
            {concepts.length < 5 && (
              <button
                onClick={() => {
                  set([...concepts, blank()]);
                  move(concepts.length);
                }}
              >
                Add concept
              </button>
            )}
            <label>
              History window in days
              <input
                type="number"
                form="desk-setup"
                required
                min="1"
                max="90"
                value={days}
                onChange={(e) => window(Number(e.target.value))}
              />
            </label>
            <details>
              <summary>Split or merge a group</summary>
              <label>
                Move an alias to a new concept
                <select
                  value={splitAlias}
                  onChange={(e) => chooseAlias(e.target.value)}
                >
                  <option value="">Select an alias</option>
                  {[...new Set(c.aliases.filter(Boolean))].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              <button
                disabled={
                  !splitAlias ||
                  !c.aliases.some((a) => a !== splitAlias) ||
                  concepts.length >= 5
                }
                onClick={() => {
                  set([
                    ...concepts.map((v) =>
                      v === c
                        ? {
                            ...v,
                            aliases: v.aliases.filter((a) => a !== splitAlias),
                          }
                        : v,
                    ),
                    {
                      ...c,
                      key: blank().key,
                      label: splitAlias,
                      aliases: [splitAlias],
                    },
                  ]);
                  move(concepts.length);
                }}
              >
                Split into new concept
              </button>
              <p>
                Groups with the same source and policy scope can be merged.
                Review the wording and save setup to apply.
              </p>
              {concepts
                .filter((v) => v !== c && sameScope(c, v))
                .map((v) => (
                  <button
                    key={v.key}
                    onClick={() => {
                      const aliases = [
                        ...new Set(
                          [...c.aliases, v.label, ...v.aliases].filter(Boolean),
                        ),
                      ];
                      if (aliases.length > 16) {
                        message(
                          "Reduce the merged set to 16 aliases before saving.",
                        );
                        return;
                      }
                      const merged = concepts
                        .filter((x) => x !== v)
                        .map((x) => (x === c ? { ...c, aliases } : x));
                      set(merged);
                      move(merged.findIndex((x) => x.key === c.key));
                    }}
                  >
                    Merge {v.label || "untitled group"} here
                  </button>
                ))}
            </details>
          </fieldset>
        </aside>
        <form
          id="desk-setup"
          onSubmit={(e) => {
            e.preventDefault();
            const cleaned = concepts.map((topic) => ({
              ...topic,
              aliases: [
                ...new Set(
                  topic.aliases.map((alias) => alias.trim()).filter(Boolean),
                ),
              ],
            }));
            const parsed = configSchema.safeParse({
              days,
              historyScope,
              concepts: cleaned,
            });
            if (!parsed.success) {
              const issue = parsed.error.issues[0];
              const [, index, field] = issue.path;
              if (typeof index === "number") move(index);
              const hints: Record<string, string> = {
                label: "Enter a concept name between 2 and 120 characters.",
                types: "Select 1 to 16 request types to review.",
                aliases:
                  "Enter 1 to 16 distinct aliases, each between 2 and 120 characters.",
                page: "Find and select a published Confluence page.",
                passage:
                  "Copy an exact policy passage between 8 and 650 characters.",
                question:
                  "Enter a requester-facing question between 4 and 180 characters.",
              };
              message(hints[String(field)] ?? issue.message);
              return;
            }
            void save(parsed.data);
          }}
        >
          <fieldset disabled={busy || loading}>
            <legend>Question and sources</legend>
            <label>
              Requests for historical replay
              <select
                value={historyScope}
                onChange={(e) =>
                  setHistoryScope(
                    e.target.value === "completed" ? "completed" : "all",
                  )
                }
              >
                <option value="completed">Completed requests</option>
                <option value="all">Open and completed requests</option>
              </select>
              <small>
                After publication, new in-scope requests also enter review and
                measurement while open.
              </small>
            </label>
            <label>
              Concept name
              <input
                required
                placeholder="Delivery location"
                minLength={2}
                maxLength={120}
                value={c.label}
                onChange={(e) => edit({ label: e.target.value })}
              />
            </label>
            <label>
              Aliases and example phrases{" "}
              <small>One per line. Include the wording agents use.</small>
              <textarea
                required
                placeholder={"delivery address\nwhere should we deliver"}
                value={c.aliases.join("\n")}
                onChange={(e) => edit({ aliases: e.target.value.split("\n") })}
              />
            </label>
            <label>
              Requester-facing question
              <input
                required
                placeholder="Where should we deliver this purchase?"
                minLength={4}
                value={c.question}
                maxLength={180}
                onChange={(e) => edit({ question: e.target.value })}
              />
            </label>
            <label>
              Known Jira text field
              <select
                value={c.field}
                onChange={(e) => edit({ field: e.target.value })}
              >
                <option value="">Use public conversation only</option>
                {setup.fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Native Forms field key (optional)
              <input
                maxLength={100}
                value={c.formKey ?? ""}
                onChange={(e) => edit({ formKey: e.target.value })}
              />
              <small>
                Reuse a submitted answer in the agent workspace. Historical
                review requires a dated source.
              </small>
            </label>
            <h3>Request types</h3>
            <p>
              Select the types to review, then mark where the policy requires an
              answer.
            </p>
            {setup.types.map((t) => (
              <div className="type-row" key={t.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={c.types.includes(t.id)}
                    onChange={(e) =>
                      edit(
                        e.target.checked
                          ? { types: [...c.types, t.id] }
                          : {
                              types: c.types.filter((x) => x !== t.id),
                              required: c.required.filter((x) => x !== t.id),
                            },
                      )
                    }
                  />
                  {t.name}
                </label>
                {c.types.includes(t.id) && (
                  <label>
                    <input
                      type="checkbox"
                      checked={c.required.includes(t.id)}
                      onChange={(e) =>
                        edit({
                          required: e.target.checked
                            ? [...c.required, t.id]
                            : c.required.filter((x) => x !== t.id),
                        })
                      }
                    />
                    Required by policy
                  </label>
                )}
              </div>
            ))}
            <h3>Confluence policy</h3>
            <label>
              Later effective date, if stated (UTC)
              <input
                type="datetime-local"
                value={c.effectiveFrom?.slice(0, 16) ?? ""}
                onChange={(e) =>
                  edit({
                    effectiveFrom: e.target.value
                      ? new Date(e.target.value + "Z").toISOString()
                      : undefined,
                  })
                }
              />
              <small>
                Otherwise confirm that the passage was effective from
                publication when reviewing each case.
              </small>
            </label>
            <label>
              Published page title
              <input
                value={title}
                onChange={(e) => search(e.target.value)}
                placeholder="Search by exact title"
              />
            </label>
            <button
              type="button"
              disabled={title.trim().length < 2}
              onClick={() =>
                run(async () => {
                  const list = await api.pages(title.trim());
                  found(list);
                  if (!list.length)
                    message("No accessible page matches this title.");
                })
              }
            >
              Find page
            </button>
            {results.map((v) => (
              <button
                type="button"
                className="topic"
                key={v.id}
                onClick={() =>
                  run(async () => {
                    const p = await api.passage(v.id);
                    edit({ page: p.page, passage: "" });
                    passage(p.text);
                  })
                }
              >
                {v.name}
              </button>
            ))}
            {setup.linkedPolicyLookup && c.page && (
              <button
                type="button"
                onClick={() =>
                  run(async () => {
                    found([]);
                    const pages = await api.linkedPolicies(c.page);
                    found(pages);
                    message(
                      pages.length
                        ? "Select a linked policy to review its published passage."
                        : "No linked pages were returned for this policy.",
                    );
                  })
                }
              >
                Find policies linked from this page
              </button>
            )}
            {c.page && (
              <p>
                Selected page {c.page}{" "}
                <button
                  type="button"
                  onClick={() =>
                    run(async () => passage((await api.passage(c.page)).text))
                  }
                >
                  Read source
                </button>
              </p>
            )}
            {body && <blockquote>{body}</blockquote>}
            <label>
              Exact passage supporting these request types
              <textarea
                required
                value={c.passage}
                minLength={8}
                maxLength={650}
                onChange={(e) => edit({ passage: e.target.value })}
              />
            </label>
            {msg && <p role="status">{msg}</p>}
            <button className="primary" type="submit">
              Save setup
            </button>
            {concepts.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  set(concepts.filter((_, i) => i !== selected));
                  move(0);
                }}
              >
                Remove concept from draft
              </button>
            )}
          </fieldset>
        </form>
      </div>
      {setup.state.config && /^Roundtrip\b.*\bLab$/i.test(setup.name) && (
        <details>
          <summary>Optional fictional samples</summary>
          <p>
            Create real requests and public comments using your current account.
            Each example can be created once per lab. Extra required native
            fields may require manual entry in the portal.
          </p>
          <div className="actions">
            {[
              ["missing", "Supply order"],
              ["supplied", "Supplied answer"],
              ["other-type", "Other request type"],
            ].map(([kind, label]) => (
              <button
                key={kind}
                disabled={busy || loading}
                onClick={() =>
                  run(async () => {
                    const r = await api.seed(c.key, kind);
                    message(
                      (r.existing ? "Previously created " : "Created ") +
                        r.issue,
                    );
                  })
                }
              >
                {label}
              </button>
            ))}
          </div>
          {msg && <p role="status">{msg}</p>}
        </details>
      )}
    </section>
  );
}
