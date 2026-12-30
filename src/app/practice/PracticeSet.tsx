import { lazy, Suspense, use, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { SetPlayer } from "../../components/practice/SetPlayer";
import { useSignedIn } from "../../components/site/useSignedIn";
import { SiteFooter } from "../../components/SiteFooter";
import { checkHere, SET_SIZE } from "../../core/practice";
import { loadPractice } from "../../core/practice/registry";
import { getMeta } from "../../core/registry";
import { NotFound } from "../common";
import { useMine } from "../site/mine";
import { TopBar } from "../site/TopBar";
import { BACK, lastAddress } from "../site/view";
import "./practiceSet.css";

/** Class mode's code, which only a signed-in student downloads. */
const SavedPractice = lazy(() => import("../../classroom/student/SavedPractice"));

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000_000;

/**
 * `#/practice/:id`, or with `?mode=spot&level=2` to start from those choices: a practice set for anyone.
 * For a visitor everything happens in this tab. Nothing is sent or kept, and the page says so from start to finish.
 * A signed-in student's sets are saved as they go, and `&start=1` opens the set at once, at the problem they reached.
 */
export default function PracticeSet() {
  const { id = "" } = useParams();
  const meta = getMeta(id);
  if (!meta?.practice)
    return <NotFound message={meta ? `${meta.title} has no practice sets yet.` : `No practice set called "${id}".`} />;
  return (
    <Suspense fallback={<div className="center-message hint">Loading…</div>}>
      <OneSet id={id} title={meta.title} />
    </Suspense>
  );
}

function OneSet({ id, title }: { id: string; title: string }) {
  const practice = use(loadPractice(id));
  const { levels, modes } = practice;
  const [search, setSearch] = useSearchParams();
  // From the address, so a link can name them. Anything it gets wrong is the first one.
  const mode = modes?.find((m) => m.id === search.get("mode")) ?? modes?.[0];
  const level = levels.find((l) => String(l.id) === search.get("level")) ?? levels[0];
  const choose = (next: { mode?: string; level?: string; start?: string }) =>
    void setSearch({ ...(mode && { mode: mode.id }), level: String(level.id), ...next }, { replace: true });
  const student = useSignedIn() === "student";
  /** Set while a visitor works through a set. Each one makes different problems. */
  const [seed, setSeed] = useState<number | null>(null);
  /** Goes up with each saved set. It stays if the sign-in runs out, so the student can sign in again and carry on. */
  const [saved, setSaved] = useState(() => (student && search.has("start") ? 1 : 0));
  const start = () => {
    if (!student) return setSeed(newSeed());
    // In the address, so loading the page again comes back to the set.
    choose({ start: "1" });
    setSaved((n) => n + 1);
  };
  const chooseAgain = () => {
    setSaved(0);
    choose({});
  };
  const problems = useMemo(
    () => (seed === null ? [] : practice.generate({ seed, mode: mode?.id, level: level.id, count: SET_SIZE })),
    [practice, seed, mode, level],
  );

  const ways = (
    <>
      <Link to={lastAddress("practice")} state={BACK} className="app-back">
        ← Practice
      </Link>
      <Link to={`/v/${id}`} className="app-back">
        See the idea
      </Link>
    </>
  );

  const idea = (
    <Link className="button-link" to={`/v/${id}`}>
      See the idea
    </Link>
  );

  if (saved)
    return (
      <div className="viewer-page">
        <TopBar section="practice" />
        <Suspense fallback={<div className="center-message hint">Loading…</div>}>
          <SavedPractice
            key={saved}
            activity={id}
            mode={mode?.id ?? null}
            level={level.id}
            back={ways}
            onGuest={() => {
              chooseAgain();
              setSeed(newSeed());
            }}
          >
            {(allSaved) => (
              <>
                {/* The finished set has to be there before the next one is made. */}
                <button className="primary" disabled={!allSaved} onClick={() => setSaved((n) => n + 1)}>
                  New problems
                </button>
                <button onClick={chooseAgain}>Choose another level</button>
                {idea}
              </>
            )}
          </SavedPractice>
        </Suspense>
      </div>
    );

  if (seed !== null)
    return (
      <div className="viewer-page">
        <TopBar section="practice" />
        <SetPlayer
          key={seed}
          id={id}
          practice={practice}
          problems={problems}
          back={ways}
          saving={
            <span className="guest-note">
              <span className="guest-long">Practicing as a guest: not saved</span>
              <span className="guest-short">Guest: not saved</span>
            </span>
          }
          check={async (index, raw) => checkHere(practice, problems[index], raw)}
        >
          <button className="primary" autoFocus onClick={() => setSeed(newSeed())}>
            New problems
          </button>
          <button onClick={() => setSeed(null)}>Choose another level</button>
          {idea}
        </SetPlayer>
      </div>
    );

  return (
    <div className="site-page">
      <TopBar section="practice" />
      <div className="app-header">{ways}</div>
      <main className="practice-setup">
        <h1>{title}</h1>
        {modes && mode && (
          <fieldset>
            <legend>How to practice</legend>
            <div className="practice-ways">
              {modes.map((m) => (
                <button key={m.id} aria-pressed={m === mode} onClick={() => choose({ mode: m.id })}>
                  <strong>{m.label}</strong>
                  <span>{m.about}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset>
          <legend>Level</legend>
          <div className="practice-levels">
            {levels.map((l) => (
              <button key={l.id} aria-pressed={l === level} onClick={() => choose({ level: String(l.id) })}>
                <strong>{l.id}</strong> {l.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="practice-start">
          <StartButton activity={id} mode={mode?.id ?? null} level={level.id} saves={student} onStart={start} />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

/** A signed-in student carries on with a set like this one that they've begun, if there is one. */
function StartButton({
  activity,
  mode,
  level,
  saves,
  onStart,
}: {
  activity: string;
  mode: string | null;
  level: number;
  saves: boolean;
  onStart: () => void;
}) {
  const { home } = useMine();
  const begun = home?.progress.underway.find((u) => u.activity === activity && u.mode === mode && u.level === level);
  return (
    <>
      <button className="primary" onClick={onStart}>
        {begun ? "Carry on" : "Start"}
      </button>
      <p>
        {begun ? `You've done ${begun.done} of ${begun.count}. ` : `${SET_SIZE} problems. `}
        <span className="guest-note">
          {saves
            ? "Saved as you go. Your teacher can see this."
            : "You're practicing as a guest, so this won't be saved."}
        </span>
      </p>
    </>
  );
}
