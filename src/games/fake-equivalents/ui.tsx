/** Pieces both screens share. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Avatar, flyFrom, play, useFx } from "../../components/fx";
import { Tex } from "../../components/Tex";
import { mustParse, render, renderMarked } from "../../core/math/expr";
import { nodeAt } from "./disguise";
import type { Beat, Who } from "./reveal";
import { ChipsSpot, Crossing } from "./Twists";
import type { CardView, PlayerView } from "./views";

/** "Ava & Ben, Brave Otter and Calm Fox" */
export const listNames = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

export const signed = (x: number) => `${x < 0 ? "−" : ""}${Math.abs(x)}`;
export const letterOf = (i: number) => String.fromCharCode(65 + i);
/** For CSS: when something starts (seconds) and its place in a sequence. */
export const at = (seconds: number, i = 0) => ({ "--at": `${seconds}s`, "--i": i }) as CSSProperties;

const letterIn = (text: string) => /[a-z]/i.exec(text)?.[0] ?? "x";
export const texOf = (text: string) => render(mustParse(text, letterIn(text))).tex;

/** With one symbol in red: the part at `path` that was tampered with. */
function markedTex(text: string, path: string) {
  const e = mustParse(text, letterIn(text));
  return renderMarked(e, nodeAt(e, path)).tex;
}

/** An expression in the game's one style. */
export function Expression({
  text,
  path = null,
  className,
}: {
  text: string;
  path?: string | null;
  className?: string;
}) {
  const tex = useMemo(() => (path === null ? texOf(text) : markedTex(text, path)), [text, path]);
  return (
    <span className={className} role="math" aria-label={text}>
      <Tex>{tex}</Tex>
    </span>
  );
}

/** The expression, with each symbol flying in from the edges and snapping into place. */
export function Assembling({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const { calm } = useFx();
  useLayoutEffect(() => {
    if (calm || !box.current) return;
    const symbols = [...box.current.querySelectorAll<HTMLElement>(".katex-html *")].filter(
      (el) => !el.childElementCount && el.textContent?.trim() && el.textContent !== "\u200b",
    );
    const running = symbols.map((el, i) => {
      el.style.display = "inline-block";
      const a = i * 2.4; // round and round, so neighbors come from different sides
      const from = `translate(${Math.cos(a) * 60}vw, ${Math.sin(a) * 45}vh) rotate(${i % 2 ? 200 : -200}deg) scale(2.4)`;
      return el.animate(
        [
          { transform: from, opacity: 0 },
          { opacity: 1, offset: 0.4 },
          { transform: "none", opacity: 1 },
        ],
        {
          duration: 850,
          delay: 150 + i * 110,
          easing: "cubic-bezier(.2, 1.45, .35, 1)",
          fill: "backwards",
        },
      );
    });
    const ticks = symbols.map((_, i) => setTimeout(() => play("pop", i), 700 + i * 110));
    return () => {
      running.forEach((r) => r.cancel());
      ticks.forEach(clearTimeout);
    };
  }, [text, calm]);
  return (
    <div ref={box} className="fe-assembling">
      <Expression text={text} />
      <span className="fe-sweep" aria-hidden="true" />
    </div>
  );
}

/** Two arcs: how many are done (thick) and the time left (thin). */
export function Rings({
  done: [n, of],
  limitMs,
  remaining,
}: {
  done: readonly [number, number];
  limitMs: number;
  remaining?: () => number | null;
}) {
  const [left, setLeft] = useState(1);
  const latest = useRef(remaining);
  useEffect(() => {
    latest.current = remaining;
  });
  useEffect(() => {
    const read = () => setLeft(Math.min(1, (latest.current?.() ?? limitMs) / limitMs));
    read();
    const t = setInterval(read, 500);
    return () => clearInterval(t);
  }, [limitMs]);
  const arc = (r: number, part: number, className: string) => (
    <circle className={className} r={r} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - part} />
  );
  return (
    <svg className="fe-rings" viewBox="-50 -50 100 100" role="img" aria-label={`${n} of ${of} are done`}>
      <circle r={38} className="fe-ring-back" />
      <g transform="rotate(-90)">
        {arc(38, of ? n / of : 0, "fe-ring-done")}
        {arc(46, left, "fe-ring-time")}
      </g>
      <text textAnchor="middle" dominantBaseline="central" fontSize={24}>
        {n}/{of}
      </text>
    </svg>
  );
}

/** Face-down cards dealt along an arc, then shuffled so nobody can follow one. */
export function Dealing({ count }: { count: number }) {
  useEffect(() => {
    const ts = Array.from({ length: count }, (_, i) => setTimeout(() => play("whoosh"), 150 + i * 130));
    ts.push(setTimeout(() => play("thud"), 2300));
    return () => ts.forEach(clearTimeout);
  }, [count]);
  return (
    <div className="fe-deal" role="img" aria-label={`Shuffling ${count} cards`}>
      {Array.from({ length: count }, (_, i) => {
        const spot = i - (count - 1) / 2;
        const swap = count - 1 - 2 * i; // everyone trades places with the card opposite
        const style = { "--i": i, "--spot": spot, "--sag": (spot * spot) / count, "--swap": swap } as CSSProperties;
        return (
          <div key={i} className="fe-deal-card" style={style}>
            <div className="fe-back">≟</div>
          </div>
        );
      })}
    </div>
  );
}

/** Long expressions get smaller type, so every card stays the same size. */
const sizeFor = (text: string) =>
  text.length > 26 ? "fe-tiny" : text.length > 15 ? "fe-small" : text.length > 9 ? "fe-snug" : "";

/** Shrinks a card's expression until it fits. The class above is a good first guess, but phones differ. */
function useFit(text: string) {
  const letter = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const words = letter.current?.nextElementSibling as HTMLElement | null;
    const card = letter.current?.parentElement;
    if (!words || !card) return;
    let width = 0;
    const fit = () => {
      width = card.clientWidth;
      words.style.fontSize = "";
      const room = width - 16;
      const wide = words.offsetWidth;
      if (room > 0 && wide > room)
        words.style.fontSize = `${(parseFloat(getComputedStyle(words).fontSize) * room) / wide}px`;
    };
    fit();
    let live = true;
    void document.fonts?.ready.then(() => live && fit());
    if (typeof ResizeObserver === "undefined") return () => void (live = false);
    const watch = new ResizeObserver(() => card.clientWidth !== width && fit());
    watch.observe(card);
    return () => {
      live = false;
      watch.disconnect();
    };
  }, [text]);
  return letter;
}

export function CardFace({
  text,
  index,
  path,
  children,
}: {
  text: string;
  index: number;
  path?: string | null;
  children?: ReactNode;
}) {
  const letter = useFit(text);
  return (
    <>
      <span ref={letter} className="fe-letter">
        {letterOf(index)}
      </span>
      <Expression text={text} path={path} className={`fe-words ${sizeFor(text)}`} />
      {children}
    </>
  );
}

export function Names({ people }: { people: Who[] }) {
  return people.map((p) => (
    <span key={p.seat} className="fe-who">
      <Avatar seat={p.seat} /> {p.name}
    </span>
  ));
}

const COMBO = ["", "", "DOUBLE FOOL", "TRIPLE FOOL", "QUADRUPLE FOOL"];
const listNumbers = (xs: number[]) => xs.map((x) => `x = ${signed(x)}`).join(" and ");

type CardBeat = Extract<Beat, { card: number }>;
const VERDICT = { real: "TRUE", true: "TRUE", fake: "FAKE", lie: "IMPOSTER" } as const;
/** The card everyone was looking for: the true one, or the lie. */
const isGoal = (b: CardBeat) => b.k === "real" || b.k === "lie";

/**
 * The show. A strip of all the cards, and one card at a time in the spotlight. Each beat is a finished picture;
 * the animation only decides how it arrives. `me` marks the viewer's own part.
 */
export function Reveal({
  cards,
  beats,
  prompt,
  me,
  truths,
}: {
  cards: CardView[];
  beats: Beat[];
  prompt: string;
  me?: number;
  truths?: true;
}) {
  const latest = beats.at(-1);
  const shown = new Map(beats.flatMap((b) => ("card" in b ? [[b.card, b] as const] : [])));
  const over = [...shown.values()].some((b) => b.k === "real");
  return (
    <div className={`fe-reveal ${truths ? "fe-truths" : ""}`}>
      <ol className={`fe-strip ${over ? "fe-over" : ""}`}>
        {cards.map((c, i) => {
          const b = shown.get(i);
          return (
            <li
              key={i}
              className={`fe-mini ${b ? `fe-is-${b.k}` : ""} ${latest && "card" in latest && latest.card === i ? "fe-now" : ""}`}
            >
              <CardFace text={c.text} index={i} />
              {b && (
                <span className="fe-verdict">
                  {VERDICT[b.k]} · {b.voters.length} {b.voters.length === 1 ? "vote" : "votes"}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="fe-spot">
        {latest?.k === "drum" && <Drumroll />}
        {latest?.k === "chips" && <ChipsSpot beat={latest} me={me} />}
        {latest && "card" in latest && (
          <Spotlight key={latest.card} beat={latest} text={cards[latest.card].text} prompt={prompt} me={me} />
        )}
      </div>
    </div>
  );
}

function Drumroll() {
  // Cut short if the teacher moves on before the crash.
  useEffect(() => play("drumroll"), []);
  return (
    <p className="fe-drum" role="status">
      Who fooled whom?
    </p>
  );
}

const FIRST_COIN = 1.5;
const EACH_COIN = 0.22;

function Spotlight({ beat, text, prompt, me }: { beat: CardBeat; text: string; prompt: string; me?: number }) {
  const card = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLDivElement>(null);
  const coins = useRef<HTMLUListElement>(null);
  const fx = useFx();
  const real = isGoal(beat);
  const lie = beat.k === "lie";
  const house = "house" in beat && beat.house;
  const authors = "authors" in beat ? beat.authors : [];
  const liars = (beat.k === "fake" && beat.voters.length > 0 && beat.liars) || [];
  const votes = beat.voters.length;
  const landed = FIRST_COIN + votes * EACH_COIN;
  const each = real ? beat.points : votes ? beat.points / votes : 0;

  const verdict = lie ? "glitch" : real ? "fanfare" : house ? "shrug" : beat.k === "true" ? "ding" : "fake";
  const start = useRef({ fx, votes, real, house, verdict, liars: liars.length } as const);
  useLayoutEffect(() => {
    const { fx: f, votes: n, real: isReal, house: isHouse, verdict: sound, liars: perfect } = start.current;
    const flights: Animation[] = [];
    const from = tray.current?.getBoundingClientRect();
    if (!f.calm && from)
      for (const [i, li] of [...(coins.current?.children ?? [])].entries())
        flights.push(flyFrom(li, from, { delay: (FIRST_COIN + i * EACH_COIN) * 1000 }));
    const later = (s: number, what: () => void) => setTimeout(what, s * 1000);
    const timers = [
      later(0.1, () => play("whoosh")),
      later(0.6, () => play(sound)),
      ...Array.from({ length: n }, (_, i) => later(FIRST_COIN + i * EACH_COIN + 0.55, () => play("coin", i))),
    ];
    if (isReal) timers.push(later(0.6, () => f.burst(card.current, { count: 40, speed: 460 })));
    else if (n && !isHouse)
      timers.push(
        later(FIRST_COIN + n * EACH_COIN + 0.5, () => {
          play("rimshot");
          f.burst(card.current, { count: Math.min(44, 8 + n * 9), colors: "party", speed: 240 + n * 45 });
        }),
      );
    if (perfect)
      timers.push(
        later(FIRST_COIN + n * EACH_COIN + 1.1, () => {
          play("liar");
          f.burst(card.current, { count: 30, speed: 380 });
        }),
      );
    return () => {
      timers.forEach(clearTimeout);
      flights.forEach((a) => a.cancel());
    };
  }, []);

  return (
    <div
      className={`fe-focus ${lie ? "fe-lie" : beat.k === "true" ? "fe-honest" : real ? "fe-true" : house ? "fe-house" : "fe-fake"}`}
    >
      <div className="fe-focus-main">
        <div ref={card} className="fe-card fe-big">
          <CardFace text={text} index={beat.card} path={lie ? beat.edit.path : null} />
          <span className="fe-stamp" style={at(0.6)}>
            {VERDICT[beat.k]}
          </span>
        </div>
        <div className="fe-story">
          <p className="fe-by" style={at(0.95)}>
            {lie ? (
              <>It started out true. One change: {beat.edit.say}.</>
            ) : real ? (
              "This one is always equal."
            ) : house ? (
              beat.k === "true" ? (
                "Always equal. The game wrote this one."
              ) : (
                "A classic mistake nobody here wrote."
              )
            ) : (
              <>
                written by <Names people={authors} />
                {me !== undefined && authors.some((a) => a.seat === me) && <strong> That's you!</strong>}
              </>
            )}
          </p>
          {lie && (
            <p className="fe-badge" style={at(1.2)}>
              Before: <Expression text={beat.edit.was} />
            </p>
          )}
          {authors.length > 1 && (
            <p className="fe-badge" style={at(1.2)}>
              🧠 Great minds fool alike
            </p>
          )}
          <ul
            ref={coins}
            className="fe-coins"
            aria-label={lie ? "Found the imposter" : real ? "Found the truth" : "Fooled"}
          >
            {beat.voters.map((v, i) => (
              <li key={v.seat} className={v.seat === me ? "fe-me" : ""}>
                <Avatar seat={v.seat} />
                <span>{v.name}</span>
                {each > 0 && (
                  <b className="fe-float" style={at(FIRST_COIN + i * EACH_COIN + 0.55)}>
                    {real ? `+${each}` : `FOOLED +${each}`}
                  </b>
                )}
              </li>
            ))}
            {votes === 0 && (
              <li className="hint">
                {real ? "Nobody found it!" : beat.k === "true" ? "Nobody accused it." : "Nobody fell for it."}
              </li>
            )}
          </ul>
          {!real && !house && votes > 1 && (
            <p className="fe-combo" style={at(landed + 0.5)}>
              {COMBO[votes] ?? `${votes}× FOOL`}
            </p>
          )}
        </div>
      </div>
      {beat.k === "fake" && liars.length > 0 && (
        <div className="fe-perfect" style={at(landed + 0.6)}>
          <strong>PERFECT LIAR</strong>
          <span>
            {listNames(liars.map((l) => l.name))} hit the target: +{beat.extra} more{liars.length > 1 && " each"}
          </span>
          <Crossing fake={text} truth={prompt} x={liars[0].x} />
        </div>
      )}
      {beat.k === "fake" && beat.agree.length > 0 && (
        <p className="fe-badge" style={at(landed + 0.6)}>
          🦊 Sneaky: it matches the truth at {listNumbers(beat.agree)}
        </p>
      )}
      {beat.k === "fake" && beat.mistake && (
        <p className="fe-ribbon" style={at(landed + 0.8)}>
          <strong>Classic mistake: {beat.mistake.label}.</strong> {beat.mistake.why}
        </p>
      )}
      <div ref={tray} className="fe-tray" aria-hidden="true">
        🗳️
      </div>
    </div>
  );
}

/** A number that counts up to its value. */
export function CountUp({ from, to, delay = 700 }: { from: number; to: number; delay?: number }) {
  const { calm } = useFx();
  const [shown, setShown] = useState(from);
  useEffect(() => {
    if (calm || from === to) return;
    let frame = 0;
    const begin = performance.now() + delay;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - begin) / 700));
      setShown(Math.round(from + (to - from) * t));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to, delay, calm]);
  return calm ? to : shown;
}

export const questionFor = (v: Pick<PlayerView, "truths">) =>
  v.truths ? "Write something EQUAL to this that LOOKS different." : "Write a FAKE that LOOKS equal to this but isn't.";

/** Above the cards while voting. */
export function Ask({ view }: { view: Pick<PlayerView, "truths" | "prompt"> }) {
  return (
    <div className="fe-ask">
      {view.truths ? "Which card is the IMPOSTER? The others always equal" : "Which one is always equal to"}{" "}
      <Expression text={view.prompt.text} className="fe-prompt" />
    </div>
  );
}

export function Double({ view }: { view: Pick<PlayerView, "double" | "rounds"> }) {
  return view.double && view.rounds > 1 ? (
    <span className="fe-double">
      <span className="fe-long">Double Trouble </span>×2
    </span>
  ) : null;
}
