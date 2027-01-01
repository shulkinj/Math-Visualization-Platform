import { useMemo, useState, type ReactNode } from "react";
import { MarkedButton, SpotSteps } from "../../components/practice";
import { HintButton } from "../../components/puzzles";
import type { PracticeProps } from "../../core/practice";
import type { Puzzle } from "./arguments";
import { DominoBoard } from "./DominoBoard";
import { FLAWS, NOT_THIS, type FlawKind } from "./flaws";
import { Grab } from "./Grab";
import { Links } from "./Links";
import { colorsOf, countsIn, squaresOf, total, unluckiest, type Pair } from "./logic";
import type { GrabPuzzle } from "./arguments";
import {
  choicesFor,
  explain,
  flawIn,
  reviewArgument,
  whySays,
  worksOut,
  type BoardProblem,
  type DoneProblem,
  type DoneResponse,
  type PairsProblem,
  type ReviewProblem,
  type Why,
} from "./practice";
import { goalSays, GRAB_STORIES, listColors, PAIR_STORIES } from "./stories";
import { S } from "./strings";

type Practice<P extends DoneProblem = DoneProblem> = PracticeProps<P, DoneResponse>;
const W = S.play;
/** Long steps need longer to read than the usual ones. */
const READ_MS = 4200;

/** One problem from a practice set. */
export function PracticeGame({ practice }: { practice: Practice }) {
  const { problem } = practice;
  if (problem.kind === "review") return <Review practice={practice as Practice<ReviewProblem>} />;
  if (problem.kind === "grab") return <Unlucky practice={practice as Practice<GrabPuzzle>} />;
  if (problem.kind === "pairs") return <PairUp practice={practice as Practice<PairsProblem>} />;
  return <Cover practice={practice as Practice<BoardProblem>} />;
}

function Hints({ practice, hints }: { practice: Practice; hints: readonly string[] }) {
  const [taken, setTaken] = useState(0);
  return (
    <HintButton
      hint={hints[taken] ?? null}
      onTake={() => {
        setTaken(taken + 1);
        practice.useHint();
      }}
    />
  );
}

/** Sending a way that works, or saying there's none and choosing why. */
function Decide({
  practice,
  pairs,
  hints,
  onClear,
  children,
}: {
  practice: Practice<PairsProblem | BoardProblem>;
  pairs: Pair[];
  hints: readonly string[];
  onClear: () => void;
  children?: ReactNode;
}) {
  const { problem } = practice;
  const [asking, setAsking] = useState(false);
  const [tried, setTried] = useState<Why[]>([]);
  /** What was last sent, so the same thing isn't sent twice. */
  const [sent, setSent] = useState<Pair[] | null>(null);
  if (asking)
    return (
      <div className="practice cbd-why">
        <p>{W.because}</p>
        <div className="cbd-choices" role="group" aria-label={W.because}>
          {problem.whys.map((why) => (
            <MarkedButton
              key={why}
              mark={tried.includes(why) ? "wrong" : null}
              moving={why === tried.at(-1)}
              aria-disabled={tried.includes(why)}
              onClick={() => {
                if (tried.includes(why)) return;
                setTried([...tried, why]);
                practice.submit({ cannot: why });
              }}
            >
              {whySays(problem, why)}
            </MarkedButton>
          ))}
        </div>
        <button type="button" onClick={() => setAsking(false)}>
          {W.keepTrying}
        </button>
      </div>
    );
  return (
    <>
      <div className="cbd-row">
        {children}
        <button type="button" disabled={pairs.length === 0} onClick={onClear}>
          {W.clear}
        </button>
      </div>
      <div className="cbd-row">
        <button
          type="button"
          className="primary"
          disabled={pairs.length === 0 || sent === pairs}
          onClick={() => {
            setSent(pairs);
            practice.submit({ pairs });
          }}
        >
          {W.sendWay}
        </button>
        <button type="button" onClick={() => setAsking(true)}>
          {W.cannot}
        </button>
      </div>
      <Hints practice={practice as Practice} hints={hints} />
    </>
  );
}

const toggle = (pairs: Pair[], a: number, b: number): Pair[] => {
  const rest = pairs.filter((p) => !(p.includes(a) && p.includes(b)));
  return rest.length < pairs.length ? rest : [...pairs, [Math.min(a, b), Math.max(a, b)]];
};

function PairUp({ practice }: { practice: Practice<PairsProblem> }) {
  const { problem, over } = practice;
  const w = PAIR_STORIES[problem.story];
  const { wants } = problem;
  const names = w.names.slice(0, wants.length);
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [said, setSaid] = useState("");
  const works = worksOut(problem);
  const join = (a: number, b: number) => {
    const next = toggle(pairs, a, b);
    const over = next.length > pairs.length ? countsIn(wants.length, pairs) : [];
    const full = [a, b].find((x) => over[x] === wants[x]);
    setSaid(full === undefined ? "" : W.full(names[full], wants[full]));
    if (full === undefined) setPairs(next);
  };
  return (
    <div className="cbd-play">
      <Links names={names} wants={wants} pairs={pairs} onPair={join} many={w.many} label={W.pairsAsk} disabled={over} />
      <div className="cbd-side">
        <p className="cbd-question">{W.pairsAsk}</p>
        <p>{w.rule}</p>
        {over ? (
          <p className="pz-said right-tone" role="status">
            {works
              ? `${W.couldBe} ${W.evenOnly}`
              : `${W.cantBe(whySays(problem, "settles"))} ${W.pairsSum(wants.join(" + "), total(wants))}`}
          </p>
        ) : (
          <>
            <p className={said ? "pz-said wrong-tone" : "dim"} role="status">
              {said || W.pairsHow}
            </p>
            <Decide
              practice={practice as Practice<PairsProblem | BoardProblem>}
              pairs={pairs}
              hints={W.hints.pairs}
              onClear={() => setPairs([])}
            />
          </>
        )}
      </div>
    </div>
  );
}

function Cover({ practice }: { practice: Practice<BoardProblem> }) {
  const { problem, over } = practice;
  const [dominoes, setDominoes] = useState<Pair[]>([]);
  const [colors, setColors] = useState(false);
  const [said, setSaid] = useState("");
  const works = worksOut(problem);
  const { light, dark } = colorsOf(problem);
  const left = squaresOf(problem).length - 2 * dominoes.length;
  return (
    <div className="cbd-play">
      <DominoBoard
        board={problem}
        dominoes={dominoes}
        onChange={(d) => {
          setDominoes(d);
          setSaid("");
        }}
        onApart={() => setSaid(S.board.apart)}
        colors={colors || over}
        disabled={over}
      />
      <div className="cbd-side">
        <p className="cbd-question">{W.boardAsk}</p>
        {over ? (
          <p className="pz-said right-tone" role="status">
            {works
              ? `${W.couldBe} ${W.equalOnly}`
              : `${W.cantBe(whySays(problem, "settles"))} ${W.boardCount(light, dark)}`}
          </p>
        ) : (
          <>
            <p>{S.board.how}</p>
            <p className={said ? "pz-said wrong-tone" : "dim"} role="status">
              {said || S.try.going(dominoes.length, left)}
            </p>
            <Decide
              practice={practice as Practice<PairsProblem | BoardProblem>}
              pairs={dominoes}
              hints={W.hints.board}
              onClear={() => setDominoes([])}
            >
              <button type="button" aria-pressed={colors} onClick={() => setColors(!colors)}>
                {colors ? W.noColors : W.colors}
              </button>
            </Decide>
          </>
        )}
      </div>
    </div>
  );
}

function Unlucky({ practice }: { practice: Practice<GrabPuzzle> }) {
  const { problem, over } = practice;
  const { story, counts, goal } = problem;
  const w = GRAB_STORIES[story];
  const [grab, setGrab] = useState(() => counts.map(() => 0));
  const [certain, setCertain] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const worst = unluckiest(counts, goal);
  const want = goalSays(goal);
  return (
    <div className="cbd-play">
      <div className="cbd-stack">
        <Grab
          counts={counts}
          grab={grab}
          onChange={(g) => {
            setGrab(g);
            setSent(false);
          }}
          disabled={over}
          label={W.grabHow}
        />
        <p role="status">{W.grabNow(total(grab), total(grab) === 1 ? w.one : w.many)}</p>
      </div>
      <div className="cbd-side">
        <p className="cbd-question">{W.grabAsk(w.many, want)}</p>
        <p>{W.grabSays(w.many, w.where)}</p>
        {over ? (
          <p className="pz-said right-tone" role="status">
            {W.grabWhy(listColors(worst), total(worst), want)}
          </p>
        ) : (
          <>
            <p>{W.grabHow}</p>
            <p id="cbd-certain">{W.certain}</p>
            <div className="cbd-row" role="group" aria-labelledby="cbd-certain">
              {choicesFor(problem).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={certain === n}
                  onClick={() => {
                    setCertain(n);
                    setSent(false);
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="cbd-row">
              <button
                type="button"
                className="primary"
                disabled={certain === null || total(grab) === 0 || sent}
                onClick={() => {
                  setSent(true);
                  practice.submit({ grab, certain: certain! });
                }}
              >
                {W.send}
              </button>
              <Hints practice={practice as Practice} hints={W.hints.grab} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** What the classmate starts from. */
function givenIn(about: Puzzle): string {
  if (about.kind === "board") return W.givenBoard(about.rows, about.cols, about.cut.length);
  if (about.kind === "grab") return W.givenGrab(GRAB_STORIES[about.story].place, listColors(about.counts));
  return W.givenPairs(about.wants.length, PAIR_STORIES[about.story].all);
}

/** What a classmate's argument is about, with everything needed to judge it. */
function Picture({ about }: { about: Puzzle }) {
  if (about.kind === "board") return <DominoBoard board={about} dominoes={[]} colors room={0.24} />;
  if (about.kind === "grab") {
    const w = GRAB_STORIES[about.story];
    return (
      <>
        <Grab counts={about.counts} grab={[]} label={listColors(about.counts)} />
        <p className="dim">{W.grabSays(w.many, w.where)}</p>
      </>
    );
  }
  const w = PAIR_STORIES[about.story];
  const names = w.names.slice(0, about.wants.length);
  const label = names.map((n, i) => `${n} needs ${about.wants[i]}`).join(", ");
  return (
    <>
      <Links names={names} wants={about.wants} pairs={[]} many={w.many} label={label} small />
      <p className="dim">{w.rule}</p>
    </>
  );
}

function Review({ practice }: { practice: Practice<ReviewProblem> }) {
  const { problem, over } = practice;
  const { claim, lines, flaws } = useMemo(() => reviewArgument(problem), [problem]);
  const { step, reason } = useMemo(() => flawIn(problem), [problem]);
  const { why, fix } = useMemo(() => explain(problem), [problem]);
  return (
    <div className="pz-spot spot-beside cbd-spot">
      <SpotSteps
        over={over}
        start={givenIn(problem.about)}
        steps={problem.lines.map((id) => {
          const line = lines.find((l) => id === l.id || id.startsWith(`${l.id}.`))!;
          const flaw = flaws.find((f) => f.id === id);
          return {
            said: (
              <span className="cbd-step">
                <span>{flaw?.says ?? line.says}</span>
                <small>{flaw?.because ?? line.because}</small>
              </span>
            ),
            result: null,
          };
        })}
        wrongStep={step}
        reason={reason}
        reasons={problem.reasons.map((key) => ({ key, ...FLAWS[key] }))}
        notThis={(key) => NOT_THIS[key as FlawKind]}
        explain={
          <>
            <p>{why}</p>
            <p>{fix}</p>
          </>
        }
        keepScene
        stepMs={READ_MS}
        onAnswer={(at, key, right) =>
          practice.submit({ spotted: { step: at, reason: key as FlawKind } }, { hold: right })
        }
        onCheered={practice.showResult}
        scene={() => (
          <>
            <p className="dim">{W.classmate}</p>
            <p className="cbd-claim">{claim}</p>
            <Picture about={problem.about} />
          </>
        )}
      />
    </div>
  );
}
