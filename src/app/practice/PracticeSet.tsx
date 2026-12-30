import { Suspense, use, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { SetPlayer } from "../../components/practice/SetPlayer";
import { SiteFooter } from "../../components/SiteFooter";
import { checkHere } from "../../core/practice";
import { loadPractice } from "../../core/practice/registry";
import { getMeta } from "../../core/registry";
import { NotFound } from "../common";
import { TopBar } from "../site/TopBar";
import { BACK, lastAddress } from "../site/view";
import "./practiceSet.css";

/** Problems in a set. The same number a teacher's homework starts from. */
const COUNT = 6;
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000_000;

/**
 * `#/practice/:id`, or with `?mode=spot&level=2` to start from those choices: a practice set for anyone.
 * Everything happens in this tab. Nothing is sent or kept, and the page says so from start to finish.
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
  const choose = (next: { mode?: string; level?: string }) =>
    void setSearch({ ...(mode && { mode: mode.id }), level: String(level.id), ...next }, { replace: true });
  /** Set while working through a set. Each one makes different problems. */
  const [seed, setSeed] = useState<number | null>(null);
  const problems = useMemo(
    () => (seed === null ? [] : practice.generate({ seed, mode: mode?.id, level: level.id, count: COUNT })),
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
          <Link className="button-link" to={`/v/${id}`}>
            See the idea
          </Link>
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
          <button className="primary" onClick={() => setSeed(newSeed())}>
            Start
          </button>
          <p>
            {COUNT} problems. <span className="guest-note">You're practicing as a guest, so this won't be saved.</span>
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
