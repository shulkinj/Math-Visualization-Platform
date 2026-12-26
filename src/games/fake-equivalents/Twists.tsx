/** What the twists look like: the explainers, a student's challenge, betting, and the standings before the final. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar, flyFrom, play, useFx } from "../../components/fx";
import { evaluate, mustParse, parseExpr, qText, toNumber } from "../../core/math/expr";
import type { PlayerScreenProps } from "../../multiplayer/game";
import { CARDS, sameValueAt, satisfies } from "./challenges";
import { introFor, type Show } from "./intros";
import type { Beat } from "./reveal";
import type { Action } from "./rules";
import type { MechanicId } from "./schedule";
import { Leaderboard } from "./Scores";
import { at, CountUp, Expression, listNames, signed } from "./ui";
import type { PlayerView, Stakes } from "./views";
import "./spice.css";

type Props = PlayerScreenProps<PlayerView, Action>;
const twistClass = (id: MechanicId) => `fe-twist-${id}`;

// ---------- Explaining ----------

function Example({ show, delay = 0 }: { show: Show; delay?: number }) {
  return (
    <div className={`fe-example ${show.tone ? `fe-${show.tone}` : ""}`} style={at(delay)}>
      <Expression text={show.text} path={show.path} className="fe-words" />
      {show.note && (
        <span>
          {show.tone === "good" ? "✓ " : show.tone === "bad" ? "✗ " : ""}
          {show.note}
        </span>
      )}
    </div>
  );
}

const FIRST_BEAT = 1.6;
const EACH_BEAT = 3.4;

/** On the projector: the curtain opens, the title lands, and three steps play out one after another. */
export function NewTwist({ intro: { id, n, of } }: { intro: { id: MechanicId; n: number; of: number } }) {
  const { title, icon, beats } = introFor(id);
  const name = useRef<HTMLHeadingElement>(null);
  const fx = useFx();
  const start = useRef(fx);
  useEffect(() => {
    play("whoosh");
    const timers = [
      setTimeout(() => {
        play("title");
        start.current.burst(name.current, { count: 30, colors: "party", speed: 420 });
      }, 900),
      ...beats.map((_, i) => setTimeout(() => play("pop", i * 2), (FIRST_BEAT + i * EACH_BEAT) * 1000)),
    ];
    return () => timers.forEach(clearTimeout);
  }, [beats]);
  return (
    <div className={`fe-twist ${twistClass(id)}`}>
      <p className="fe-twist-new">New twist{of > 1 && ` ${n} of ${of}`}</p>
      <h1 ref={name}>
        <span aria-hidden="true">{icon}</span> {title}
      </h1>
      <ol>
        {beats.map((b, i) => (
          <li key={i} style={at(FIRST_BEAT + i * EACH_BEAT)}>
            <p>{b.say}</p>
            <div className="fe-examples">
              {b.show.map((s, j) => (
                <Example key={j} show={s} delay={FIRST_BEAT + i * EACH_BEAT + 0.5 + j * 0.8} />
              ))}
            </div>
          </li>
        ))}
      </ol>
      <i className="fe-curtain" aria-hidden="true" />
      <i className="fe-curtain fe-right" aria-hidden="true" />
    </div>
  );
}

/** The same thing on a student's device, all at once so they can read at their own pace. */
function TwistCard({ id, rules = false }: { id: MechanicId; rules?: boolean }) {
  const intro = introFor(id);
  return (
    <section className={`fe-twist-card ${twistClass(id)}`}>
      <h2>
        <span aria-hidden="true">{intro.icon}</span> {intro.title}
      </h2>
      <ol>
        {intro.beats.map((b, i) => (
          <li key={i}>
            {b.say}
            {b.show.map((s, j) => (
              <Example key={j} show={s} />
            ))}
          </li>
        ))}
      </ol>
      {rules && (
        <ul>
          {intro.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function PlayerIntro({ intro }: { intro: NonNullable<PlayerView["intro"]> }) {
  const [read, setRead] = useState(false);
  if (read) return <p className="center-message mp-lead">Got it! The round starts soon.</p>;
  return (
    <div className="fe-pile">
      <p className="fe-twist-new">New twist{intro.of > 1 && ` ${intro.n} of ${intro.of}`}</p>
      <TwistCard id={intro.id} />
      <button className="primary mp-big" onClick={() => setRead(true)}>
        Got it
      </button>
    </div>
  );
}

/** For someone who joined late: the twists the class already knows, one at a time. */
export function CatchUp({ missed, onDone }: { missed: MechanicId[]; onDone: () => void }) {
  const [n, setN] = useState(0);
  const last = n >= missed.length - 1;
  return (
    <div className="fe-pile">
      <p className="fe-twist-new">
        While you were away ({n + 1} of {missed.length})
      </p>
      <TwistCard key={missed[n]} id={missed[n]} />
      <div className="row">
        <button className="primary mp-big" onClick={() => (last ? onDone() : setN(n + 1))}>
          {last ? "Got it, let's play" : "Next"}
        </button>
        {!last && <button onClick={onDone}>Skip these</button>}
      </div>
    </div>
  );
}

/** Opens the explainers for this round's twists again. */
export function HowItWorks({ twists }: { twists: MechanicId[] }) {
  const box = useRef<HTMLDialogElement>(null);
  const open = () => {
    box.current?.showModal();
    // The browser moves to the Close button, which is at the end. Reading starts at the top.
    box.current?.scrollTo(0, 0);
  };
  return (
    <>
      <button className="fe-help" aria-label="How this twist works" onClick={open}>
        <span>How this twist works</span>
      </button>
      <dialog ref={box} className="fe-how" onClick={(e) => e.target === box.current && box.current?.close()}>
        <div>
          {twists.map((t) => (
            <TwistCard key={t} id={t} rules />
          ))}
          <button className="primary mp-big" onClick={() => box.current?.close()}>
            Close
          </button>
        </div>
      </dialog>
    </>
  );
}

// ---------- A student's challenge ----------

export function ChallengePanel({ view, act, paused, typed }: Omit<Props, "me"> & { typed: string }) {
  const { challenge, fake, done } = view.write!;
  const { text, variable } = view.prompt;
  const truth = useMemo(() => mustParse(text, variable), [text, variable]);
  const box = useRef<HTMLDivElement>(null);
  const fx = useFx();
  // What they're typing, or what they've handed in if that's nothing yet.
  const mine = parseExpr(done || !typed.trim() ? (fake ?? "") : typed, { variable, rendered: true });
  const met =
    mine.ok &&
    !!challenge &&
    (challenge.k === "match"
      ? sameValueAt(mine.expr, truth, challenge.x0)
      : satisfies(challenge.card, mine.expr, truth));
  const was = useRef(met);
  useEffect(() => {
    if (met && !was.current) {
      play("ding");
      fx.burst(box.current, { count: 12, speed: 220 });
    }
    was.current = met;
  }, [met, fx]);
  if (!challenge) return null;

  if (challenge.k === "match") {
    const where = `${variable} = ${signed(challenge.x0)}`;
    const value = qText(evaluate(truth, challenge.x0));
    return (
      <div ref={box} className={`fe-target ${met ? "fe-met" : ""}`}>
        <i className="fe-bullseye" aria-hidden="true" />
        <div>
          <strong>TARGET {where}</strong>
          <span>The real one is {value} there.</span>
          <span role="status">
            {met
              ? `✓ Yours matches at ${where}. It still has to be a fake!`
              : mine.ok
                ? `Yours is ${qText(evaluate(mine.expr, challenge.x0))}.`
                : "Match it for a bonus, if you like."}
          </span>
        </div>
      </div>
    );
  }
  const { title, rule } = CARDS[challenge.card];
  return (
    // A new key turns the card over again after a swap.
    <div key={challenge.card} ref={box} className={`fe-rule ${met ? "fe-met" : ""}`}>
      <span className="fe-rule-icon" aria-hidden="true">
        🃏
      </span>
      <div>
        <strong>{title}</strong>
        <span>{rule}</span>
        <span className="fe-check" role="status">
          {met ? "✓ Done" : "○ Not yet"}
        </span>
      </div>
      {challenge.canSwap && !done && (
        <button
          disabled={paused}
          onClick={() => (play("whoosh"), act({ type: "swap", round: view.round }))}
          title="Once a game"
        >
          Swap<span className="fe-long"> card (1 left)</span>
        </button>
      )}
    </div>
  );
}

// ---------- Betting ----------

function Stack({ chips }: { chips: number }) {
  return (
    <span className="fe-stack" aria-hidden="true">
      {Array.from({ length: chips }, (_, i) => (
        <i key={i} style={at(0, i)} />
      ))}
    </span>
  );
}

export function Wager({ view, act, paused }: Omit<Props, "me">) {
  const { wager, locked } = view.vote!;
  const { chips, max } = wager!;
  // Follows the finger at once, without waiting for the game to answer.
  const [mine, setMine] = useState(chips);
  const shown = locked ? chips : mine;
  return (
    <label className="fe-wager">
      <Stack chips={shown} />
      <span>
        {shown === 0 ? "No bet" : `Bet ${shown} ${shown === 1 ? "chip" : "chips"}`}
        <input
          type="range"
          min={0}
          max={max}
          step={1}
          value={shown}
          disabled={locked || paused}
          aria-label="Chips to bet"
          onChange={(e) => {
            const n = Number(e.target.value);
            play("clack", n);
            setMine(n);
            act({ type: "wager", round: view.round, chips: n });
          }}
        />
        <small>{shown ? `Right wins ${shown}. Wrong gives them away.` : "You don't have to bet."}</small>
      </span>
    </label>
  );
}

/** The bets come out: winners are paid by the bank, and lost chips go to whoever did the fooling. */
export function ChipsSpot({ beat, me }: { beat: Extract<Beat, { k: "chips" }>; me?: number }) {
  const pot = useRef<HTMLParagraphElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const { calm } = useFx();
  const { rows } = beat;
  useEffect(() => {
    const from = pot.current?.getBoundingClientRect();
    const flights: Animation[] = [];
    const items = [...(list.current?.children ?? [])];
    if (!calm && from)
      items.forEach((li, i) => {
        const coin = li.querySelector(".fe-moved");
        // Winnings come from the pot. Lost chips leave the row's own stack.
        const source = li.classList.contains("fe-won") ? from : li.querySelector(".fe-stack")?.getBoundingClientRect();
        if (coin && source) flights.push(flyFrom(coin, source, { delay: 700 + i * 260, lift: 50 }));
      });
    const sounds = items.map((li, i) =>
      setTimeout(() => (li.classList.contains("fe-won") ? play("coin", i) : play("clack")), 1300 + i * 260),
    );
    return () => {
      flights.forEach((f) => f.cancel());
      sounds.forEach(clearTimeout);
    };
  }, [calm]);
  return (
    <div className="fe-settle">
      <p ref={pot} className="fe-pot">
        🪙 <CountUp from={0} to={beat.pot} delay={200} /> {beat.pot === 1 ? "chip" : "chips"} bet
      </p>
      {rows.length === 0 && <p className="hint">Nobody bet this time.</p>}
      <ul ref={list}>
        {rows.map((r, i) => (
          <li
            key={r.seat}
            className={`${r.right ? "fe-won" : "fe-lost"} ${r.seat === me ? "fe-me" : ""}`}
            style={at(0.2, i)}
          >
            <Avatar seat={r.seat} />
            <span className="fe-name">{r.name}</span>
            <Stack chips={r.chips} />
            <span className="fe-moved">
              {r.right
                ? `+${r.moved} from the bank`
                : r.moved === 0
                  ? "nothing to lose"
                  : r.to.length
                    ? `−${r.moved} to ${listNames(r.to.map((t) => (r.to.length > 1 ? `${t.name} (${t.chips})` : t.name)))}`
                    : `−${r.moved}, gone`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Before the final ----------

export function StakesBoard({ stakes: { top, most, chips } }: { stakes: Stakes }) {
  const { calm } = useFx();
  useEffect(() => {
    if (calm) return;
    play("heartbeat");
    const t = setInterval(() => play("heartbeat"), 1100);
    return () => clearInterval(t);
  }, [calm]);
  const lead = top[0];
  const chasing = lead
    ? top
        .filter((r) => r.score < lead.score && lead.score - r.score <= most)
        .slice(-3)
        .reverse()
    : [];
  return (
    <div className="fe-stakes">
      <p className="fe-marquee">
        <span>★ DOUBLE TROUBLE ★ POINTS ×2 ★ WAGERS ★ DOUBLE TROUBLE ★ POINTS ×2 ★ WAGERS ★</span>
      </p>
      <h1>One round to go</h1>
      <Leaderboard rows={top.map((r) => ({ ...r, was: r.place, gain: 0 }))} show={6} />
      <div className="fe-chase">
        {chasing.map((r) => (
          <p key={r.seat}>
            <Avatar seat={r.seat} /> {r.name} can still catch {lead.name}: {lead.score - r.score}{" "}
            {lead.score - r.score === 1 ? "point" : "points"} behind, {chips} chips in play
          </p>
        ))}
        <p className="hint">One player can gain up to {most} points in the final.</p>
      </div>
    </div>
  );
}

export function MyStakes({ stakes: { me, top, most } }: { stakes: NonNullable<PlayerView["stakes"]> }) {
  const behind = me && top[0] ? top[0].score - me.score : 0;
  return (
    <div className="center-message">
      <h1>One round to go</h1>
      {me && (
        <p className="mp-lead">
          You're in place {me.place} with {me.score} {me.score === 1 ? "point" : "points"}
          {behind > 0 && `, ${behind} behind first`}.
        </p>
      )}
      <p>The final counts double, and you can bet chips on your vote. Up to {most} points are there to win.</p>
    </div>
  );
}

// ---------- A Perfect Liar ----------

const [W, H] = [240, 84];

/** The fake (red) crossing the truth (yellow) at the target. */
export function Crossing({ fake, truth, x }: { fake: string; truth: string; x: number }) {
  const letter = /[a-z]/i.exec(truth)?.[0] ?? "x";
  const paths = useMemo(() => {
    const xs = Array.from({ length: 41 }, (_, i) => x - 2 + i / 10);
    const [f, t] = [fake, truth].map((s) => {
      const e = mustParse(s, letter);
      // Tenths, so the arithmetic stays exact until it's drawn.
      return xs.map((v) => toNumber(evaluate(e, { n: BigInt(Math.round(v * 10)), d: 10n })));
    });
    const mid = t[20];
    const span = Math.max(1, ...t.map((v) => Math.abs(v - mid)), ...f.slice(10, 31).map((v) => Math.abs(v - mid)));
    const y = (v: number) => Math.max(-H, Math.min(2 * H, H / 2 - ((v - mid) / span) * (H / 2 - 8)));
    const path = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${(i / 40) * W} ${y(v).toFixed(1)}`).join("");
    return [path(f), path(t)];
  }, [fake, truth, x, letter]);
  return (
    <svg
      className="fe-crossing"
      viewBox={`0 0 ${W} ${H + 18}`}
      role="img"
      aria-label={`They cross at ${letter} = ${signed(x)}`}
    >
      <svg width={W} height={H}>
        <path d={paths[1]} className="fe-cross-truth" />
        <path d={paths[0]} className="fe-cross-fake" />
        <circle cx={W / 2} cy={H / 2} r={6} />
      </svg>
      <path d={`M0 ${H}H${W}M${W / 2} ${H - 5}v10`} className="fe-cross-axis" />
      <text x={W / 2} y={H + 15} textAnchor="middle">
        {letter} = {signed(x)}
      </text>
    </svg>
  );
}
