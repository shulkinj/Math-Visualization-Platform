import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Stage3D, type StageHandle } from "../../components/stage3d";
import { type CameraSpec, type Cell, screenDirToWorld, type ScreenDirection } from "../../core/engine3d";
import { labStart, press, show, type Turn } from "./boards";
import { Hud } from "./Hud";
import type { Settings } from "./settings";
import { useStageStats } from "./useStageStats";

const CAMERAS = {
  "Tilted, from above": {},
  Perspective: { projection: "perspective", pitch: 42 },
  "Follow the block": { zoom: 2.2, follow: { entity: "block", damping: 4 } },
  "Straight down": { pitch: 90 },
} satisfies Record<string, CameraSpec>;
type CameraName = keyof typeof CAMERAS;

const ARROWS: [ScreenDirection, string, string][] = [
  ["up", "↑", "ArrowUp"],
  ["left", "←", "ArrowLeft"],
  ["down", "↓", "ArrowDown"],
  ["right", "→", "ArrowRight"],
];

export function OneBoard({ settings }: { settings: Settings }) {
  const stage = useRef<StageHandle>(null);
  const stats = useStageStats(stage);
  const [turn, setTurn] = useState<Turn>(() => ({ ...labStart(), said: "standing" }));
  const [camera, setCamera] = useState<CameraName>("Tilted, from above");
  const [yaw, setYaw] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [picked, setPicked] = useState<Cell | null>(null);
  const [rate, setRate] = useState(1);
  const seed = useRef(0);
  const note = (text: string) => setLog((old) => [text, ...old].slice(0, 6));

  const go = useCallback((direction: ScreenDirection) => {
    // From where the camera is now, so a press always goes the way it points, even after a drag.
    const world = screenDirToWorld(direction, stage.current?.view("main")?.yaw ?? 0);
    setTurn((t) => press(t.box, world, ++seed.current));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const arrow = ARROWS.find(([, , key]) => key === e.key);
      if (!arrow || (e.target as Element).closest("input, select")) return;
      e.preventDefault();
      go(arrow[0]);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [go]);

  useEffect(() => stage.current?.playback("main")?.setRate(rate), [turn, rate]);

  const spec = useMemo<CameraSpec>(() => ({ ...CAMERAS[camera], yaw, orbit: { yaw: 60, pitch: 30 } }), [camera, yaw]);
  const playback = () => stage.current?.playback("main");
  const [x, y] = [Math.round(turn.box.center[0] * 2) / 2, -Math.round(turn.box.center[2] * 2) / 2];

  return (
    <>
      <div className="lab3d-stage">
        <Stage3D
          ref={stage}
          {...settings}
          label="A block on a board, for trying out the 3D engine"
          scene={turn.scene}
          timeline={turn.timeline}
          camera={spec}
          onPick={setPicked}
          onCue={(name, cue) => note(`${name} at ${cue.t.toFixed(2)} s`)}
          onFinish={() => note("finished")}
        />
        <div className="lab3d-arrows">
          {ARROWS.map(([direction, sign]) => (
            <button
              key={direction}
              className={direction}
              aria-label={`Roll ${direction}`}
              onClick={() => go(direction)}
            >
              {sign}
            </button>
          ))}
        </div>
      </div>
      <aside className="side-panel">
        <section>
          <h2>Block</h2>
          <p data-testid="block">
            {turn.said}, center ({x}, {y})
          </p>
          <div className="lab3d-buttons">
            {(["bump", "fall", "dock"] as const).map((effect) => (
              <button key={effect} onClick={() => setTurn((t) => show(effect, t.box, ++seed.current))}>
                {effect}
              </button>
            ))}
            <button onClick={() => setTurn({ ...labStart(), said: "standing" })}>reset</button>
          </div>
        </section>
        <section>
          <h2>Playback</h2>
          <div className="lab3d-buttons">
            <button onClick={() => playback()?.play()}>play</button>
            <button onClick={() => playback()?.pause()}>pause</button>
            <button onClick={() => (playback()?.seek(0), playback()?.play())}>replay</button>
            <button onClick={() => playback()?.skipToEnd()}>skip</button>
          </div>
          <label className="control">
            Speed {rate}×
            <input type="range" min={0.1} max={2} step={0.1} value={rate} onChange={(e) => setRate(+e.target.value)} />
          </label>
        </section>
        <section>
          <h2>Camera</h2>
          <select aria-label="Camera" value={camera} onChange={(e) => setCamera(e.target.value as CameraName)}>
            {Object.keys(CAMERAS).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <div className="lab3d-buttons">
            {[0, 90, 180, 270].map((angle) => (
              <button key={angle} aria-pressed={yaw === angle} onClick={() => setYaw(angle)}>
                {angle}°
              </button>
            ))}
          </div>
          <p className="hint">Drag to look around. The arrows go the way they point, whichever way you're facing.</p>
        </section>
        <Hud stats={stats} />
        <section>
          <h2>Events</h2>
          <p data-testid="picked">{picked ? `Clicked (${picked.x}, ${picked.y})` : "Click a tile"}</p>
          <ol className="lab3d-log" data-testid="log">
            {log.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
          <button onClick={() => stage.current?.loseContext(700)}>lose WebGL for a moment</button>
          <button onClick={() => stage.current?.loseContext()}>lose it for good</button>
        </section>
      </aside>
    </>
  );
}
