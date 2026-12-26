import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BoardCamera, boxAround, CameraBoard, Minimap, useCameraView, type Frame } from "../../components/board";
import { Atlas, paintMini, type Scene } from "./atlas";
import { reachCounts } from "./map";
import { readClaim, readLand, readZone } from "./read";
import type { LiveShow } from "./useShow";
import type { Common } from "./views";
import { FenceChip, zoneColor } from "./ui";

/** A camera that belongs to one map. A new game with a new size gets a new one. */
export function useAtlasCamera(half: number, home?: readonly [number, number] | null, reach = 6): BoardCamera {
  const [camera, setCamera] = useState(() => new BoardCamera(half, home ? boxAround([home], reach + 2.5) : null));
  if (camera.half !== half) {
    const next = new BoardCamera(half, home ? boxAround([home], reach + 2.5) : null);
    setCamera(next);
    return next;
  }
  return camera;
}

interface Options {
  me?: number;
  live?: LiveShow | null;
  patterns: boolean;
  selected?: number;
  calm: boolean;
  /** Leave this out on the projector: every rival is someone's. */
  heat?: boolean;
  fences?: boolean;
}

/** Everything the painter needs, rebuilt only when something in it changes. */
export function useScene(view: Common, o: Options): Scene {
  const { owners, values, half, roster, groups, phase } = view;
  const land = useMemo(() => readLand({ half, owners, values }), [half, owners, values]);
  const planes = view.zone?.planes;
  const kind = view.zone?.kind;
  const zone = useMemo(() => readZone(kind && planes !== undefined ? { kind, planes } : undefined), [kind, planes]);
  const people = JSON.stringify(roster);
  const reach = groups.map((g) => g[2]).join();
  const claims = view.claims?.join();
  const planning = phase === "plan";
  const finished = phase === "final" || phase === "over";
  const { me, live, patterns, selected, calm, heat = false } = o;
  const showFences = o.fences && phase === "review";
  const base = useMemo(() => {
    const reaches = reach.split(",").map(Number);
    return {
      land,
      roster: JSON.parse(people) as Common["roster"],
      reaches,
      heat: heat && planning ? reachCounts(land, reaches, me) : undefined,
    };
  }, [land, people, reach, heat, planning, me]);
  const fences = useMemo(
    () => (showFences ? view.claims?.map((c) => readClaim(view, c)) : undefined),
    [showFences, claims], // oxlint-disable-line react-hooks/exhaustive-deps
  );
  const show = live ?? undefined;
  const { r, clock } = live ?? {};
  return useMemo(
    () => ({
      ...base,
      me,
      // The last round's zone has nothing to say about the final map.
      zone: finished ? null : zone,
      shadeZone: !view.zoneText || !planning,
      patterns,
      rings: planning,
      selected,
      sweep: finished,
      calm,
      fences,
      after: show?.after,
      show: show && { r: show.r, show: show.show, claims: show.claims, clock: show.clock },
    }),
    [base, me, zone, finished, view.zoneText, planning, patterns, selected, calm, fences, r, clock], // oxlint-disable-line react-hooks/exhaustive-deps
  );
}

interface Props {
  scene: Scene;
  camera: BoardCamera;
  /** Where "My land" goes. */
  home?: readonly [number, number] | null;
  label: string;
  children?: ReactNode;
  overlay?: ReactNode;
  onTap?: (p: [number, number]) => void;
  onGrab?: (p: [number, number], reach: number) => ((p: [number, number]) => void) | undefined;
  /** Over the top of the map, without covering any of it. */
  above?: ReactNode;
  /** Hide the zone's label, when a banner nearby already says it. */
  zoneChip?: boolean;
}

export function AtlasMap({
  scene,
  camera,
  home,
  label,
  children,
  overlay,
  onTap,
  onGrab,
  above,
  zoneChip = true,
}: Props) {
  const [atlas] = useState(() => new Atlas());
  useEffect(() => camera.calm(scene.calm), [camera, scene.calm]);
  const paint = useCallback((g: CanvasRenderingContext2D, f: Frame) => atlas.paint(g, f, scene), [atlas, scene]);
  const mini = useMemo(() => paintMini(scene.land), [scene.land]);
  return (
    <div className="lg-map">
    {above}
    <CameraBoard
      camera={camera}
      paint={paint}
      onTap={onTap}
      onGrab={onGrab}
      label={label}
      overlay={
        <>
          {zoneChip && scene.zone && scene.shadeZone && scene.zone.planes.map((h, i) => (
            <FenceChip key={i} camera={camera} h={h} color={zoneColor(scene.zone!)} along={i ? 0.12 : 0.88} />
          ))}
          {overlay}
          <div className="lg-tools">
            <Minimap camera={camera} paint={mini} size={104} />
            <Tools camera={camera} home={home} />
          </div>
        </>
      }
    >
      {children}
    </CameraBoard>
    </div>
  ); // prettier-ignore
}

function Tools({ camera, home }: { camera: BoardCamera; home?: readonly [number, number] | null }) {
  const { unit } = useCameraView(camera);
  return (
    <div className="lg-zoom">
      <button aria-label="Zoom out" disabled={unit <= camera.least * 1.01} onClick={() => camera.zoomAt(1 / 1.4)}>−</button>
      <button aria-label="Zoom in" onClick={() => camera.zoomAt(1.4)}>+</button>
      {home && <button onClick={() => (camera.show(boxAround([home], 8)), camera.release())}>My land</button>}
      {unit > camera.least * 1.02 && <button onClick={() => (camera.show(null), camera.release())}>Whole map</button>}
    </div>
  );
} // prettier-ignore
