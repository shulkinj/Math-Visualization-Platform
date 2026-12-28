import { type ReactNode, type Ref, useCallback, useId, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { type Cell, describeScene, type LabelEntity, type Playback, type TaggedCue, type Tier, type View } from "../../core/engine3d"; // prettier-ignore
import { type EngineOptions, type EngineViewport, type Layout, type RendererChoice, StageEngine, type StageStats } from "./engine"; // prettier-ignore
import { Label3D } from "./Label3D";
import { useReducedMotion } from "./useReducedMotion";
import "./stage3d.css";

export interface StageViewport extends EngineViewport {
  /** What to tell someone who can't see it. By default, a plain list of what's in the scene. */
  description?: string;
  /** HTML to lay over this viewport, such as a name or a score. Only buttons and links in it catch clicks. */
  overlay?: ReactNode;
}

/** What a page can ask of a stage, through its `ref`. */
export interface StageHandle {
  /** Pause, seek, change speed or skip. Null if that viewport has no timeline. */
  playback(viewportId: string): Playback | null;
  /** The camera right now, for working out which way an arrow button should go. */
  view(viewportId: string): View | null;
  stats(): StageStats;
  /** Pretends the graphics driver crashed, for testing. */
  loseContext(milliseconds?: number): void;
}

export interface MultiStage3DProps {
  /** Up to 4. Each has its own scene, camera and timeline, and none affects another. */
  viewports: readonly StageViewport[];
  layout?: Layout;
  /** Pixels between viewports. */
  gap?: number;
  quality?: Tier | "auto";
  renderer?: RendererChoice;
  /** No shakes or particles, and short moves. Also on for anyone whose device asks for reduced motion. */
  calm?: boolean;
  /** What the picture is, for screen readers. */
  label?: string;
  /** A click or tap, and the cell under it. */
  onPick?(viewportId: string, cell: Cell): void;
  /** A click or tap on a solid marked `pickable`. `onPick` is called only when there's none there. */
  onPickEntity?(viewportId: string, entityId: string): void;
  /** A click or tap anywhere in a viewport. */
  onPress?(viewportId: string): void;
  onCue?(viewportId: string, name: string, cue: TaggedCue): void;
  /** A timeline reached its end. */
  onFinish?(viewportId: string): void;
  /** Which renderer is drawing, and why if it had to be the flat one. */
  onRenderer?(kind: "webgl" | "2d", why: string): void;
  className?: string;
  ref?: Ref<StageHandle>;
}

/** Draws up to four independent 3D scenes on one canvas. See docs/ENGINE3D.md. */
export function MultiStage3D(props: MultiStage3DProps) {
  const { viewports, layout = "grid", gap = 6, quality = "auto", renderer = "auto", label = "3D scene" } = props;
  const reduced = useReducedMotion();
  const calm = (props.calm ?? false) || reduced;
  const describedBy = useId();
  const host = useRef<HTMLDivElement>(null);
  const canvases = useRef<HTMLDivElement>(null);
  const engine = useRef<StageEngine | null>(null);
  const { onPick, onPickEntity, onPress, onCue, onFinish, onRenderer } = props;
  const options: EngineOptions = { viewports, layout, gap, quality, renderer, calm, label, describedBy, onPick, onPickEntity, onPress, onCue, onFinish, onRenderer }; // prettier-ignore
  const latest = useRef(options);

  useLayoutEffect(() => {
    latest.current = options;
    engine.current?.set(options);
  });

  // Labels and panels are attached before this runs, so it collects them itself.
  const panels = useRef(new Map<string, HTMLElement>());
  useLayoutEffect(() => {
    const made = new StageEngine(host.current!, canvases.current!, latest.current);
    engine.current = made;
    for (const [id, el] of panels.current) {
      made.setPanel(id, el);
      for (const child of el.querySelectorAll<HTMLElement>("[data-label]"))
        made.setLabelElement(id, child.dataset.label!, child);
    }
    return () => {
      engine.current = null;
      made.dispose();
    };
  }, []);

  useImperativeHandle(
    props.ref,
    () => ({
      playback: (id) => engine.current?.playback(id) ?? null,
      view: (id) => engine.current?.view(id) ?? null,
      stats: () => engine.current!.stats(),
      loseContext: (ms) => engine.current?.loseContext(ms),
    }),
    [],
  );

  return (
    <div
      ref={host}
      className={`stage3d ${props.className ?? ""}`}
      data-orbit={viewports.some((v) => v.camera?.orbit) || undefined}
    >
      <div ref={canvases} className="stage3d-canvases" />
      {viewports.map((v) => (
        <Panel key={v.id} id={v.id} engine={engine} panels={panels}>
          {v.scene
            .filter((e): e is LabelEntity => e.kind === "label")
            .map((e) => (
              <Label3D key={e.id} engine={engine} viewportId={v.id} label={e} />
            ))}
          {v.overlay}
        </Panel>
      ))}
      <div id={describedBy} className="stage3d-description">
        {viewports.map((v) => (
          <p key={v.id}>{v.description ?? describeScene(v.scene)}</p>
        ))}
      </div>
    </div>
  );
}

function Panel(props: {
  id: string;
  engine: React.RefObject<StageEngine | null>;
  panels: React.RefObject<Map<string, HTMLElement>>;
  children: ReactNode;
}) {
  const { id, engine, panels } = props;
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return;
      const all = panels.current;
      all.set(id, el);
      engine.current?.setPanel(id, el);
      return () => {
        all.delete(id);
        engine.current?.setPanel(id, null);
      };
    },
    [id, engine, panels],
  );
  return (
    <div ref={ref} className="stage3d-panel">
      {props.children}
    </div>
  );
}
