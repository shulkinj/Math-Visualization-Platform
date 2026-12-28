import type { Cell, TaggedCue } from "../../core/engine3d";
import { MultiStage3D, type MultiStage3DProps, type StageViewport } from "./MultiStage3D";

type Shared = Omit<
  MultiStage3DProps,
  "viewports" | "layout" | "gap" | "onPick" | "onPickEntity" | "onPress" | "onCue" | "onFinish"
>;

export interface Stage3DProps extends Shared, Omit<StageViewport, "id" | "hidden" | "minimized"> {
  /** The viewport's name, for `ref`. */
  id?: string;
  onPick?(cell: Cell): void;
  onPickEntity?(entityId: string): void;
  onCue?(name: string, cue: TaggedCue): void;
  onFinish?(): void;
}

/** One 3D scene. The same as a MultiStage3D with a single viewport. */
export function Stage3D(props: Stage3DProps) {
  const {
    id = "main",
    scene,
    timeline,
    camera,
    background,
    description,
    overlay,
    onPick,
    onPickEntity,
    onCue,
    onFinish,
    ...rest
  } = props;
  return (
    <MultiStage3D
      {...rest}
      viewports={[{ id, scene, timeline, camera, background, description, overlay }]}
      onPick={onPick && ((_, cell) => onPick(cell))}
      onPickEntity={onPickEntity && ((_, entity) => onPickEntity(entity))}
      onCue={onCue && ((_, name, cue) => onCue(name, cue))}
      onFinish={onFinish && (() => onFinish())}
    />
  );
}
