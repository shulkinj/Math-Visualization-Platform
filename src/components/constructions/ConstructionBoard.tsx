import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import {
  covers,
  gap,
  givenCount,
  namesFor,
  onto,
  placeAt,
  spotsOn,
  turnTo,
  type Arc,
  type Spot,
  type Step,
  type XY,
} from "../../core/constructions";
import { Compass, Needle } from "./Compass";
import { arcPath, toBoard, toPixels, type Lens } from "./lens";
import { Scene } from "./Scene";
import type { Construction } from "./useConstruction";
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
  /** What's been pointed to so far, when there are several to find. */
  picked?: readonly number[];
  outline?: readonly number[];
  /** Anything else to draw, over the figure. */
  extra?: (lens: Lens) => ReactNode;
}

/** How near a tap must be, in pixels, and how much nearer than the next one to be sure which was meant. */
const FINGER = { near: 26, sure: 14 };
const MOUSE = { near: 16, sure: 7 };
const SLIP = 8;
/** Taps on a line or circle put a point on it. */
const ON = 12;
/** Starting this near the pencil, in turns, starts from the pencil. */
const PENCIL = 0.05;
/** A swing this long is the whole circle. */
const AROUND = 0.96;

/** What a press does if it's dragged. */
type Plan =
  | { do: "move"; id: number }
  | { do: "line"; from: Spot[] }
  | { do: "open"; from: Spot[] }
  | { do: "carry" }
  | { do: "swing" };
/** What's being dragged, or shown before it's done. Places are in pixels, and directions in turns. */
type Live =
  | { do: "line" | "open"; from: XY; to: XY }
  | { do: "carry"; to: XY }
  | { do: "swing"; low: number; high: number; now: number };
interface Press {
  x: number;
  y: number;
  plan: Plan | null;
  dragging: boolean;
}

const distance = (a: XY, b: XY) => gap(a, b);

/**
 * The paper. The compass works like a real one: put the needle down, open it, then swing it around, and crossings show
 * as the pencil reaches them. Lines are dragged from one point to another. Every tool also works by choosing points in
 * turn: a tap takes the nearest point or crossing, and asks when two are close. With a keyboard, Tab reaches the board, the arrow keys go from point to point, and Enter chooses.
 */
export function ConstructionBoard({
  construction: c,
  size: [width, height],
  reach,
  label,
  onPick,
  picked = [],
  outline,
  extra,
}: Props) {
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
  const [asked, setAsked] = useState<{ spots: Spot[]; then: (spot: Spot) => void } | null>(null);
  const [over, setOver] = useState<Spot | null>(null);
  const [focus, setFocus] = useState(0);
  const press = useRef<Press | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [byHand, setByHand] = useState<number | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const here = Math.min(focus, spots.length - 1);

  const placeOf = (id: number | null | undefined): XY | null => {
    const thing = id === null || id === undefined ? null : figure[id];
    return thing?.kind === "point" ? thing.at : null;
  };
  /** Two points make a line, one way or another. */
  const joining = !onPick && (tool === "line" || tool === "halve");
  const inHand = !onPick && tool === "compass";
  /** The compass as it's set: its center, and the two ends of its width. */
  const set = (() => {
    if (!inHand || !c.compass.width) return null;
    const [center, a, b] = [c.compass.center, ...c.compass.width].map(placeOf);
    return center && a && b ? { center, width: [a, b] as const, radius: gap(a, b) * lens.unit } : null;
  })();
  const needle = inHand ? placeOf(c.compass.center) : null;
  const opening = needle !== null && !set;

  /** Numbers for places, with the steps that make them first. A crossing, or a place by eye, becomes a point. */
  const making = () => {
    const made: Step[] = [];
    const also = (step: Step) => c.count + made.push(step) - 1;
    return {
      made,
      also,
      idOf: (spot: Spot) => (spot.kind === "point" ? spot.id : also({ make: "cross", of: spot.of, which: spot.which })),
    };
  };
  const sameSpot = (a: Spot, b: Spot) => a === b || samePixels(a.at, b.at);
  const samePixels = (a: XY, b: XY) => a[0] === b[0] && a[1] === b[1];

  /** Opens the compass from its needle, or from a new center, to a point or to a place by eye. */
  const open = (from: Spot | null, to: Spot | Step) => {
    const { made, also, idOf } = making();
    const center = from ? idOf(from) : c.compass.center;
    if (center === null) return;
    const end = "make" in to ? also(to) : idOf(to);
    if (made.length > 0) c.add(...made);
    if (center !== end) c.openTo(center, [center, end]);
  };
  const drawLine = (from: Spot, to: Spot) => {
    if (sameSpot(from, to)) return;
    const { made, also, idOf } = making();
    const ends = [idOf(from), idOf(to)] as const;
    also(tool === "halve" ? { make: "halve", between: ends } : { make: "line", through: ends });
    c.add(...made);
    c.setChosen(null);
  };
  /** A point on one side of the angle being cut in half, and then one on the other. */
  const chooseSide = (spot: Spot, corner: number) => {
    const { made, also, idOf } = making();
    const id = idOf(spot);
    if (id === corner) return c.setChosen(null);
    if (id === c.side) return c.setSide(null);
    if (c.side !== null) also({ make: "split", corner, sides: [c.side, id] });
    if (made.length > 0) c.add(...made);
    if (c.side !== null) c.setChosen(null);
    else c.setSide(id);
  };
  /** Goes on with the one meant, asking first if there's more than one. */
  const settle = (found: Spot[], then: (spot: Spot) => void) => {
    if (found.length > 1) return setAsked({ spots: found, then });
    setAsked(null);
    setOver(null);
    if (found.length === 1) then(found[0]);
  };

  /** Chooses a point or crossing with the tool in hand. */
  const choose = (spot: Spot) => {
    setAsked(null);
    setOver(null);
    setLive(null);
    if (!onPick && tool === "split" && c.chosen !== null) return chooseSide(spot, c.chosen);
    if (joining && c.chosen !== null) {
      const from = all.find((s) => s.kind === "point" && s.id === c.chosen);
      if (from && !sameSpot(from, spot)) return drawLine(from, spot);
      return c.setChosen(null);
    }
    if (opening) {
      if (samePixels(spot.at, needle)) return c.putNeedle(null);
      return open(null, spot);
    }
    const { made, idOf } = making();
    const id = idOf(spot);
    if (made.length > 0) c.add(...made);
    if (onPick) onPick(id);
    else if (tool === "compass") c.putNeedle(id);
    else if (tool !== "point") c.setChosen(c.chosen === id ? null : id);
  };
  /** A place by eye. It goes on a line or circle that's near enough. */
  const byEye = (at: XY): Step => {
    const place = toBoard(lens, at);
    const on = figure
      .map((thing, id) => ({ id, to: thing && onto(thing, place) }))
      .flatMap(({ id, to }) => (to ? [{ id, to, far: distance(to, place) * lens.unit }] : []))
      .sort((a, b) => a.far - b.far)[0];
    return on && on.far <= ON ? { make: "on", of: on.id, at: on.to } : { make: "free", at: place };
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
    if (found.length > 0) return settle(found, choose);
    setAsked(null);
    if (moving && c.chosen !== null) {
      c.move(c.chosen, toBoard(lens, at));
      c.setChosen(null);
    }
    if (opening) open(null, byEye(at));
    else if (!onPick && tool === "point") c.add(byEye(at));
  };

  const inside = ([x, y]: XY): XY => [Math.max(12, Math.min(width - 12, x)), Math.max(12, Math.min(height - 12, y))];
  const turnAt = (at: XY) => (set ? turnTo(set.center, set.width, toBoard(lens, at)) : 0);
  /** The shorter way from one direction to another. */
  const between = (from: number, to: number) => to - from - Math.round(to - from);
  const planFor = (at: XY, kind: string): Plan | null => {
    const found = near(at, kind);
    if (onPick || tool === "point" || tool === "split") return null;
    if (tool === "move") return found[0]?.kind === "point" ? { do: "move", id: found[0].id } : null;
    if (set) return distance(at, toPixels(lens, set.center)) <= 20 ? { do: "carry" } : { do: "swing" };
    if (opening) return { do: "open", from: [] };
    return found.length > 0 ? { do: joining ? "line" : "open", from: found } : null;
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    setOver(null);
    const at = spotFrom(e);
    press.current = { x: at[0], y: at[1], plan: planFor(at, e.pointerType), dragging: false };
    if (press.current.plan) surface.current!.setPointerCapture(e.pointerId);
  };
  const begin = (p: Press) => {
    setAsked(null);
    p.dragging = true;
    if (p.plan?.do === "move") c.hold();
    if (p.plan?.do === "line") c.setChosen(null);
    if (p.plan?.do !== "swing") return null;
    const [from, rest] = [turnAt([p.x, p.y]), c.compass.pencil];
    const now = Math.abs(between(rest, from)) < PENCIL ? rest : from;
    return { do: "swing", low: now, high: now, now } as const;
  };
  const move = (e: PointerEvent) => {
    const at = spotFrom(e);
    const p = press.current;
    if (!p) {
      if (e.pointerType !== "mouse") return;
      const spot = near(at, "mouse")[0] ?? null;
      setOver(spot);
      // The compass opens as far as the pointer, before it's set.
      if (opening) setLive({ do: "open", from: toPixels(lens, needle), to: spot ? toPixels(lens, spot.at) : at });
      return;
    }
    const { plan } = p;
    if (!plan || !e.isPrimary || (!p.dragging && distance(at, [p.x, p.y]) < SLIP)) return;
    const begun = p.dragging ? null : begin(p);
    if (plan.do === "move") return c.move(plan.id, toBoard(lens, inside(at)), true);
    if (plan.do === "swing") {
      // Too near the needle to say which way.
      if (!set || distance(at, toPixels(lens, set.center)) < 12) return begun && setLive(begun);
      const turn = turnAt(at);
      return setLive((l) => {
        const was = begun ?? (l?.do === "swing" ? l : null);
        if (!was) return l;
        const now = was.now + between(was.now, turn);
        return { do: "swing", now, low: Math.min(was.low, now), high: Math.max(was.high, now) };
      });
    }
    const spot = near(at, e.pointerType)[0] ?? null;
    setOver(spot);
    const to = spot ? toPixels(lens, spot.at) : inside(at);
    if (plan.do === "carry") return setLive({ do: "carry", to });
    const from = plan.from[0]?.at ?? needle;
    if (from) setLive({ do: plan.do, from: toPixels(lens, from), to });
  };
  const up = (e: PointerEvent) => {
    const p = press.current;
    if (!p || !e.isPrimary) return;
    press.current = null;
    setLive(null);
    const at = spotFrom(e);
    if (!p.dragging) {
      if (distance(at, [p.x, p.y]) < SLIP) tap(at, e.pointerType);
      return;
    }
    setOver(null);
    const { plan } = p;
    if (!plan || plan.do === "move") return;
    if (plan.do === "swing") {
      if (live?.do !== "swing" || live.high - live.low < 0.005) return;
      const arc: Arc | null = live.high - live.low >= AROUND ? null : [live.low, live.high];
      setByHand(arc ? null : c.circle);
      return c.swing(arc, live.now);
    }
    const found = near(at, e.pointerType);
    if (plan.do === "carry") {
      const { width } = c.compass;
      return settle(found, (spot) => {
        const { made, idOf } = making();
        const center = idOf(spot);
        if (made.length > 0) c.add(...made);
        if (width && center !== c.compass.center) c.openTo(center, width);
      });
    }
    const end = (from: Spot | null) => {
      const others = found.filter((s) => (from ? !sameSpot(from, s) : !needle || !samePixels(s.at, needle)));
      if (others.length > 0)
        return settle(others, (to) => (plan.do === "line" && from ? drawLine(from, to) : open(from, to)));
      // Let go in an empty place: the compass opens that far by eye, but a line needs a point to go to.
      setAsked(null);
      const back = found.length > 0;
      if (plan.do === "open" && !back) open(from, byEye(at));
    };
    if (plan.from.length > 0) settle(plan.from, end);
    else end(null);
  };

  const ARROWS: Record<string, XY> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const key = (e: KeyboardEvent, spot: Spot) => {
    if (e.key === "Escape") {
      c.setChosen(null);
      setAsked(null);
      if (opening) c.putNeedle(null);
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

  const isChosen = (id: number) =>
    onPick ? picked.includes(id) : inHand ? id === c.compass.center : id === c.chosen || id === c.side;
  const showing = asked ? null : over;
  const waiting = placeOf(c.chosen);
  const lineFrom = joining && waiting && showing ? toPixels(lens, waiting) : null;
  const swinging = live?.do === "swing" && set ? live : null;
  const drawn: Arc | null = swinging && [swinging.low, swinging.high];
  // Every crossing the whole circle would make. They show as the pencil gets to them.
  const isSwinging = swinging !== null;
  const { center, width: pair } = c.compass;
  const coming = useMemo(
    () =>
      isSwinging && center !== null && pair
        ? spotsOn(start, [...steps, { make: "circle", center, width: pair }]).filter(
            (s) => s.kind === "crossing" && s.of.includes(c.count),
          )
        : [],
    [isSwinging, start, steps, center, pair, c.count],
  );
  const reached = !set || !drawn ? [] : coming.filter((s) => covers([drawn], turnTo(set.center, set.width, s.at)));
  const crossings = [...spots.filter((s) => s.kind === "crossing"), ...reached];
  const along = (turn: number) => toPixels(lens, placeAt(set!.center, set!.width, turn));
  /** How far the compass's own needle and pencil are apart on the page. */
  const span: XY = set
    ? ([0, 1].map((k) => along(c.compass.pencil)[k] - toPixels(lens, set.center)[k]) as unknown as XY)
    : [0, 0];
  return (
    <div className="ruler-wrap" style={{ width }}>
      <div
        ref={surface}
        className={`ruler-board ${onPick ? "" : tool}`}
        style={{ width, height }}
        role="group"
        aria-label={label}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          press.current = null;
          setLive(null);
          setOver(null);
        }}
        onPointerLeave={() => {
          if (press.current) return;
          setOver(null);
          setLive(null);
        }}
      >
        <svg width={width} height={height} aria-hidden="true">
          <Scene
            lens={lens}
            start={start}
            steps={steps}
            figure={figure}
            width={inHand ? c.compass.width : null}
            mark={inHand ? c.compass.width?.[1] : null}
            byHand={byHand}
            outline={outline}
          />
          {extra?.(lens)}
          {drawn &&
            set &&
            (drawn[1] - drawn[0] >= 1 ? (
              <circle
                className="ruler-circle"
                cx={toPixels(lens, set.center)[0]}
                cy={toPixels(lens, set.center)[1]}
                r={set.radius}
              />
            ) : (
              <path className="ruler-circle" d={arcPath(drawn, set.radius, along)} />
            ))}
          {!moving &&
            crossings.map((s) => {
              if (s.kind === "point") return null;
              const [x, y] = toPixels(lens, s.at);
              return (
                <circle key={`${s.of}:${JSON.stringify(s.which)}`} className="ruler-crossing" cx={x} cy={y} r={4.5} />
              );
            })}
          {live?.do === "line" && (
            <g className="ruler-line">
              <line x1={live.from[0]} y1={live.from[1]} x2={live.to[0]} y2={live.to[1]} />
            </g>
          )}
          {!live && lineFrom && showing && <Preview from={lineFrom} to={toPixels(lens, showing.at)} />}
          {live?.do === "open" && (
            <>
              <circle className="ruler-preview" cx={live.from[0]} cy={live.from[1]} r={distance(live.from, live.to)} />
              <Compass needle={live.from} pencil={live.to} />
            </>
          )}
          {live?.do === "carry" && set && (
            <>
              <circle className="ruler-preview" cx={live.to[0]} cy={live.to[1]} r={set.radius} />
              <Compass needle={live.to} pencil={[live.to[0] + span[0], live.to[1] + span[1]]} />
            </>
          )}
          {set && live?.do !== "carry" && (
            <Compass needle={toPixels(lens, set.center)} pencil={along(swinging?.now ?? c.compass.pencil)} />
          )}
          {opening && live?.do !== "open" && <Needle at={toPixels(lens, needle)} />}
          {showing && <Around at={toPixels(lens, showing.at)} className="ruler-over" />}
          {[c.chosen, c.side, ...picked].map((id) => {
            const at = placeOf(id);
            return at && <Around key={id} at={toPixels(lens, at)} className="ruler-chosen" />;
          })}
          {asked?.spots.map((s, i) => (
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
              aria-pressed={s.kind === "point" && isChosen(s.id)}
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
          spots={asked.spots}
          lens={lens}
          construction={c}
          say={(s) => names.spot(s, all)}
          onOver={setOver}
          onChoose={(spot) => {
            setAsked(null);
            setOver(null);
            asked.then(spot);
          }}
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
const Preview = ({ from: [x1, y1], to: [x2, y2] }: { from: XY; to: XY }) => (
  <line className="ruler-preview" x1={x1} y1={y1} x2={x2} y2={y2} />
);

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
