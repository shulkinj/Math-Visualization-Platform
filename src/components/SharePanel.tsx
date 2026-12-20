import { useMemo, useState } from "react";
import { diffFromDefaults } from "../core/params";
import { buildShareUrl, hashUnlockCode, type SharePayload } from "../core/share";
import type { ParamSchema, ParamValues } from "../core/types";

interface SharePanelProps {
  id: string;
  schema: ParamSchema;
  values: ParamValues<ParamSchema>;
}

/** Teacher-only: build a student link from the current params. */
export function SharePanel({ id, schema, values }: SharePanelProps) {
  const [lockAll, setLockAll] = useState(false);
  const [locked, setLocked] = useState<string[]>([]);
  const [hide, setHide] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  const url = useMemo(() => {
    const payload: SharePayload = { v: 1, p: diffFromDefaults(schema, values) };
    if (lockAll) payload.lock = ["*"];
    else if (locked.length) payload.lock = locked;
    if (hide) payload.hide = true;
    if (prompt.trim()) payload.t = prompt.trim();
    if (code.trim()) payload.code = hashUnlockCode(code, id);
    return buildShareUrl(id, payload);
  }, [id, schema, values, lockAll, locked, hide, prompt, code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (e.g. on file://). The text box is selectable instead.
    }
  };

  const toggle = (k: string) => setLocked((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));

  return (
    <section>
      <h2>Share with students</h2>
      <div className="control">
        <label className="row">
          <input type="checkbox" checked={lockAll} onChange={(e) => setLockAll(e.target.checked)} />
          Lock all controls
        </label>
        {!lockAll && (
          <div className="hint" style={{ marginTop: "0.4rem" }}>
            Or lock just some:
            {Object.entries(schema).map(([k, def]) => (
              <label key={k} className="row">
                <input type="checkbox" checked={locked.includes(k)} onChange={() => toggle(k)} />
                {def.label}
              </label>
            ))}
          </div>
        )}
      </div>
      <div className="control">
        <label className="row">
          <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
          Hide controls panel
        </label>
      </div>
      <div className="control">
        <div className="control-label">Prompt for students (optional)</div>
        <input type="text" value={prompt} placeholder="e.g. What happens when det = 0?" onChange={(e) => setPrompt(e.target.value)} />
      </div>
      <div className="control">
        <div className="control-label">Unlock code (optional)</div>
        <input type="text" value={code} placeholder="e.g. period3" onChange={(e) => setCode(e.target.value)} />
        <div className="hint">Students type this to open the link. It keeps casual visitors out, but it isn't real security.</div>
      </div>
      <input className="share-link" type="text" readOnly value={url} onFocus={(e) => e.target.select()} />
      <div className="row" style={{ marginTop: "0.5rem" }}>
        <button className="primary" onClick={copy}>
          {copied ? "Copied!" : "Copy link"}
        </button>
        <a href={url} target="_blank" rel="noreferrer">
          Preview as student
        </a>
      </div>
    </section>
  );
}
