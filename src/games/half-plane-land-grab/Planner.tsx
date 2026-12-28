import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { boxAround, HalfPlaneLayer, useBoardPixels, type BoardCamera } from "../../components/board";
import { play } from "../../components/fx";
import { Tex } from "../../components/Tex";
import { satisfiesAll, testPoint, type HalfPlane } from "../../core/math";
import { C, MANIM } from "../../theme/colors";
import { AtlasMap } from "./AtlasMap";
import type { Scene } from "./atlas";
import { colorOf } from "./look";
import {
  discOf,
  FREE,
  frontierOf,
  indexOf,
  onMap,
  packClaim,
  pointAt,
  regionOf,
  unpackClaim,
  worthOf,
  type Claim,
  type Land,
  type Point,
} from "./map";
import type { Action } from "./rules";
import { FenceChip, FenceMeter, Pinned, planesTex, plural, SlopePicker, Stepper, ZoneBanner } from "./ui";
import type { PlayerView } from "./views";

type Tool = "fence" | "start" | "check";
const TOOLS: [Tool, string, string][] = [
  ["fence", "Fence", "Tap or drag to move the point your fence goes through."],
  ["start", "Start", "Tap your own land to choose where your claim reaches out from."],
  ["check", "Check", "Tap any point to test it in your inequality. It costs nothing."],
];
/** Wait this long after a change before telling the host, so dragging doesn't send dozens of messages. */
const SAVE_MS = 500;

const dist = (a: readonly number[], b: readonly number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

/** Somewhere sensible to begin: the edge of their land with the most free points around it, near home if possible. */
function firstClaim(land: Land, group: number, hq: Point | null, reach: number): Claim {
  const edge = frontierOf(land, group);
  // Near their own flag while there's room there, not on a teammate's side of the land.
  const near = hq ? edge.filter((p) => dist(p, hq) <= reach * reach && regionOf(land, null, { anchor: p, planes: [] }, reach).cells.length > 8) : []; // prettier-ignore
  const own = near.length
    ? near
    : edge.length
      ? edge
      : [hq ?? pointAt(land.half, Math.max(0, land.owner.indexOf(group)))];
  const room = (p: Point) => regionOf(land, null, { anchor: p, planes: [] }, reach).cells.length;
  const anchor = own.map((p) => ({ p, n: room(p) })).reduce((a, b) => (b.n > a.n ? b : a)).p;
  // Facing the open side of the map. Where to build from there is up to them.
  const facing = (side: 1 | -1): Claim => ({ anchor, planes: [{ stake: anchor, dir: { rise: 1, run: 1 }, side, boundary: "solid" }] }); // prettier-ignore
  const size = (c: Claim) => regionOf(land, null, c, reach).cells.length;
  return size(facing(1)) >= size(facing(-1)) ? facing(1) : facing(-1);
}

function useNewest<A>(fn: (a: A) => void): (a: A) => void {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  return useCallback((a: A) => latest.current(a), []);
}

interface Props {
  view: PlayerView;
  scene: Scene;
  camera: BoardCamera;
  act: (a: Action) => void;
  paused: boolean;
}

/** Build a claim: where it starts, and one or two fences. */
export function Planner({ view, scene, camera, act, paused }: Props) {
  const { round, group, locked } = view;
  const { land, zone } = scene;
  const reach = view.groups[group][2];
  const [, , hx, hy] = view.roster[view.seat];
  const hq: Point | null = hx === null || hy === null ? null : [hx, hy];
  const [claim, setClaim] = useState<Claim>(() => {
    if (!view.mine) return firstClaim(land, group, hq, reach);
    const { anchor, planes } = unpackClaim(view.mine);
    return { anchor, planes };
  });
  const [tool, setTool] = useState<Tool>("fence");
  const [picked, setPicked] = useState(0);
  const [probe, setProbe] = useState<Point | null>(null);
  const [touched, setTouched] = useState(false);
  const which = Math.min(picked, claim.planes.length - 1);
  const plane = claim.planes[which];
  const off = locked || paused;

  // Each round starts by looking at where the claim does.
  const [start] = useState(claim.anchor);
  useEffect(() => {
    camera.release();
    camera.follow(boxAround([start], reach + 2), 600);
  }, [camera, start, reach]);

  // Keep the host's copy up to date, in case time runs out or the page is closed.
  const send = useRef(act);
  useEffect(() => {
    send.current = act;
  });
  useEffect(() => {
    if (!touched || locked) return;
    const t = setTimeout(() => send.current({ type: "draft", round, claim }), SAVE_MS);
    return () => clearTimeout(t);
  }, [claim, touched, locked, round]);

  const change = (next: Claim) => {
    if (off) return;
    setTouched(true);
    setClaim(next);
  };
  const setPlane = (p: Partial<HalfPlane>) =>
    change({ ...claim, planes: claim.planes.map((h, i) => (i === which ? { ...h, ...p } : h)) });
  const onto = ([x, y]: readonly number[]): Point => {
    const lim = (n: number) => Math.max(-land.half, Math.min(land.half, Math.round(n))) + 0;
    return [lim(x), lim(y)];
  };
  const setStake = (p: readonly number[]) => {
    const stake = onto(p);
    if (stake.join() === plane.stake.join()) return;
    play("tick");
    setPlane({ stake });
  };
  const owned = useMemo(() => land.owner.flatMap((g, i) => (g === group ? [pointAt(land.half, i)] : [])), [land, group]);
  const setAnchor = (p: readonly number[]) => {
    if (!owned.length) return;
    const anchor = owned.reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a));
    if (anchor.join() === claim.anchor.join()) return;
    play("tick");
    // The fences come along, so the claim keeps its shape.
    const [dx, dy] = [anchor[0] - claim.anchor[0], anchor[1] - claim.anchor[1]];
    change({ anchor, planes: claim.planes.map((h) => ({ ...h, stake: onto([h.stake[0] + dx, h.stake[1] + dy]) })) });
  };

  // A drag outlives many renders, so it always calls the newest version.
  const setStakeRef = useNewest(setStake);
  const setAnchorRef = useNewest(setAnchor);

  // In text-only rounds, students read the zone themselves, so it isn't counted for them.
  const counted = view.zoneText ? null : zone;
  const { cells, flooded } = useMemo(() => regionOf(land, counted, claim, reach), [land, counted, claim, reach]);
  const worth = cells.reduce((n, i) => n + worthOf(land, counted, i), 0);
  const color = colorOf(group);
  const circle = { center: claim.anchor, radius: reach };
  const locks = view.mates.join(" ");
  const mates = useMemo(() => locks.split(" ").filter(Boolean).map(unpackClaim), [locks]);

  const lock = () => {
    play("stamp");
    act({ type: "lock", round, claim });
  };
  const second = () => {
    // Start at right angles to the first, which always makes a corner.
    const { dir, stake, boundary, side } = claim.planes[0];
    const flat = dir.rise === 0 && dir.run > 0;
    const turned = flat ? { rise: 1, run: 0 } : dir.run === 0 ? { rise: 0, run: 1 } : { rise: dir.rise > 0 ? -1 : 1, run: 1 };
    change({ ...claim, planes: [claim.planes[0], { stake, dir: turned, side, boundary }] });
    setPicked(1);
  };

  return (
    <div className="lg-table lg-plan">
      <AtlasMap
        scene={scene}
        camera={camera}
        home={hq}
        label="Your map. Tap or drag to place your claim."
        above={zone && <ZoneBanner zone={zone} />}
        onTap={(p) => {
          if (tool === "check") return (setProbe(p), play("pop"));
          if (off) return;
          if (tool === "start") setAnchor(p);
          else setStake(p);
        }}
        onGrab={(p, finger) => {
          if (off || tool === "check") return undefined;
          const near = Math.max(0.6, finger) ** 2;
          const [onStake, onAnchor] = [dist(p, plane.stake) < near, dist(p, claim.anchor) < near];
          if (tool === "start" ? onAnchor : onStake) return tool === "start" ? setAnchorRef : setStakeRef;
          if (onAnchor) return setAnchorRef;
          return onStake ? setStakeRef : undefined;
        }}
        overlay={
          <>
            {claim.planes.map((h, i) => (
              <FenceChip key={i} camera={camera} h={h} color={i === which ? C.WHITE : color} along={i ? 0.1 : 0.92} near={{ center: claim.anchor, radius: reach }} />
            ))}
            {probe && <Checked camera={camera} at={probe} planes={claim.planes} claim={claim} land={land} reach={reach} flooded={!!counted && zone?.kind === "flood" && satisfiesAll(zone.planes, probe)} close={() => setProbe(null)} />}
          </>
        }
      >
        {mates.map((m) => (
          <HalfPlaneLayer key={packClaim(m.seat, m)} planes={m.planes} half={land.half} color={MANIM.GREY_A} shade={0.1} width={1.5} points={false} circle={{ center: m.anchor, radius: reach }} />
        ))}
        <HalfPlaneLayer planes={claim.planes} half={land.half} color={color} shade={0.24} circle={circle} still={scene.calm} />
        <Handles claim={claim} which={which} reach={reach} cells={cells} half={land.half} color={color} tool={tool} off={off} />
      </AtlasMap>

      <aside className="lg-side lg-controls">
        <p className={`lg-now-tex ${claim.planes.length > 1 ? "lg-two" : ""}`}><Tex>{planesTex(claim.planes)}</Tex></p>
        <p className="lg-count" aria-live="polite">
          You'd grab <strong>{cells.length}</strong> free {cells.length === 1 ? "point" : "points"} worth <strong>{worth}</strong>
        </p>
        {flooded.length > 0 && <p className="lg-warn">{plural(flooded.length, "point")} in the flood won't count.</p>}
        {view.zoneText && zone && <p className="lg-warn">{zone.kind === "flood" ? "Points in the flood aren't left out here. Read the inequality!" : "Boom points aren't added here. Read the inequality!"}</p>}
        <FenceMeter size={cells.length} most={discOf(reach).length} typical={view.typical} />

        {locked ? (
          <div className="lg-locked">
            <strong>Locked in</strong>
            <span className="hint">{view.done[0]} of {view.done[1]} ready</span>
            <button disabled={paused} onClick={() => act({ type: "unlock", round })}>Change my claim</button>
          </div>
        ) : (
          <>
            <div className="lg-tool-row" role="group" aria-label="What tapping the map does">
              {TOOLS.map(([id, name]) => <button key={id} aria-pressed={tool === id} onClick={() => (setTool(id), id !== "check" && setProbe(null))}>{name}</button>)}
            </div>
            <p className="hint lg-extra">{TOOLS.find((t) => t[0] === tool)![2]}</p>
            {view.wedge && (
              <div className="lg-tool-row" role="group" aria-label="Fences">
                {claim.planes.map((_, i) => <button key={i} aria-pressed={i === which} onClick={() => setPicked(i)}>Fence {i + 1}</button>)}
                {claim.planes.length === 1 ? <button disabled={off} onClick={second}>Add a second fence</button> : <button disabled={off} onClick={() => change({ ...claim, planes: claim.planes.filter((_, i) => i !== which) })}>Remove this one</button>}
              </div>
            )}
            <SlopePicker dir={plane.dir} set={(dir) => (play("tick"), setPlane({ dir }))} slopes={view.slopes} off={off} />
            <div className="lg-tool-row">
              <button disabled={off} onClick={() => (play("whoosh"), setPlane({ side: plane.side === 1 ? -1 : 1 }))}>Flip side</button>
              {view.dashed && (
                <button disabled={off} aria-pressed={plane.boundary === "dashed"} onClick={() => (play("tick"), setPlane({ boundary: plane.boundary === "dashed" ? "solid" : "dashed" }))}>
                  {plane.boundary === "dashed" ? "Dashed: line left out" : "Solid: line included"}
                </button>
              )}
            </div>
            <details>
              <summary>Move the fence by 1</summary>
              <div className="lg-steps">
                <Stepper label="x" value={plane.stake[0]} min={-land.half} max={land.half} off={off} step={(by) => setStake([plane.stake[0] + by, plane.stake[1]])} />
                <Stepper label="y" value={plane.stake[1]} min={-land.half} max={land.half} off={off} step={(by) => setStake([plane.stake[0], plane.stake[1] + by])} />
              </div>
            </details>
            <button className="primary lg-lock" disabled={paused} onClick={lock}>Lock in</button>
          </>
        )}
      </aside>
    </div>
  );
} // prettier-ignore

/** Where the claim starts, how far it reaches, the point the fence goes through, and what's inside. */
function Handles({ claim, which, reach, cells, half, color, tool, off }: { claim: Claim; which: number; reach: number; cells: number[]; half: number; color: string; tool: Tool; off: boolean }) {
  const { at, unit } = useBoardPixels();
  const [ax, ay] = at(claim.anchor[0], claim.anchor[1]);
  const [sx, sy] = at(claim.planes[which].stake[0], claim.planes[which].stake[1]);
  const r = Math.max(9, Math.min(15, unit * 0.36));
  return (
    <g>
      <circle className="lg-reach" cx={ax} cy={ay} r={reach * unit} fill="none" stroke={color} strokeWidth={2} strokeDasharray="2 7" />
      {unit > 9 && cells.map((i) => {
        const [x, y] = at(...pointAt(half, i));
        return <circle key={i} cx={x} cy={y} r={Math.max(2, unit * 0.13)} fill="var(--fg)" stroke={color} strokeWidth={1.5} />;
      })}
      <g opacity={tool === "check" ? 0.6 : 1}>
        <path d={`M${ax - r} ${ay}h${2 * r}M${ax} ${ay - r}v${2 * r}`} style={{ stroke: "var(--bg)", strokeWidth: 6 }} />
        <path d={`M${ax - r} ${ay}h${2 * r}M${ax} ${ay - r}v${2 * r}`} style={{ stroke: "var(--fg)", strokeWidth: 3 }} />
        <circle cx={ax} cy={ay} r={r * 0.75} fill="none" stroke="var(--fg)" strokeWidth={2.5} />
        {!off && <circle className="lg-stake-halo" cx={sx} cy={sy} r={r * 1.5} fill={C.YELLOW} opacity={0.22} />}
        <circle cx={sx} cy={sy} r={r * 0.8} fill={C.YELLOW} stroke="var(--bg)" strokeWidth={2} />
      </g>
    </g>
  );
} // prettier-ignore

/** The point checker: the point's numbers put into the inequality, with an arrow from the point. */
function Checked({ camera, at, planes, claim, land, reach, flooded, close }: { camera: BoardCamera; at: Point; planes: readonly HalfPlane[]; claim: Claim; land: Land; reach: number; flooded: boolean; close: () => void }) {
  const tests = planes.map((h) => testPoint(h, at));
  const inside = tests.every((t) => t.inside);
  const owned = onMap(land.half, at) && land.owner[indexOf(land.half, at)] !== FREE;
  const far = dist(at, claim.anchor) > reach * reach;
  const [px, py] = camera.toPixels(at[0], at[1]);
  const [right, below] = [px < camera.width / 2, py < camera.height / 2];
  const [dx, dy] = [right ? 54 : -54, below ? 46 : -46];
  const edge = tests.findIndex((t) => t.onBoundary);
  return (
    <Pinned camera={camera} at={at}>
      <svg className="lg-ghost" width="1" height="1" aria-hidden="true">
        <circle r={13} fill="none" stroke={inside ? C.GREEN : C.RED} strokeWidth={3} />
        <path d={`M${dx * 0.28} ${dy * 0.28}Q${dx * 0.9} ${dy * 0.2} ${dx} ${dy}`} fill="none" stroke="var(--fg)" strokeWidth={2} strokeDasharray="5 5" pathLength={60} />
      </svg>
      <div className="lg-check cb-solid" role="status" style={{ [right ? "left" : "right"]: Math.abs(dx) - 20, [below ? "top" : "bottom"]: Math.abs(dy) }}>
        <button aria-label="Close" onClick={close}>×</button>
        <strong><Tex>{`(${at[0]}, ${at[1]})`}</Tex></strong>
        {tests.map((t, i) => (
          <div key={i}>
            {t.tex.map((s, j) => <Tex key={j}>{s}</Tex>)}
            <span className={t.inside ? "lg-yes" : "lg-no"}>{t.inside ? "True" : "False"}</span>
          </div>
        ))}
        {edge >= 0 && <p>It's on the line, and {planes[edge].boundary === "solid" ? "a solid line includes it." : "a dashed line leaves it out."}</p>}
        <p>{!inside ? "Not in your claim." : owned ? "Inside, but already owned." : far ? "Inside, but too far from your start." : flooded ? "Inside, but flooded." : "In your claim!"}</p>
      </div>
    </Pinned>
  );
} // prettier-ignore
