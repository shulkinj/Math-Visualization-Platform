import { Coordinates, MovablePoint, Plot } from "mafs";
import { Scene2D, Stage } from "../../components/Stage";
import { Tex } from "../../components/Tex";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { C } from "../../theme/colors";
import meta from "./meta";

// Every param here gets a control automatically and is saved in share links.
const params = {
  k: { type: "number", label: "k", tex: "k", default: 1, min: -3, max: 3, step: 0.1 },
  p: { type: "point", label: "Point", default: [2, 1] },
} as const;

function Template({ params: p, setParam, isLocked }: VisualizationProps<typeof params>) {
  return (
    <Stage overlay={<Tex block style={{ position: "absolute", top: 16, left: 20 }}>{`y = ${p.k}x`}</Tex>}>
      <Scene2D>
        <Coordinates.Cartesian />
        <Plot.OfX y={(x) => p.k * x} color={C.BLUE} weight={4} />
        {!isLocked("p") && <MovablePoint point={p.p} color={C.YELLOW} onMove={(pt) => setParam("p", pt)} />}
      </Scene2D>
    </Stage>
  );
}

export default defineVisualization({ meta, params, Component: Template });
