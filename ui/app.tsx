import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { view } from "@forge/bridge";
import { client, invoke, type Prompt } from "./client";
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
                  answer: p.shown ? v : "",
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
  const [data, set] = useState<{
      answer: string;
      version: number | null;
      field: { name: string; id: string; value: string } | null;
    } | null>(null),
    [error, fail] = useState("");
  async function load() {
    fail("");
    try {
      set(await invoke("agent"));
    } catch (e) {
      fail(String(e));
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <div className="panel">
      {error ? (
        <div role="alert">
          {error} <button onClick={load}>Retry</button>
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
          {!data.answer && !data.field && (
            <p>
              {data.version
                ? "No answer was recorded with the version " +
                  data.version +
                  " submission."
                : "No Roundtrip context is available for this request."}
            </p>
          )}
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
