import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MultiStage3D, type StageHandle, type StageViewport } from "../../components/stage3d";
import { mulberry32 } from "../../core/engine3d";
import { type Crowd, crowd, wander } from "./boards";
import { Hud } from "./Hud";
import type { Settings } from "./settings";
import { useStageStats } from "./useStageStats";

const NAMES = ["Pod A", "Pod B", "Pod C", "Pod D"];

/** Boards whose blocks roll by themselves, each on its own random timer. A `rest` of 0 never stops. */
function useCrowds(make: () => Crowd[], rest: number) {
  const [crowds, setCrowds] = useState(make);
  const rand = useRef(mulberry32(11));
  const timers = useRef(new Map<number, number>());
  const next = useCallback((i: number, wait: number) => {
    clearTimeout(timers.current.get(i));
    const move = () => setCrowds((all) => all.map((c, j) => (j === i ? wander(c, rand.current) : c)));
    timers.current.set(i, window.setTimeout(move, wait));
  }, []);
  useEffect(() => {
    const all = timers.current;
    for (let i = 0; i < 4; i++) next(i, 200 + i * 130);
    return () => all.forEach((t) => clearTimeout(t));
  }, [next]);
  /** Call when a board's timeline ends. */
  const moveOn = (i: number) => next(i, rest * rand.current());
  return [crowds, moveOn] as const;
}

export function FourBoards({ settings }: { settings: Settings }) {
  const [blocks, setBlocks] = useState(1);
  return <Boards key={blocks} blocks={blocks} setBlocks={setBlocks} settings={settings} />;
}

function Boards(props: { blocks: number; setBlocks(n: number): void; settings: Settings }) {
  const { blocks, setBlocks, settings } = props;
  const stage = useRef<StageHandle>(null);
  const stats = useStageStats(stage);
  const [count, setCount] = useState(4);
  const [focus, setFocus] = useState<string | null>(null);
  const [resting, setResting] = useState(false);
  const [crowds, moveOn] = useCrowds(() => NAMES.map(() => crowd(12, 12, blocks)), 900);
  const names = NAMES.slice(0, count);
  const focused = focus && names.includes(focus) ? focus : null;
  const layout = useMemo(() => (focused ? { focus: focused } : ("grid" as const)), [focused]);
  const toggle = (id: string) => setFocus((old) => (old === id ? null : id));

  const viewports = names.map((id, i): StageViewport => ({
    id,
    scene: crowds[i].scene,
    timeline: crowds[i].timeline,
    minimized: resting && focused !== null && focused !== id,
    overlay: (
      <div className="lab3d-pod">
        <button aria-pressed={focused === id} onClick={() => toggle(id)}>
          {id}
        </button>
        <span data-testid={`fps ${id}`}>{stats?.viewportFps[id] ?? 0} fps</span>
      </div>
    ),
  }));

  return (
    <>
      <div className="lab3d-stage">
        <MultiStage3D
          ref={stage}
          {...settings}
          label="Four boards with rolling blocks"
          viewports={viewports}
          layout={layout}
          onPress={toggle}
          onFinish={(id) => moveOn(NAMES.indexOf(id))}
        />
      </div>
      <aside className="side-panel">
        <section>
          <h2>Boards</h2>
          <p className="hint">Each has its own timer. Click one to focus on it, and again to go back.</p>
          <div className="lab3d-buttons">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>
                {n}
              </button>
            ))}
          </div>
          <label className="row">
            <input type="checkbox" checked={blocks === 4} onChange={(e) => setBlocks(e.target.checked ? 4 : 1)} />
            Four blocks on each
          </label>
          <label className="row">
            <input type="checkbox" checked={resting} onChange={(e) => setResting(e.target.checked)} />
            Draw the small ones 5 times a second
          </label>
        </section>
        <Hud stats={stats} />
      </aside>
    </>
  );
}

export function LoadTest({ settings }: { settings: Settings }) {
  const stage = useRef<StageHandle>(null);
  const stats = useStageStats(stage);
  const [[board], moveOn] = useCrowds(() => [crowd(20, 15, 12)], 0);
  return (
    <>
      <div className="lab3d-stage">
        <MultiStage3D
          ref={stage}
          {...settings}
          label="300 tiles and 12 rolling blocks"
          viewports={[{ id: "load", scene: board.scene, timeline: board.timeline }]}
          onFinish={() => moveOn(0)}
        />
      </div>
      <aside className="side-panel">
        <section>
          <h2>Load</h2>
          <p className="hint">300 tiles and 12 blocks that never stop.</p>
        </section>
        <Hud stats={stats} />
      </aside>
    </>
  );
}
