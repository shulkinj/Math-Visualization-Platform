import { memo, useCallback } from "react";
import type { LabelEntity } from "../../core/engine3d";
import { Tex } from "../Tex";
import type { StageEngine } from "./engine";
import { LABEL_COLOR } from "./look";

/** Words or math over a place in the scene. The engine moves it; React only draws what it says. */
export const Label3D = memo(function Label3D({
  engine,
  viewportId,
  label,
}: {
  engine: React.RefObject<StageEngine | null>;
  viewportId: string;
  label: LabelEntity;
}) {
  const ref = useCallback(
    (el: HTMLElement | null) => {
      engine.current?.setLabelElement(viewportId, label.id, el);
      return () => engine.current?.setLabelElement(viewportId, label.id, null);
    },
    [engine, viewportId, label.id],
  );
  return (
    <span
      ref={ref}
      data-label={label.id}
      className="stage3d-label"
      style={{ color: label.material?.color ?? LABEL_COLOR, fontSize: label.size ?? 18 }}
    >
      {label.tex ? <Tex>{label.text}</Tex> : label.text}
    </span>
  );
});
