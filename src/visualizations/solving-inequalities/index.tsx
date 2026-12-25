import { SolverActivity, type SolverKind } from "../../components/solving";
import { parseInequality } from "../../core/algebra";
import { defineVisualization } from "../../core/defineVisualization";
import { INEQUALITY_MISTAKES } from "../../core/solving";
import type { VisualizationProps } from "../../core/types";
import { LEVELS } from "./levels";
import meta from "./meta";

const params = {
  equation: {
    type: "text",
    label: "Inequality",
    default: LEVELS[0].eq,
    hint: "Any linear inequality in x, e.g. 3x + 5 < 2x - 7, -2(x + 3) >= 14 or x/3 + 2 > 6. Type <= for ≤ and >= for ≥.",
  },
  showWhy: { type: "boolean", label: "Explain why each move works", default: true },
  showGraph: { type: "boolean", label: "Show the solutions on a number line", default: true },
  showPar: { type: "boolean", label: "Show the fewest possible moves", default: true },
  showStructure: { type: "boolean", label: "Underline each term (structure view)", default: false },
  freeMoves: { type: "boolean", label: "Allow any “both sides” move", default: true },
} as const;

const KIND: SolverKind = { noun: "inequality", read: parseInequality, levels: LEVELS, mistakes: INEQUALITY_MISTAKES };

const SolvingInequalities = (props: VisualizationProps<typeof params>) => <SolverActivity kind={KIND} {...props} />;

export default defineVisualization({ meta, params, Component: SolvingInequalities });
