import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MultiStage3D, Stage3D, type StageHandle } from "../../components/stage3d";
import { type CameraSpec, mulberry32 } from "../../core/engine3d";
import type { Play } from "./boards";
import { chase, type Chase, maze, neighbors, partyReplay, partyStart, partyTurn, programs } from "./planned";
import { Hud } from "./Hud";
import type { Settings } from "./settings";
import { useStageStats } from "./useStageStats";

const DEMOS = {
  "Block Party": Party,
  Replay,
  "Sealed Programs": Programs,
  "Mirror Maze": Maze,
  "Cops and Robber": Cops,
};
type Name = keyof typeof DEMOS;

/** What each planned 3D game needs from the engine, at its heaviest. */
export function PlannedGames({ settings }: { settings: Settings }) {
  const [name, setName] = useState<Name>("Block Party");
  const Demo = DEMOS[name];
  return (
    <Demo key={name} settings={settings}>
      <section>
        <h2>Planned games</h2>
        <p className="hint">Not the games: only what each would ask of the engine.</p>
        <div className="lab3d-buttons">
          {(Object.keys(DEMOS) as Name[]).map((n) => (
            <button key={n} aria-pressed={n === name} onClick={() => setName(n)}>
              {n}
            </button>
          ))}
        </div>
      </section>
    </Demo>
  );
}
type DemoProps = { settings: Settings; children: ReactNode };

function Frame(props: { stage: React.RefObject<StageHandle | null>; picture: ReactNode; children: ReactNode }) {
  const stats = useStageStats(props.stage);
  return (
    <>
      <div className="lab3d-stage">{props.picture}</div>
      <aside className="side-panel">
        {props.children}
        <Hud stats={stats} />
      </aside>
    </>
  );
}

const PODS = ["Gold", "Silver", "Bronze", "Copper"];

function Party({ settings, children }: DemoProps) {
  const stage = useRef<StageHandle>(null);
  const rand = useRef(mulberry32(5));
  const [pods, setPods] = useState(() => PODS.map(() => partyStart()));
  const [count, setCount] = useState(4);
  const turn = useCallback(
    (i: number) => setPods((all) => all.map((p, j) => (j === i ? partyTurn(p, rand.current) : p))),
    [],
  );
  useEffect(() => {
    // Staggered, because pods never wait for each other.
    const timers = PODS.map((_, i) => setTimeout(() => turn(i), 200 + 170 * i));
    return () => timers.forEach(clearTimeout);
  }, [turn, count]);
  return (
    <Frame
      stage={stage}
      picture={
        <MultiStage3D
          ref={stage}
          {...settings}
          label="Pods of eight blocks"
          viewports={PODS.slice(0, count).map((id, i) => ({ id, scene: pods[i].scene, timeline: pods[i].timeline }))}
          onFinish={(id) => turn(PODS.indexOf(id))}
        />
      }
    >
      {children}
      <div className="lab3d-buttons">
        {[1, 4].map((n) => (
          <button key={n} aria-pressed={n === count} onClick={() => setCount(n)}>
            {n} {n === 1 ? "pod" : "pods"}
          </button>
        ))}
      </div>
    </Frame>
  );
}

function Replay({ settings, children }: DemoProps) {
  const stage = useRef<StageHandle>(null);
  const level = useMemo(() => partyReplay(60, mulberry32(9)), []);
  const [time, setTime] = useState(0);
  const long = level.timeline!.duration;
  return (
    <Frame
      stage={stage}
      picture={
        <Stage3D ref={stage} {...settings} label="A replay of 60 turns" scene={level.scene} timeline={level.timeline} />
      }
    >
      {children}
      <label className="control">
        {time.toFixed(1)} of {long.toFixed(1)} s, {level.timeline!.tracks.length} moves
        <input
          type="range"
          min={0}
          max={long}
          step={0.01}
          value={time}
          onChange={(e) => {
            const playback = stage.current?.playback("main");
            playback?.pause();
            playback?.seek(+e.target.value);
            setTime(+e.target.value);
          }}
        />
      </label>
      <button onClick={() => stage.current?.playback("main")?.play()}>play</button>
    </Frame>
  );
}

/** Goes on to the next step whenever the one before is over. */
function useSteps(make: (step: number) => Play) {
  const [step, setStep] = useState(0);
  const play = useMemo(() => make(step), [make, step]);
  return [play, () => setStep((n) => n + 1)] as const;
}

function Programs({ settings, children }: DemoProps) {
  const stage = useRef<StageHandle>(null);
  const [play, next] = useSteps(programs);
  return (
    <Frame
      stage={stage}
      picture={<Stage3D ref={stage} {...settings} {...play} label="Crates on conveyors" onFinish={next} />}
    >
      {children}
    </Frame>
  );
}

function Maze({ settings, children }: DemoProps) {
  const stage = useRef<StageHandle>(null);
  const [play, next] = useSteps(maze);
  const [picked, setPicked] = useState("");
  return (
    <Frame
      stage={stage}
      picture={
        <Stage3D
          ref={stage}
          {...settings}
          {...play}
          label="Beams and mirrors"
          onFinish={next}
          onPickEntity={setPicked}
        />
      }
    >
      {children}
      <p data-testid="entity">{picked || "Click a mirror"}</p>
    </Frame>
  );
}

const AROUND: CameraSpec = {
  projection: "perspective",
  pitch: 20,
  yaw: 15,
  margin: 0.2,
  orbit: { yaw: Infinity, pitch: Infinity, under: true },
};

function Cops({ settings, children }: DemoProps) {
  const stage = useRef<StageHandle>(null);
  const rand = useRef(mulberry32(3));
  const [state, setState] = useState<Chase>(() => chase(null, 0, Math.random));
  const go = (id: string) => {
    const corner = Number(id.replace("corner", ""));
    if (neighbors(state.pawns[0]).includes(corner)) setState(chase(state, corner, rand.current));
  };
  return (
    <Frame
      stage={stage}
      picture={
        <Stage3D
          ref={stage}
          {...settings}
          label="Pawns on a dodecahedron"
          scene={state.scene}
          timeline={state.timeline}
          camera={AROUND}
          onPickEntity={go}
        />
      }
    >
      {children}
      <p data-testid="entity">Robber on corner {state.pawns[0]}</p>
      <p className="hint">Drag to look around. Click a yellow corner to move the robber.</p>
      <div className="lab3d-buttons">
        {neighbors(state.pawns[0]).map((n) => (
          <button key={n} onClick={() => go(`corner${n}`)}>
            Corner {n}
          </button>
        ))}
      </div>
    </Frame>
  );
}
