import { useMemo, useState } from "react";
import { diffFromDefaults } from "../core/params";
import { describeSettings, linksAsText, loadSavedLinks, storeSavedLinks, type SavedLink } from "../core/savedLinks";
import { buildShareUrl, encodeShare, hashUnlockCode, type SharePayload } from "../core/share";
import type { ParamSchema, ParamValues } from "../core/types";

interface SharePanelProps {
  id: string;
  schema: ParamSchema;
  values: ParamValues<ParamSchema>;
  /** Whether students see the options unless the teacher says otherwise. */
  showOptions: boolean;
  /** Where to assign this activity to a class, where that's possible. */
  assignUrl?: (share: string) => string;
}

/** Teacher-only: build a student link from the current params. */
export function SharePanel({ id, schema, values, showOptions, assignUrl }: SharePanelProps) {
  const [lockAll, setLockAll] = useState(false);
  const [locked, setLocked] = useState<string[]>([]);
  const [hide, setHide] = useState(!showOptions);
  const [prompt, setPrompt] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedLink[]>(() => loadSavedLinks(id));
  const [label, setLabel] = useState("");

  const share = useMemo(() => {
    const payload: SharePayload = { v: 1, p: diffFromDefaults(schema, values) };
    if (lockAll) payload.lock = ["*"];
    else if (locked.length) payload.lock = locked;
    if (hide) payload.hide = true;
    if (prompt.trim()) payload.t = prompt.trim();
    if (code.trim()) payload.code = hashUnlockCode(code, id);
    return payload;
  }, [id, schema, values, lockAll, locked, hide, prompt, code]);

  const url = useMemo(() => buildShareUrl(id, share), [id, share]);

  /** Copies text and briefly marks which button did it. */
  const copy = async (text: string, which: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied((c) => (c === which ? null : c)), 1500);
    } catch {
      // Clipboard can be blocked (e.g. on file://). The text boxes are selectable instead.
    }
  };

  const updateSaved = (next: SavedLink[]) => {
    setSaved(next);
    storeSavedLinks(id, next);
  };
  const saveLink = () => {
    const name = label.trim() || `Link ${saved.length + 1}`;
    const lockNote = lockAll ? "all controls locked" : locked.length ? `${locked.length} locked` : undefined;
    const entry: SavedLink = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      label: name,
      url,
      summary: describeSettings(schema, diffFromDefaults(schema, values), lockNote),
      savedAt: Date.now(),
    };
    updateSaved([...saved, entry]);
    setLabel("");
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
          <input
            type="checkbox"
            checked={!hide && !lockAll}
            disabled={lockAll}
            onChange={(e) => setHide(!e.target.checked)}
          />
          Give students the options
        </label>
        <div className="hint">
          {hide || lockAll
            ? "Students see only the activity, set up the way it is now."
            : "Students can open the options and change anything you haven't locked."}
        </div>
      </div>
      <div className="control">
        <div className="control-label">Prompt for students (optional)</div>
        <input
          type="text"
          value={prompt}
          placeholder="e.g. What happens when det = 0?"
          onChange={(e) => setPrompt(e.target.value)}
        />
      </div>
      <div className="control">
        <div className="control-label">Unlock code (optional)</div>
        <input type="text" value={code} placeholder="e.g. period3" onChange={(e) => setCode(e.target.value)} />
        <div className="hint">
          Students type this to open the link. It keeps casual visitors out, but it isn't real security.
        </div>
      </div>
      <input className="share-link" type="text" readOnly value={url} onFocus={(e) => e.target.select()} />
      <div className="row" style={{ marginTop: "0.5rem" }}>
        <button className="primary" onClick={() => copy(url, "main")}>
          {copied === "main" ? "Copied!" : "Copy link"}
        </button>
        <a href={url} target="_blank" rel="noreferrer">
          Preview as student
        </a>
      </div>
      {assignUrl && (
        // Only a link: this page never contacts the class server itself.
        <p>
          <a href={assignUrl(encodeShare(share))}>Assign to a class</a>
        </p>
      )}

      <div className="control saved-links">
        <div className="control-label">Different links for different students</div>
        <div className="hint">
          Set up an example, save its link with a name, then change the settings and save another. Each student or group
          gets their own link to the same activity. Saved in this browser only.
        </div>
        <div className="row" style={{ marginTop: "0.4rem" }}>
          <input
            type="text"
            value={label}
            placeholder="Who it's for, e.g. Table 3"
            aria-label="Who this link is for"
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveLink();
            }}
          />
          <button onClick={saveLink}>Save link</button>
        </div>
        {saved.length > 0 && (
          <>
            <ul className="saved-list">
              {saved.map((l) => (
                <li key={l.id}>
                  <div className="saved-head">
                    <b>{l.label}</b>
                    <span className="spacer" />
                    <button onClick={() => copy(l.url, l.id)}>{copied === l.id ? "Copied!" : "Copy"}</button>
                    <a href={l.url} target="_blank" rel="noreferrer">
                      Open
                    </a>
                    <button
                      className="saved-remove"
                      aria-label={`Delete the link for ${l.label}`}
                      onClick={() => updateSaved(saved.filter((x) => x.id !== l.id))}
                    >
                      ×
                    </button>
                  </div>
                  <div className="hint saved-summary" title={l.summary}>
                    {l.summary}
                  </div>
                </li>
              ))}
            </ul>
            <div className="row">
              <button onClick={() => copy(linksAsText(saved), "all")}>
                {copied === "all" ? "Copied!" : `Copy all ${saved.length} links`}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
