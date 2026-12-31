import { isPoint, namesFor } from "../../core/constructions";
import type { Construction } from "./useConstruction";

/** What to do next with the tool in hand. */
export function nextMove({ tool, compass, chosen, start, steps }: Construction): string {
  const { letter } = namesFor(start, steps);
  const from = chosen !== null && isPoint(start, steps, chosen) ? letter(chosen) : null;
  switch (tool) {
    case "point":
      return "Choose a crossing for an exact point, or anywhere else to place one by eye.";
    case "line":
      return from ? `Now choose where the line from ${from} goes.` : "Drag from one point to another to draw a line.";
    case "compass":
      if (compass.center === null) return "Choose a center for the compass.";
      return compass.width
        ? `Drag around ${letter(compass.center)} to draw. To move the compass, choose another center.`
        : `Now open the compass from ${letter(compass.center)}. Choose how far.`;
    case "move":
      return from ? `Choose where ${from} should go, or use the arrow keys.` : "Drag a point. Exact ones follow along.";
  }
}
