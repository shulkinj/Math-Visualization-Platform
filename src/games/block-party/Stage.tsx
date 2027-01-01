import { useMemo } from "react";
import { play, type SoundName } from "../../components/fx";
import { MultiStage3D, type StageViewport } from "../../components/stage3d";
import { axesOf, cellToWorld, directionToWorld, type Scene, type Timeline, type Vec3 } from "../../core/engine3d";
import { type Board, DIRECTION, floorOf, type Move } from "./board";
import type { Run } from "./run";
import { boardScene, runTimeline } from "./scene";

/** Turned a little, so three sides of every block show. Under 45°, so north is still the way up the screen. */
const CAMERA = { projection: "perspective", yaw: 14, pitch: 54, fov: 20 } as const;
const { right, up } = axesOf(CAMERA);

const SIGNS = { n: "↑", e: "→", s: "↓", w: "←" };
const NAMES = { n: "north", e: "east", s: "south", w: "west", "-": "wait" };
export const nameOfMove = (m: Move) => NAMES[m];

/** An arrow the way that roll goes on the screen. */
export function Sign({ move }: { move: Move }) {
  if (move === "-") return <span aria-hidden="true">•</span>;
  const [x, , z] = directionToWorld(DIRECTION[move]);
  const across = (axis: Vec3) => axis[0] * x + axis[2] * z;
  const flat = { n: 0, e: 90, s: 180, w: 270 }[move];
  const turn = Math.round(((Math.atan2(across(right), across(up)) * 180) / Math.PI - flat + 540) % 360) - 180;
  return (
    <span aria-hidden="true" style={{ display: "inline-block", rotate: `${turn}deg` }}>
      {SIGNS[move]}
    </span>
  );
}

/** Room for a standing block on every tile, so the board fills its panel. */
export function useViewport(
  id: string,
  board: Board,
  scene: Scene,
  timeline: Timeline | null,
  margin?: number,
): StageViewport {
  // prettier-ignore
  const fit = useMemo(
    () =>
      floorOf(board).map((c) => {
        const [x, , z] = cellToWorld(c);
        return { min: [x - 0.5, 0, z - 0.5] as Vec3, max: [x + 0.5, 2, z + 0.5] as Vec3 };
      }),
    [board],
  );
  return { id, scene, timeline, camera: { ...CAMERA, fit, margin } };
}

/** A whole run as a viewport, from the start each time `take` changes. Just the board, if there's no run. */
export function useRun(id: string, board: Board, run: Run | null, take = 0, margin?: number): StageViewport {
  // Every message brings a new copy of the same run, and that mustn't start it again.
  const key = `${id}:${board.id}:${run?.routes.join()}:${take}`;
  const [scene, timeline] = useMemo(() => {
    const routes = run?.routes ?? board.blocks.map(() => "");
    if (!run) return [boardScene({ board, routes, turn: 0 }), null];
    const bump = run.bumped.length > 0;
    // It ends as things were left: just before the bump, or with everyone home.
    return [boardScene({ board, routes, turn: bump ? run.turns - 1 : run.turns + 1, bumped: run.bumped }), runTimeline(board, run)]; // prettier-ignore
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return useViewport(id, board, scene, timeline, margin);
}

const SOUNDS: Record<string, SoundName> = { land: "roll", bump: "bump", dock: "chime" };

export function Stage(props: {
  viewports: StageViewport[];
  calm: boolean;
  label: string;
  /** Which one is heard in full. Several at once would be a racket, so the others are silent. */
  loud?: string;
  focus?: string | null;
  onPress?: (id: string) => void;
}) {
  const { viewports, calm, label, loud = viewports[0]?.id, focus, onPress } = props;
  return (
    <div className="bp-stage">
      <MultiStage3D
        viewports={viewports}
        layout={focus ? { focus } : "grid"}
        calm={calm}
        label={label}
        onPress={onPress}
        onCue={(id, name) => id === loud && SOUNDS[name] && play(SOUNDS[name])}
      />
    </div>
  );
}
