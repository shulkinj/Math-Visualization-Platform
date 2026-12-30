import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { gap, givenCount, onto, spotsOn, type Spot, type Step, type XY } from "../../core/constructions";
import { toBoard, toPixels, type Lens } from "./lens";
import { Scene } from "./Scene";
import type { Construction } from "./useConstruction";
import { namesFor } from "./words";
import "./constructions.css";

interface Props {
  construction: Construction;
  /** In pixels. */
  size: readonly [number, number];
  /** Shows at least this far from the middle, each way. */
  reach: number;
  label: string;
  /** The student is pointing to a finished point, instead of using a tool. */
  onPick?: (id: number) => void;
  outline?: readonly number[];
}

/** How near a tap must be, in pixels, and how much nearer than the next one to be sure which was meant. */
const FINGER = { near: 26, sure: 14 };
const MOUSE = { near: 16, sure: 7 };
const SLIP = 8;
/** Taps on a line or circle put a point on it. */
const ON = 12;

const distance = (a: XY, b: XY) => gap(a, b);

/**
 * The paper. Every tool works by choosing points in turn: a tap takes the nearest point or crossing, and asks when two
 * are close. With a keyboard, Tab reaches the board, the arrow keys go from point to point, and Enter chooses.
 */
export function ConstructionBoard({ construction: c, size: [width, height], reach, label, onPick, outline }: Props) {
  const { start, steps, figure, tool } = c;
  const lens: Lens = { width, height, unit: Math.min(width, height) / (2 * reach), middle: [0, 0] };
  const surface = useRef<HTMLDivElement>(null);
  const all = useMemo(() => spotsOn(start, steps), [start, steps]);
  const names = namesFor(start, steps);
  const moving = !onPick && tool === "move";
  const usable = moving ? all.filter((s) => s.kind === "point" && c.canMove(s.id)) : all;
  const spots = usable.filter(({ at }) => {
    const [x, y] = toPixels(lens, at);
    return x >= 0 && y >= 0 && x <= width && y <= height;
  });

  /** Close together, so the student is being asked which one. */
  const [asked, setAsked] = useState<Spot[] | null>(null);
  const [over, setOver] = useState<Spot | null>(null);
  const [focus, setFocus] = useState(0);
  const press = useRef<{ x: number; y: number; id: number | null; dragging: boolean } | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const here = Math.min(focus, spots.length - 1);

  /** Chooses a point or crossing with the tool in hand. A crossing becomes a point first. */
  const choose = (spot: Spot) => {
    setAsked(null);
    setOver(null);
    const more: Step[] = spot.kind === "point" ? [] : [{ make: "cross", of: spot.of, which: spot.which }];
    const id = spot.kind === "point" ? spot.id : c.count;
    const add = (...last: Step[]) => more.length + last.length > 0 && c.add(...more, ...last);
    if (onPick) {
      add();
      onPick(id);
    } else if (tool === "move") c.setChosen(c.chosen === id ? null : id);
    else if (tool === "point") add();
    else if (tool === "compass" && c.width) add({ make: "circle", center: id, width: c.width });
    else if (c.chosen === null) {
      add();
      c.setChosen(id);
    } else if (c.chosen === id) c.setChosen(null);
    else if (tool === "line") {
      add({ make: "line", through: [c.chosen, id] });
      c.setChosen(null);
    } else {
      add();
      c.setWidth([c.chosen, id]);
      c.setChosen(null);
    }
  };

  const spotFrom = (e: PointerEvent): XY => {
    const box = surface.current!.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  /** The spots a tap could mean, nearest first. */
  const near = (at: XY, kind: string): Spot[] => {
    const { near, sure } = kind === "mouse" ? MOUSE : FINGER;
    const found = spots
      .map((spot) => ({ spot, far: distance(toPixels(lens, spot.at), at) }))
      .filter(({ far }) => far <= near)
      .sort((a, b) => a.far - b.far);
    return found.filter(({ far }) => far - found[0].far < sure).map(({ spot }) => spot);
  };

  const tap = (at: XY, kind: string) => {
    const found = near(at, kind);
    if (found.length > 1) return setAsked(found);
    if (found.length === 1) return choose(found[0]);
    setAsked(null);
    const place = toBoard(lens, at);
    if (moving && c.chosen !== null) {
      c.move(c.chosen, place);
      c.setChosen(null);
    }
    if (onPick || tool !== "point") return;
    const on = figure
      .map((thing, id) => ({ id, to: thing && onto(thing, place) }))
      .flatMap(({ id, to }) => (to ? [{ id, to, far: distance(to, place) * lens.unit }] : []))
      .sort((a, b) => a.far - b.far)[0];
    c.add(on && on.far <= ON ? { make: "on", of: on.id, at: on.to } : { make: "free", at: place });
  };

  const inside = ([x, y]: XY): XY => [Math.max(12, Math.min(width - 12, x)), Math.max(12, Math.min(height - 12, y))];
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    setOver(null);
    const at = spotFrom(e);
    const spot = moving ? near(at, e.pointerType)[0] : undefined;
    press.current = { x: at[0], y: at[1], id: spot?.kind === "point" ? spot.id : null, dragging: false };
    if (moving) surface.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const at = spotFrom(e);
    const p = press.current;
    if (!p) {
      if (e.pointerType === "mouse") setOver(near(at, "mouse")[0] ?? null);
      return;
    }
    if (p.id === null || (!p.dragging && distance(at, [p.x, p.y]) < SLIP)) return;
    if (!p.dragging) c.hold();
    p.dragging = true;
    c.move(p.id, toBoard(lens, inside(at)), true);
  };
  const up = (e: PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p || p.dragging) return;
    const at = spotFrom(e);
    if (distance(at, [p.x, p.y]) < SLIP) tap(at, e.pointerType);
  };

  const ARROWS: Record<string, XY> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const key = (e: KeyboardEvent, spot: Spot) => {
    if (e.key === "Escape") {
      c.setChosen(null);
      setAsked(null);
    }
    const way = ARROWS[e.key];
    if (!way) return;
    e.preventDefault();
    const from = toPixels(lens, spot.at);
    if (moving && spot.kind === "point" && c.chosen === spot.id) {
      const step = e.shiftKey ? 2 : 10;
      return c.move(spot.id, toBoard(lens, inside([from[0] + way[0] * step, from[1] + way[1] * step])));
    }
    // The nearest one that way, counting distance to the side double.
    let best = -1;
    let least = Infinity;
    spots.forEach((s, i) => {
      const [x, y] = toPixels(lens, s.at);
      const [dx, dy] = [x - from[0], y - from[1]];
      const ahead = dx * way[0] + dy * way[1];
      const aside = Math.abs(dx * way[1]) + Math.abs(dy * way[0]);
      if (ahead > 1 && ahead + 2 * aside < least) [best, least] = [i, ahead + 2 * aside];
    });
    if (best < 0) return;
    setFocus(best);
    buttons.current[best]?.focus();
  };

  /** Without a pointer: a new point in the emptiest part of the board, to be moved with the arrow keys. */
  const placeOne = () => {
    let best: XY = [0, 0];
    let most = -1;
    for (let x = -0.7; x <= 0.7; x += 0.2)
      for (let y = -0.7; y <= 0.7; y += 0.2) {
        const at: XY = [x * reach, y * reach];
        const room = Math.min(...spots.map((s) => distance(s.at, at)));
        if (room > most) [best, most] = [at, room];
      }
    c.add({ make: "free", at: best });
    c.setTool("move");
    c.setChosen(c.count);
  };

  const showing = asked ? null : over;
  const waiting = c.chosen !== null && figure[c.chosen]?.kind === "point" ? figure[c.chosen] : null;
  const preview = !onPick && showing && waiting?.kind === "point" ? [waiting.at, showing.at] : null;
  const compass = c.width?.map((id) => figure[id]);
  const wide =
    compass?.[0]?.kind === "point" && compass[1]?.kind === "point" ? distance(compass[0].at, compass[1].at) : null;
  return (
    <div className="ruler-wrap" style={{ width }}>
      <div
        ref={surface}
        className={`ruler-board${moving ? " moving" : ""}`}
        style={{ width, height }}
        role="group"
        aria-label={label}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => (press.current = null)}
        onPointerLeave={() => setOver(null)}
      >
        <svg width={width} height={height} aria-hidden="true">
          <Scene
            lens={lens}
            start={start}
            steps={steps}
            figure={figure}
            width={!onPick && tool === "compass" ? c.width : null}
            outline={outline}
          />
          {!moving &&
            spots.map((s) => {
              if (s.kind === "point") return null;
              const [x, y] = toPixels(lens, s.at);
              return (
                <circle key={`${s.of}:${JSON.stringify(s.which)}`} className="ruler-crossing" cx={x} cy={y} r={4.5} />
              );
            })}
          {preview && tool !== "move" && <Preview lens={lens} from={preview[0]} to={preview[1]} />}
          {showing && !onPick && tool === "compass" && wide !== null && (
            <circle
              className="ruler-preview"
              cx={toPixels(lens, showing.at)[0]}
              cy={toPixels(lens, showing.at)[1]}
              r={wide * lens.unit}
            />
          )}
          {showing && <Around at={toPixels(lens, showing.at)} className="ruler-over" />}
          {waiting?.kind === "point" && <Around at={toPixels(lens, waiting.at)} className="ruler-chosen" />}
          {asked?.map((s, i) => (
            <Around key={i} at={toPixels(lens, s.at)} className={s === over ? "ruler-chosen" : "ruler-over"} />
          ))}
        </svg>
        {spots.map((s, i) => {
          const [x, y] = toPixels(lens, s.at);
          return (
            <button
              key={s.kind === "point" ? `p${s.id}` : `${s.of}:${JSON.stringify(s.which)}`}
              ref={(el) => void (buttons.current[i] = el)}
              type="button"
              className="ruler-spot"
              tabIndex={i === here ? 0 : -1}
              aria-pressed={s.kind === "point" && c.chosen === s.id}
              style={{ left: x, top: y }}
              onFocus={() => setFocus(i)}
              onKeyDown={(e) => key(e, s)}
              aria-label={names.spot(s, all)}
              onClick={() => choose(s)}
            />
          );
        })}
      </div>
      {asked && (
        <Which
          spots={asked}
          lens={lens}
          construction={c}
          say={(s) => names.spot(s, all)}
          onOver={setOver}
          onChoose={choose}
          onCancel={() => {
            setAsked(null);
            setOver(null);
          }}
        />
      )}
      {!onPick && tool === "point" && !asked && (
        <button type="button" className="ruler-place" onClick={placeOne}>
          Put a point in an empty place
        </button>
      )}
    </div>
  );
}

const Around = ({ at: [cx, cy], className }: { at: XY; className: string }) => (
  <circle className={className} cx={cx} cy={cy} r={14} />
);
function Preview({ lens, from, to }: { lens: Lens; from: XY; to: XY }) {
  const [[x1, y1], [x2, y2]] = [toPixels(lens, from), toPixels(lens, to)];
  return <line className="ruler-preview" x1={x1} y1={y1} x2={x2} y2={y2} />;
}

const CLOSE_UP = 132;
/** For places too close together to tell apart: a closer look, with a number on each, and a button for each. */
function Which({
  spots,
  lens,
  construction: { start, steps, figure },
  say,
  onOver,
  onChoose,
  onCancel,
}: {
  spots: Spot[];
  lens: Lens;
  construction: Construction;
  say: (s: Spot) => string;
  onOver: (s: Spot | null) => void;
  onChoose: (s: Spot) => void;
  onCancel: () => void;
}) {
  const middle: XY = [0, 1].map((k) => spots.reduce((sum, s) => sum + s.at[k], 0) / spots.length) as unknown as XY;
  const spread = Math.max(...spots.map((s) => distance(s.at, middle)), 1e-6);
  const close: Lens = {
    width: CLOSE_UP,
    height: CLOSE_UP,
    unit: Math.min(lens.unit * 40, (CLOSE_UP * 0.3) / spread),
    middle,
  };
  return (
    <div
      className="ruler-which"
      role="group"
      aria-label="Which one?"
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
    >
      <svg width={CLOSE_UP} height={CLOSE_UP} aria-hidden="true">
        <Scene lens={close} start={start} steps={steps} figure={figure} />
        {spots.map((s, i) => {
          const [x, y] = toPixels(close, s.at);
          return (
            <g key={i} className="ruler-number">
              <circle cx={x} cy={y} r={11} />
              <text x={x} y={y + 5}>
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
      <div>
        <p>These are close together. Which one?</p>
        {spots.map((s, i) => (
          <button
            key={i}
            type="button"
            autoFocus={i === 0}
            onPointerEnter={() => onOver(s)}
            onFocus={() => onOver(s)}
            onClick={() => onChoose(s)}
          >
            {i + 1}. {say(s)}
          </button>
        ))}
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The steps so far, in words. */
export function StepList({ construction: { start, steps } }: { construction: Construction }) {
  const names = namesFor(start, steps);
  if (steps.length === 0) return null;
  return (
    <ol className="ruler-steps" aria-label="Steps so far">
      {steps.map((step, i) => (
        <li key={i}>{names.step(step, givenCount(start) + i)}</li>
      ))}
    </ol>
  );
}
