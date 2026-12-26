import { useEffect, useState } from "react";
import { Avatar, play, useFx } from "../../components/fx";
import { toCsv, type Debrief } from "./debrief";
import { Leaderboard, Teams } from "./Scores";
import { Expression, listNames } from "./ui";
import type { HostView } from "./views";

/** Made and saved in this browser. Nothing is sent anywhere. */
function save(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DebriefScreen({ debrief: d, scores }: { debrief: Debrief; scores: NonNullable<HostView["scores"]> }) {
  const fx = useFx();
  const [question, setQuestion] = useState(0);
  const winners = scores.rows.filter((r) => r.place === 1 && r.score > 0);
  useEffect(() => {
    const hush = play("win");
    fx.confetti();
    const t = setInterval(fx.confetti, 5000);
    const stop = setTimeout(() => clearInterval(t), 11_000);
    return () => (hush(), clearInterval(t), clearTimeout(stop));
  }, [fx]);
  const total = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;

  return (
    <div className="fe-debrief">
      {winners.length > 0 && (
        <p className="fe-winner">
          {winners.slice(0, 4).map((w) => (
            <span key={w.seat} className="fe-who">
              <Avatar seat={w.seat} /> {w.name}
            </span>
          ))}{" "}
          {winners.length > 1 ? "win" : "wins"} with {winners[0].score} points!
        </p>
      )}
      <section className="fe-question">
        <p>{d.questions[question % d.questions.length]}</p>
        {d.questions.length > 1 && (
          <button onClick={() => setQuestion((question + 1) % d.questions.length)}>
            Another question ({question + 1} of {d.questions.length})
          </button>
        )}
      </section>
      <div className="fe-panels">
        <section>
          <h2>👑 Fake of the Game</h2>
          {d.topFake ? (
            <>
              <Expression text={d.topFake.text} className="fe-words" />
              <p>
                {listNames(d.topFake.names)} fooled {d.topFake.votes} with this one for {d.topFake.prompt}
              </p>
            </>
          ) : (
            <p className="hint">Nobody fooled anybody. Sharp class!</p>
          )}
          {d.topDisguise && (
            <>
              <h2>🕵️ Best Disguise</h2>
              <Expression text={d.topDisguise.text} className="fe-words" />
              <p>
                {listNames(d.topDisguise.names)}: {d.topDisguise.votes} took it for the imposter, but it equals{" "}
                {d.topDisguise.prompt}
              </p>
            </>
          )}
          {d.mostFooled && (
            <>
              <h2>🎣 Most Fooled</h2>
              <p>
                {d.mostFooled.names.slice(0, 4).join(", ")}
                {d.mostFooled.names.length > 4 && ` and ${d.mostFooled.names.length - 4} more`}:{" "}
                {total(d.mostFooled.times)}
              </p>
            </>
          )}
        </section>
        <section>
          <h2>🏛️ Mistake Museum</h2>
          {d.museum.length === 0 && <p className="hint">No classic mistakes this time. Every fake was original!</p>}
          <ul className="fe-museum">
            {d.museum.map((m, i) => (
              <li key={i}>
                <strong>
                  {m.label} ×{m.count}
                </strong>
                <div>
                  <Expression text={m.prompt} /> <span className="fe-ne">≠</span> <Expression text={m.text} />
                </div>
                <span className="hint">{m.why}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Who found the truth?</h2>
          <ul className="fe-rates">
            {d.prompts.map((p, i) => (
              <li key={i}>
                <span>
                  <Expression text={p.expression} /> = <Expression text={p.answer} />
                </span>
                <span>
                  {p.found} of {p.votes}
                </span>
                <span className="fe-bar">
                  <span style={{ transform: `scaleX(${p.votes ? p.found / p.votes : 0})` }} />
                </span>
              </li>
            ))}
          </ul>
          <div className="row">
            <button onClick={() => save("fake-equivalents.csv", "text/csv", toCsv(d.history))}>Download CSV</button>
            <button
              onClick={() => save("fake-equivalents.json", "application/json", JSON.stringify(d.history, null, 2))}
            >
              Download JSON
            </button>
          </div>
        </section>
        <section>
          <h2>Final scores</h2>
          <Leaderboard rows={scores.rows.map((r) => ({ ...r, was: r.place, gain: 0 }))} show={12} />
          <Teams teams={scores.teams} />
        </section>
      </div>
    </div>
  );
}
