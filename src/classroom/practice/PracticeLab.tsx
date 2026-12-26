import { Suspense, use, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { SetProgress } from "../../core/practice";
import { hasPractice, loadPractice } from "../../core/practice/registry";
import { listVisualizations } from "../../core/registry";
import { SetPlayer } from "./SetPlayer";

const loading = <div className="center-message hint">Loading…</div>;

/**
 * `#/dev/practice`: tries out practice sets with no accounts, checking answers in the browser and saving nothing.
 * Development only: the published site doesn't include it. New activities appear here by themselves.
 */
export default function PracticeLab() {
  const { id } = useParams();
  if (id && hasPractice(id))
    return (
      <Suspense fallback={loading}>
        <Lab key={id} id={id} />
      </Suspense>
    );
  return (
    <main className="gallery">
      <h1>Try practice sets</h1>
      <p className="hint">Only on this computer. Nothing is saved.</p>
      <ul>
        {listVisualizations().map((v) => (
          <li key={v.id}>
            {hasPractice(v.id) ? (
              <Link to={`/dev/practice/${v.id}`}>{v.title}</Link>
            ) : (
              <span className="hint">{v.title}: no checked problems</span>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}

function Lab({ id }: { id: string }) {
  const practice = use(loadPractice(id));
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const number = (key: string, fallback: number, max: number) => {
    const n = Math.round(Number(search.get(key) ?? fallback));
    return n >= 0 && n <= max ? n : fallback;
  };
  const wanted = number("level", practice.levels[0].id, 99);
  const level = practice.levels.some((l) => l.id === wanted) ? wanted : practice.levels[0].id;
  const seed = number("seed", 1, 1e9);
  const count = Math.max(1, number("count", 6, 30));
  const { modes } = practice;
  const mode = modes?.find((m) => m.id === search.get("mode")) ?? modes?.[0];
  const change = (next: Record<string, number | string>) => {
    const all = { ...(mode && { mode: mode.id }), level, seed, count, ...next };
    setSearch(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, String(v)])), { replace: true });
  };
  const problems = useMemo(
    () => practice.generate({ seed, mode: mode?.id, level, count }),
    [practice, seed, mode, level, count],
  );
  const [progress, setProgress] = useState<SetProgress | null>(null);

  return (
    <div className="lab">
      <div className="lab-bar">
        <Link to="/dev/practice">← Practice</Link>
        {modes && mode && (
          <label title={mode.about}>
            Mode
            <select value={mode.id} onChange={(e) => change({ mode: e.target.value })}>
              {modes.map((m, i) => (
                <option key={m.id} value={m.id}>
                  {i + 1}. {m.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Level
          <select value={level} onChange={(e) => change({ level: Number(e.target.value) })}>
            {practice.levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.id}. {l.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Problems
          <input type="number" min={1} max={30} value={count} onChange={(e) => change({ count: +e.target.value })} />
        </label>
        <label>
          Seed
          <input type="number" min={0} value={seed} onChange={(e) => change({ seed: +e.target.value })} />
        </label>
      </div>
      <div className="lab-set">
        <SetPlayer
          key={`${seed}:${mode?.id}:${level}:${count}`}
          id={id}
          practice={practice}
          problems={problems}
          onProgress={setProgress}
          check={async (index, raw) => {
            // Through JSON and back, as if it had been sent to the server.
            const response = practice.parseResponse(JSON.parse(JSON.stringify(raw)));
            if (response === null) throw new Error("The activity sent something that isn't a response");
            return practice.check(problems[index], response);
          }}
        >
          <button className="primary" onClick={() => change({ seed: seed + 1 })}>
            New practice set
          </button>
          <button onClick={() => void navigate("/dev/practice")}>Another activity</button>
        </SetPlayer>
      </div>
      {!!progress?.attempts.length && (
        <details className="lab-log">
          <summary>What the teacher would see ({progress.attempts.length})</summary>
          <table>
            <thead>
              <tr>
                {["Problem", "Try", "Hints", "Result", "Answer", "Mistake"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {progress.attempts.map((a, i) => (
                <tr key={i}>
                  <td>{practice.describe(problems[a.index])}</td>
                  <td>{a.tryNumber}</td>
                  <td>{a.hints}</td>
                  <td>{a.checked.longWay ? "Right, the long way" : a.checked.correct ? "Right" : "Wrong"}</td>
                  <td>{a.checked.detail}</td>
                  <td>{a.checked.mistake && practice.mistakes[a.checked.mistake].teacher}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
