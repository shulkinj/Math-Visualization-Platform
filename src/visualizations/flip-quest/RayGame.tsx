import { useState, type ReactNode } from "react";
import { opTex } from "../../components/numberline";
import { Tex } from "../../components/Tex";
import {
  applyOp,
  applyToLinear,
  isIsolated,
  linearTex,
  nextMove,
  toTex,
  type Linear,
  type Move,
  type Ray,
  type RayProblem,
} from "../../core/numberline";
import { S } from "./strings";
import { Line, Moving, Status, Stepper, whyText, type Common } from "./ui";

/** Wider than usual: one of the problems starts at 16. */
export const RAY_SPAN = 18;

interface Step {
  /** The left side, as TeX. */
  label: string;
  expr: Linear;
  ray: Ray;
  /** The move that led here. */
  move: Move | null;
}
type MoveName = keyof typeof S.ray.moves;
const MOVES: MoveName[] = ["add", "subtract", "multiply", "divide"];
const toMove = (name: MoveName, n: number): Move =>
  name === "add" ? { op: "add", k: n } : name === "subtract" ? { op: "add", k: n === 0 ? 0 : -n } : { op: name, k: n };

/** Solve an inequality by moving the whole line, ray and all. */
export function RayGame({ problem, common, after }: { problem: RayProblem; common: Common; after: ReactNode }) {
  const [steps, setSteps] = useState<Step[]>([
    { label: problem.label, expr: problem.expr, ray: problem.ray, move: null },
  ]);
  const [n, setN] = useState(1);
  const [note, setNote] = useState<string | null>(null);
  /** Counts moves, so each one animates; 0 means nothing should move (at the start, or after undo). */
  const [played, setPlayed] = useState(0);

  const now = steps[steps.length - 1];
  const prev = steps[steps.length - 2];
  const move = played > 0 && prev ? now.move : null;
  const done = isIsolated(now.expr);

  const play = (m: Move) => {
    setNote(null);
    if (m.k === 0) return setNote(S.ray.zero[m.op]);
    if (m.op !== "add" && m.k === 1) return setNote(S.ray.one);
    const ray = applyOp(now.ray, m.op, m.k);
    const expr = applyToLinear(now.expr, m);
    if (!ray || !expr) return;
    if (Math.abs(ray.end) > RAY_SPAN - 1) return setNote(S.ray.tooFar);
    setSteps([...steps, { label: linearTex(expr), expr, ray, move: m }]);
    setPlayed(played + 1);
  };
  const back = (to: Step[]) => {
    setSteps(to);
    setNote(null);
    setPlayed(0);
  };
  const hint = () => {
    const m = nextMove(now.expr);
    if (m) setNote(S.ray.hintFor[m.op](m.k));
  };

  return (
    <Moving key={`${played}:${steps.length}`} target={move?.k ?? 0} op={move?.op ?? "add"} fromRest>
      {(shownK, moving) => {
        const shown = moving && prev ? prev : now;
        const solved = done && !moving;
        const why = move && !moving ? whyText({ ...common, money: false }, move.op, move.k) : null;
        const reversed = !!move && prev!.ray.dir !== now.ray.dir;
        // Say what happened once, then get out of the way when a hint or a warning needs the space.
        const said =
          note ??
          (moving
            ? null
            : move
              ? `${solved ? `${S.ray.solved} ` : ""}${reversed ? S.ray.reversed : S.ray.kept}`
              : S.ray.ask);
        return (
          <>
            <div className="fq-chain">
              {steps.slice(0, moving ? -1 : undefined).map((s, i, all) => (
                <span key={i} className={i === all.length - 1 ? "now" : "fq-dim"}>
                  {i > 0 && <Tex className="fq-chain-op">{`\\xrightarrow{\\;${opTex(s.move!.op, s.move!.k)}\\;}`}</Tex>}
                  <Tex>{toTex(s.ray, s.label)}</Tex>
                </span>
              ))}
              {moving && move && <Tex className="fq-chain-op">{`\\xrightarrow{\\;${opTex(move.op, move.k)}\\;}`}</Tex>}
            </div>
            <p className="fq-dim fq-legend">
              {S.ray.lineShows} <Tex>{shown.label}</Tex>
            </p>
            <Line span={RAY_SPAN} op={move?.op ?? "add"} shownK={shownK} ray={move ? prev!.ray : now.ray} />
            <Status tone={solved && !note ? "good" : "plain"}>
              {said}
              {why && !note && <span className="fq-why">{why}</span>}
            </Status>
            {solved ? (
              <div className="fq-buttons fq-after">{after}</div>
            ) : (
              <>
                <div className="fq-buttons">
                  {MOVES.map((name) => (
                    <button key={name} disabled={moving} onClick={() => play(toMove(name, n))}>
                      {S.ray.moves[name]} {String(n).replace("-", "−")}
                    </button>
                  ))}
                  <Stepper label={S.ray.number} value={n} min={-9} max={9} onChange={setN} disabled={moving} />
                </div>
                <div className="fq-buttons">
                  <button disabled={moving || steps.length < 2} onClick={() => back(steps.slice(0, -1))}>
                    {S.ray.undo}
                  </button>
                  <button disabled={moving || steps.length < 2} onClick={() => back(steps.slice(0, 1))}>
                    {S.ray.restart}
                  </button>
                  <button disabled={moving} onClick={hint}>
                    {S.ray.hint}
                  </button>
                </div>
              </>
            )}
          </>
        );
      }}
    </Moving>
  );
}
