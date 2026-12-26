import { useEffect, useState } from "react";
import { Avatar, play, useFx } from "../../components/fx";
import { CountUp, Expression, listNames } from "./ui";
import type { ScoreRow, TeamRow, TopFake } from "./views";

const ROW = 46;

/** Starts in last round's order, then everyone slides to their new place while the bars grow. */
export function Leaderboard({ rows, show = 10, me }: { rows: ScoreRow[]; show?: number; me?: number }) {
  const { calm } = useFx();
  const [moved, setMoved] = useState(calm);
  useEffect(() => {
    if (calm) return;
    const t = setTimeout(() => {
      setMoved(true);
      play("whoosh");
    }, 900);
    return () => clearTimeout(t);
  }, [calm]);
  const settled = moved || calm;
  const visible = rows.slice(0, show);
  const before = [...visible].sort((a, b) => a.was - b.was || b.score - b.gain - (a.score - a.gain) || a.seat - b.seat);
  const top = Math.max(1, visible[0]?.score ?? 1);
  return (
    <ol className="fe-board" style={{ height: visible.length * ROW }}>
      {visible.map((r, i) => {
        const y = (settled ? i : before.indexOf(r)) * ROW;
        const points = settled ? r.score : r.score - r.gain;
        return (
          <li
            key={r.seat}
            className={`${r.seat === me ? "fe-me" : ""} ${settled && r.place < r.was ? "fe-up" : ""}`}
            style={{ transform: `translateY(${y}px)` }}
          >
            <span className="fe-place">{r.place}</span>
            <Avatar seat={r.seat} />
            <span className="fe-name">
              {r.name}
              {r.team && <small> {r.team}</small>}
              {r.flame > 0 && <span title={`Fooled someone ${r.flame} rounds in a row`}> 🔥</span>}
            </span>
            <span className="fe-bar">
              <span style={{ transform: `scaleX(${points / top})` }} />
            </span>
            <span className="fe-gain">
              {r.gain > 0 ? `+${r.gain}` : r.gain < 0 && <span className="fe-paid">−{-r.gain}</span>}
            </span>
            <span className="fe-total">
              <CountUp from={r.score - r.gain} to={r.score} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function Teams({ teams }: { teams: TeamRow[] }) {
  if (!teams.length) return null;
  return (
    <section className="fe-teams">
      <h2>Teams</h2>
      <ol>
        {teams.map((t) => (
          <li key={t.team}>
            <span>{t.team}</span> {t.gain > 0 && <span className="fe-gain">+{t.gain}</span>}
            <strong>
              <CountUp from={t.score - t.gain} to={t.score} />
            </strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function FakeOfTheRound({ fakes, truths }: { fakes: TopFake[]; truths?: true }) {
  if (!fakes.length)
    return (
      <p className="hint">{truths ? "Nobody accused a classmate" : "Nobody was fooled by a classmate"} this round.</p>
    );
  return (
    <section className="fe-crown">
      <h2>👑 {truths ? "Disguise" : "Fake"} of the Round</h2>
      {fakes.slice(0, 3).map((f, i) => (
        <div key={i}>
          <Expression text={f.text} className="fe-words" />
          <p>
            {listNames(f.names)} fooled {f.votes}
          </p>
        </div>
      ))}
    </section>
  );
}
