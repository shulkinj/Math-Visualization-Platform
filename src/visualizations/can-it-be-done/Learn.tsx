import { useState } from "react";
import { Reason } from "../../components/learn/Reason";
import { ProofBuilder } from "../../components/proofs/ProofBuilder";
import { Walkthrough } from "../../components/puzzles";
import { emptyPlacing, firstLoose, isFull, type Placing } from "../../core/proofs";
import { DominoBoard } from "./DominoBoard";
import { Grab } from "./Grab";
import { Links } from "./Links";
import {
  colorsOf,
  countsIn,
  coverLoop,
  isDark,
  loopOf,
  meets,
  squaresOf,
  total,
  touch,
  type Board,
  type Pair,
} from "./logic";
import { PAIR_STORIES } from "./stories";
import { BIG, COLOR_WALK, DRAWER, FIVE, HANDS_WALK, REASON_STEPS, S, SMALL, SOCKS_WALK, TRY_WALK } from "./strings";

interface PartProps {
  onDone: () => void;
}

/** The question, with only a picture. A guess comes first. */
export function QuestionPart({ onDone }: PartProps) {
  const W = S.question;
  const [guess, setGuess] = useState<string | null>(null);
  return (
    <>
      <div className="cbd-stack">
        <DominoBoard board={BIG} dominoes={[]} />
      </div>
      <div className="cbd-side">
        <p className="cbd-question">{W.ask}</p>
        <p>{W.says}</p>
        <p>{W.guess}</p>
        <div className="cbd-row" role="group" aria-label={W.guess}>
          {W.guesses.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={g === guess}
              onClick={() => {
                setGuess(g);
                onDone();
              }}
            >
              {g}
            </button>
          ))}
        </div>
        <p role="status">{guess && W.kept}</p>
      </div>
    </>
  );
}

const canPlaceMore = (board: Board, dominoes: readonly Pair[]) => {
  const free = squaresOf(board).filter((s) => !dominoes.some((d) => d.includes(s)));
  return free.some((a) => free.some((b) => touch(board.cols, a, b)));
};

export function TryPart({ onDone }: PartProps) {
  const W = S.try;
  const [size, setSize] = useState<keyof typeof SMALL>("4");
  const [dominoes, setDominoes] = useState<Pair[]>([]);
  const [apart, setApart] = useState(false);
  /** They've been stuck at least once, or stopped trying. */
  const [tried, setTried] = useState(false);
  const board = SMALL[size];
  const left = squaresOf(board).length - 2 * dominoes.length;
  const stuck = dominoes.length > 0 && !canPlaceMore(board, dominoes);
  const set = (d: Pair[]) => {
    setDominoes(d);
    setApart(false);
    if (d.length && !canPlaceMore(board, d)) setTried(true);
  };
  return (
    <>
      <div className="cbd-stack">
        <DominoBoard key={size} board={board} dominoes={dominoes} onChange={set} onApart={() => setApart(true)} />
        <p role="status" className="cbd-under">
          {apart ? S.board.apart : stuck ? W.stuck(left) : W.going(dominoes.length, left)}
        </p>
        <div className="cbd-row center">
          {(["4", "6"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === size}
              onClick={() => {
                setSize(s);
                setDominoes([]);
                setApart(false);
              }}
            >
              {W.sizes[s]}
            </button>
          ))}
          <button type="button" disabled={!dominoes.length} onClick={() => set([])}>
            {W.clear}
          </button>
        </div>
      </div>
      <div className="cbd-side">
        <p className="cbd-question">{W.ask}</p>
        <p>{S.board.how}</p>
        {tried ? (
          <Walkthrough steps={TRY_WALK} onSolved={(step) => step !== null && onDone()} />
        ) : (
          <>
            <p className="dim">{W.questions}</p>
            <button type="button" onClick={() => setTried(true)}>
              {W.quit}
            </button>
          </>
        )}
      </div>
    </>
  );
}

export function ColorPart({ onDone }: PartProps) {
  const W = S.color;
  const board = SMALL["6"];
  const [dominoes, setDominoes] = useState<Pair[]>([]);
  const all = colorsOf(board);
  const covered = colorsOf(board, dominoes.flat());
  return (
    <>
      <div className="cbd-stack">
        <DominoBoard board={board} dominoes={dominoes} onChange={setDominoes} colors room={0.36} />
        <table className="cbd-table">
          <thead>
            <tr>
              <td />
              <th scope="col">{W.covered}</th>
              <th scope="col">{W.left}</th>
            </tr>
          </thead>
          <tbody>
            {(["light", "dark"] as const).map((c) => (
              <tr key={c}>
                <th scope="row">
                  <span className={`cbd-key ${c}`} aria-hidden="true">
                    <i />
                  </span>
                  {W[c]}
                </th>
                <td>{covered[c]}</td>
                <td>{all[c] - covered[c]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cbd-side">
        <p className="cbd-question">{W.ask}</p>
        <p>{W.says}</p>
        <Walkthrough
          steps={COLOR_WALK}
          onSolved={(step) => step === COLOR_WALK.length - 1 && onDone()}
          picture={(step) =>
            step === COLOR_WALK.length - 1 && (
              <div className="cbd-big">
                <DominoBoard board={BIG} dominoes={[]} colors room={0.1} />
                <p className="dim">{W.big}</p>
              </div>
            )
          }
        />
      </div>
    </>
  );
}

/** Where each card starts. It isn't an order that works. */
const DEALT = [3, 1, 2, 0].map((i) => REASON_STEPS[i]);

export function ReasonPart({ onDone }: PartProps) {
  const W = S.reason;
  const [placing, setPlacing] = useState<Placing>(() => emptyPlacing(DEALT.length));
  const [sent, setSent] = useState(false);
  const full = isFull(placing);
  const loose = full
    ? firstLoose(
        REASON_STEPS,
        placing.map((c) => DEALT[c!].id),
      )
    : null;
  const right = sent && full && loose === null;
  return (
    <div className="cbd-order">
      <p className="cbd-question">{W.ask}</p>
      <p>{W.says}</p>
      <ProofBuilder
        cards={DEALT.map(({ says, because }) => ({ says, because }))}
        placing={placing}
        onChange={(p) => {
          setPlacing(p);
          setSent(false);
        }}
        looseAt={sent && full ? loose : undefined}
        disabled={right}
      />
      <div className="cbd-row">
        {!right && (
          <button
            type="button"
            className="primary"
            disabled={!full || sent}
            onClick={() => {
              setSent(true);
              if (loose === null) onDone();
            }}
          >
            {W.check}
          </button>
        )}
        <div role="status">
          {sent && <p className={`pz-said ${right ? "right-tone" : "wrong-tone"}`}>{right ? W.right : W.wrong}</p>}
        </div>
      </div>
    </div>
  );
}

const SIX = { rows: 6, cols: 6 };

export function AnyPart({ onDone }: PartProps) {
  const W = S.any;
  const [cut, setCut] = useState<number[]>([]);
  /** How much of the reason is showing. */
  const [shown, setShown] = useState(0);
  const board: Board = { ...SIX, cut };
  const both = cut.length === 2;
  const differ = both && isDark(6, cut[0]) !== isDark(6, cut[1]);
  const { light, dark } = colorsOf(board);
  const click = (s: number) => {
    if (cut.includes(s)) setCut(cut.filter((c) => c !== s));
    // After two of the same color, the next click starts again.
    else if (!both) setCut([...cut, s].sort((a, b) => a - b));
    else setCut([s]);
    setShown(0);
  };
  return (
    <>
      <div className="cbd-stack">
        <DominoBoard
          board={board}
          dominoes={shown === W.steps.length ? coverLoop(board) : []}
          onSquare={click}
          loop={shown > 0 ? loopOf(SIX) : undefined}
          colors
        />
      </div>
      <div className="cbd-side">
        <p className="cbd-question">{W.ask}</p>
        <p>{W.says}</p>
        <p role="status">
          {cut.length === 0 ? W.first : cut.length === 1 ? W.second : differ ? W.different : W.same(light, dark)}
        </p>
        {differ && (
          <>
            <p>{W.careful}</p>
            <Reason
              steps={W.steps}
              shown={shown}
              words={S.reasonWords}
              onShow={(n) => {
                setShown(n);
                if (n === W.steps.length) onDone();
              }}
            >
              <p className="cbd-lesson">{W.lesson}</p>
            </Reason>
            <button
              type="button"
              onClick={() => {
                setCut([]);
                setShown(0);
              }}
            >
              {W.again}
            </button>
          </>
        )}
      </div>
    </>
  );
}

export function HandsPart({ onDone }: PartProps) {
  const W = S.hands;
  const { names, many } = PAIR_STORIES.hands;
  const five = names.slice(0, FIVE.length);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [four, setFour] = useState(false);
  const [solved, setSolved] = useState(false);
  const [said, setSaid] = useState("");
  const wants = FIVE.map((w, i) => (four && i === 0 ? w + 1 : w));
  const has = countsIn(five.length, pairs);
  const done = has.every((n, i) => n === wants[i]);
  const join = (a: number, b: number) => {
    const rest = pairs.filter((p) => !(p.includes(a) && p.includes(b)));
    const full = rest.length === pairs.length ? [a, b].find((x) => has[x] >= wants[x]) : undefined;
    setSaid(full === undefined ? "" : S.play.full(five[full], wants[full]));
    if (full === undefined) setPairs(rest.length < pairs.length ? rest : [...pairs, [Math.min(a, b), Math.max(a, b)]]);
  };
  return (
    <>
      <div className="cbd-stack">
        <Links names={five} wants={wants} pairs={pairs} onPair={join} many={many} label={W.ask} room={0.66} />
        <p role="status" className="cbd-under">
          {done ? W.did : `${said} ${W.total(total(has))}`}
        </p>
        <button type="button" disabled={!pairs.length} onClick={() => setPairs([])}>
          {W.clear}
        </button>
      </div>
      <div className="cbd-side">
        <p className="cbd-question">{W.ask}</p>
        <p>{W.says}</p>
        <Walkthrough
          steps={HANDS_WALK}
          onSolved={(step) => {
            if (step !== HANDS_WALK.length - 1) return;
            setSolved(true);
            onDone();
          }}
        />
        {solved && (
          <>
            <button
              type="button"
              onClick={() => {
                setFour(!four);
                setPairs([]);
              }}
            >
              {four ? W.changeBack : W.change}
            </button>
            {four && <p>{W.changed}</p>}
          </>
        )}
      </div>
    </>
  );
}

export function SocksPart({ onDone }: PartProps) {
  const W = S.socks;
  const [grab, setGrab] = useState(() => DRAWER.map(() => 0));
  const n = total(grab);
  const pair = meets({ alike: 2 }, grab);
  return (
    <>
      <div className="cbd-stack">
        <Grab counts={DRAWER} grab={grab} onChange={setGrab} label={W.build} />
        <p role="status" className="cbd-under">
          {n === 0 ? W.build : pair ? W.pair : n < DRAWER.length ? W.more(n) : W.most}
        </p>
      </div>
      <div className="cbd-side">
        <p className="cbd-question">{W.ask}</p>
        <p>{W.says}</p>
        <Walkthrough steps={SOCKS_WALK} onSolved={(step) => step === SOCKS_WALK.length - 1 && onDone()} />
      </div>
    </>
  );
}
