import { Suspense, use, useCallback, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Controls } from "../components/Controls";
import { ReportLink } from "../components/ReportLink";
import { SharePanel } from "../components/SharePanel";
import { resolveParams } from "../core/params";
import { getMeta, loadVisualization } from "../core/registry";
import { decodeShare, hashUnlockCode, isLocked, type SharePayload } from "../core/share";
import type { ParamSchema, ParamValues } from "../core/types";
import { CLASS_MODE, NotFound, STANDALONE_ID } from "./common";
import { Account, TopBar } from "./site/TopBar";
import { BACK, lastAddress } from "./site/view";

/** The same screens as in theme.css: phones, either way up, and small windows. */
const SMALL_SCREEN = "(max-width: 800px), (max-height: 500px)";

/** Null in a standalone file and where class mode is off. Written out so that the standalone build drops it. */
const canAssign =
  !import.meta.env.VITE_STANDALONE_ID && CLASS_MODE
    ? (id: string, share: string) => `#/teach/assign?activity=${encodeURIComponent(id)}&s=${share}`
    : null;

export function Viewer() {
  const { id = "" } = useParams();
  const [search] = useSearchParams();
  const s = search.get("s");
  const payload = useMemo(() => decodeShare(s), [s]);

  if (!getMeta(id)) return <NotFound message={`No visualization called "${id}".`} />;

  const activity = (
    <Suspense fallback={<div className="center-message hint">Loading…</div>}>
      {/* Keyed by the link so state resets when only the URL hash changes */}
      <Gate key={`${id}:${s ?? ""}`} id={id} payload={payload}>
        <ViewerInner id={id} payload={payload} />
      </Gate>
    </Suspense>
  );
  // A teacher's link, or a file with one activity, opens with nothing around it.
  if (payload || STANDALONE_ID) return activity;
  return (
    <div className="viewer-page">
      <TopBar section="learn" />
      {activity}
    </div>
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
  // On a small screen the options start folded away, so the activity gets all the room.
  const [open, setOpen] = useState(() => !window.matchMedia(SMALL_SCREEN).matches);
  const hasPanel =
    mode === "teacher" || (!payload?.hide && !payload?.lock?.includes("*") && Object.keys(controls).length > 0);
  const ModuleComponent = mod.Component;

  return (
    <div className="viewer">
      <header className="app-header">
        {mode === "teacher" && !STANDALONE_ID && (
          <Link to={lastAddress("learn")} state={BACK} className="app-back">
            ← Learn
          </Link>
        )}
        <h1>{mod.meta.title}</h1>
        <span className="spacer" />
        {mode === "teacher" && <span className="hint app-topic">{mod.meta.topic}</span>}
        {mode === "teacher" && !STANDALONE_ID && mod.meta.practice && (
          <Link to={`/practice/${id}`} className="app-practice">
            Practice<span> this</span>
          </Link>
        )}
        {hasPanel && (
          <button
            className="options-toggle"
            aria-expanded={open}
            aria-controls="options"
            onClick={() => setOpen(!open)}
          >
            {open ? "Hide options" : "Options"}
          </button>
        )}
      </header>
      {payload?.t && <div className="viewer-prompt">{payload.t}</div>}
      <div className="viewer-body">
        <ModuleComponent
          params={values as ParamValues<ParamSchema>}
          setParam={setParam}
          isLocked={locked}
          mode={mode}
        />
        {hasPanel && (
          // Hidden rather than removed, so a half-made student link is still there afterwards.
          <aside className="side-panel" id="options" aria-label="Options" hidden={!open}>
            {mode === "teacher" && (
              <p className="hint" style={{ margin: 0 }}>
                {mod.meta.description}
              </p>
            )}
            <Controls schema={controls} values={values} onChange={setParam} isLocked={locked} />
            {mode === "teacher" && (
              <SharePanel
                id={id}
                assignUrl={canAssign && mod.meta.practice ? (s) => canAssign(id, s) : undefined}
                showOptions={mod.meta.optionsForStudents ?? false}
                schema={schema}
                values={values as ParamValues<ParamSchema>}
              />
            )}
            {mode === "teacher" && !STANDALONE_ID && (
              <div className="panel-foot">
                {/* Only on a small screen, where the bar with this isn't shown. */}
                <Account />
                <Link to="/privacy">Privacy</Link>
                <ReportLink />
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
