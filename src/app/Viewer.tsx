import { Suspense, use, useCallback, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Controls } from "../components/Controls";
import { SharePanel } from "../components/SharePanel";
import { resolveParams } from "../core/params";
import { getMeta, loadVisualization } from "../core/registry";
import { decodeShare, hashUnlockCode, isLocked, type SharePayload } from "../core/share";
import type { ParamSchema, ParamValues } from "../core/types";
import { NotFound, STANDALONE_ID } from "./common";

export function Viewer() {
  const { id = "" } = useParams();
  const [search] = useSearchParams();
  const s = search.get("s");
  const payload = useMemo(() => decodeShare(s), [s]);

  if (!getMeta(id)) return <NotFound message={`No visualization called "${id}".`} />;

  return (
    <Suspense fallback={<div className="center-message hint">Loading…</div>}>
      {/* Keyed by the link so state resets when only the URL hash changes */}
      <Gate key={`${id}:${s ?? ""}`} id={id} payload={payload}>
        <ViewerInner id={id} payload={payload} />
      </Gate>
    </Suspense>
  );
}

/** Asks for the unlock code if the link has one. Remembered for this browser tab only. */
function Gate({ id, payload, children }: { id: string; payload: SharePayload | null; children: React.ReactNode }) {
  const storageKey = `unlock:${id}:${payload?.code}`;
  const [ok, setOk] = useState(() => !payload?.code || sessionStorage.getItem(storageKey) === "1");
  const [attempt, setAttempt] = useState("");
  const [wrong, setWrong] = useState(false);
  if (ok) return children;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hashUnlockCode(attempt, id) === payload?.code) {
      sessionStorage.setItem(storageKey, "1");
      setOk(true);
    } else setWrong(true);
  };

  return (
    <form className="center-message" onSubmit={submit}>
      <h2 style={{ fontWeight: "normal" }}>{getMeta(id)?.title}</h2>
      <p className="hint">Enter the code your teacher gave you.</p>
      <div className="row" style={{ width: 280 }}>
        <input type="text" autoFocus value={attempt} onChange={(e) => (setAttempt(e.target.value), setWrong(false))} />
        <button className="primary" type="submit">
          Open
        </button>
      </div>
      {wrong && <p className="control-error">That code didn't work. Check it and try again.</p>}
    </form>
  );
}

function ViewerInner({ id, payload }: { id: string; payload: SharePayload | null }) {
  const mod = use(loadVisualization(id));
  const schema = mod.params as ParamSchema;
  const mode = payload ? "student" : "teacher";

  const [values, setValues] = useState<Record<string, unknown>>(() => resolveParams(schema, payload?.p));
  const locked = useCallback((key: PropertyKey) => isLocked(payload, String(key)), [payload]);

  const setParam = useCallback(
    (key: PropertyKey, value: unknown) => {
      if (locked(key)) return;
      setValues((v) => ({ ...v, [key]: value }));
    },
    [locked],
  );

  // Students don't get the teacher-only controls, but the values still apply.
  const controls = useMemo(
    () => (mode === "teacher" ? schema : Object.fromEntries(Object.entries(schema).filter(([, d]) => !d.teacherOnly))),
    [mode, schema],
  );
  const showPanel = mode === "teacher" || !payload?.hide;
  const ModuleComponent = mod.Component;

  return (
    <div className="viewer">
      <header className="app-header">
        {mode === "teacher" && !STANDALONE_ID && <Link to="/">← All</Link>}
        <h1>{mod.meta.title}</h1>
        <span className="spacer" />
        {mode === "teacher" && <span className="hint">{mod.meta.topic}</span>}
      </header>
      {payload?.t && <div className="viewer-prompt">{payload.t}</div>}
      <div className="viewer-body">
        <ModuleComponent params={values as ParamValues<ParamSchema>} setParam={setParam} isLocked={locked} mode={mode} />
        {showPanel && (
          <aside className="side-panel">
            {mode === "teacher" && <p className="hint" style={{ margin: 0 }}>{mod.meta.description}</p>}
            <Controls
              schema={controls}
              values={values}
              onChange={setParam}
              isLocked={locked}
              hideLocked={payload?.lock?.includes("*")}
            />
            {mode === "teacher" && <SharePanel id={id} schema={schema} values={values as ParamValues<ParamSchema>} />}
          </aside>
        )}
      </div>
    </div>
  );
}
