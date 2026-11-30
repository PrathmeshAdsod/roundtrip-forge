import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { events, view } from "@forge/bridge";
import { client, invoke, type AgentInfo, type Prompt } from "./client";
import { Manager } from "./manager";
import "./styles.css";
function Portal() {
  const [prompt, set] = useState<Prompt | null>(null),
    [answer, input] = useState(""),
    [error, fail] = useState(""),
    [saving, working] = useState(false);
  const queue = useRef(Promise.resolve());
  const sequence = useRef(0);
  function persist(p: Prompt | null, v: string) {
    const n = ++sequence.current;
    working(true);
    fail("");
    queue.current = queue.current
      .then(async () => {
        if (n !== sequence.current) return;
        const fields = p
          ? [
              {
                key: "roundtrip",
                value: {
                  version: p.version,
                  type: p.type,
                  shown: p.shown,
                  answer: p.shown ? v.trim() : "",
                },
              },
            ]
          : [];
        await view.submit({ fields, isValid: true });
      })
      .catch(() => {
        if (n === sequence.current)
          fail(
            "The portal could not save this answer. Retry before sending your request.",
          );
      })
      .finally(() => {
        if (n === sequence.current) working(false);
      });
  }
  async function load() {
    try {
      const p = await invoke("portal");
      set(p);
      persist(p, "");
    } catch {
      fail(
        "Roundtrip could not load request guidance. Retry to check this request type.",
      );
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <div className="panel">
      {prompt?.shown && (
        <label>
          {prompt.question}
          <input
            maxLength={400}
            value={answer}
            onChange={(e) => {
              input(e.target.value);
              persist(prompt, e.target.value);
            }}
          />
          <small>
            Roundtrip ·{" "}
            {error
              ? "Save needs attention"
              : saving
                ? "Saving…"
                : "Ready to submit"}
          </small>
        </label>
      )}
      {error && (
        <div role="alert">
          {error}{" "}
          <button onClick={() => (prompt ? persist(prompt, answer) : load())}>
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
function Agent() {
  const [data, set] = useState<AgentInfo | null>(null),
    [revision, refresh] = useState(0),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    fail("");
    set(null);
    invoke("agent")
      .then((value) => {
        if (active) set(value);
      })
      .catch((e) => {
        if (active) fail(String(e));
      });
    return () => {
      active = false;
    };
  }, [revision]);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let unsubscribe: (() => void) | undefined;
    view
      .getContext()
      .then(async (ctx) => {
        if (!active) return;
        const sub = await events.on("JIRA_ISSUE_CHANGED", (event) => {
          if (
            !active ||
            String(event?.issueId) !== String(ctx.extension.issue?.id)
          )
            return;
          clearTimeout(timer);
          timer = setTimeout(() => refresh((n) => n + 1), 500);
        });
        if (active) unsubscribe = () => sub.unsubscribe();
        else sub.unsubscribe();
      })
      .catch(() => {});
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe?.();
    };
  }, []);
  return (
    <div className="panel">
      {error ? (
        <div role="alert">
          {error} <button onClick={() => refresh((n) => n + 1)}>Retry</button>
        </div>
      ) : !data ? (
        <p role="status">Loading request context…</p>
      ) : (
        <>
          {data.answer && (
            <>
              <small>Portal submission property · Version {data.version}</small>
              <blockquote>{data.answer}</blockquote>
            </>
          )}
          {data.field && (
            <>
              <h3>{data.field.name}</h3>
              <blockquote>{data.field.value}</blockquote>
              <small>Verified source · {data.field.id}</small>
            </>
          )}
          {data.policyUnavailable && (
            <p>
              Reuse is paused. Ask the service manager to review the approved
              policy or its access.
            </p>
          )}
          {!data.answer && !data.field && !data.policyUnavailable && (
            <p>
              {data.version
                ? "No answer was recorded with the version " +
                  data.version +
                  " submission."
                : "No Roundtrip context is available for this request."}
            </p>
          )}
          <button onClick={() => refresh((n) => n + 1)}>Refresh context</button>
        </>
      )}
    </div>
  );
}
function App() {
  const [surface, which] = useState("loading");
  useEffect(() => {
    view
      .getContext()
      .then((c) => which(c.moduleKey))
      .catch(() => which("failed"));
  }, []);
  if (surface === "roundtrip-manager") return <Manager api={client} />;
  if (surface === "roundtrip-intake") return <Portal />;
  if (surface === "roundtrip-agent") return <Agent />;
  return (
    <p role="status">
      {surface === "loading"
        ? "Loading Roundtrip…"
        : "Open Roundtrip inside its Jira or service portal view."}
    </p>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
