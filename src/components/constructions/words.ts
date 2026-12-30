import { givenCount, isPoint, letterOf, type Spot, type Start, type Step } from "../../core/constructions";
import type { Construction } from "./useConstruction";

/** What things on the board are called, for the list of steps, the choices and screen readers. */
export function namesFor(start: Start, steps: readonly Step[]) {
  const letter = (id: number) => letterOf(start, steps, id);
  const curve = (made: object) => ("arcs" in made ? "arc" : "circle");
  const shape = (id: number): string => {
    const made = start.shapes[id - start.points.length] ?? steps[id - givenCount(start)];
    if (made?.make === "circle") return `the ${curve(made)} around ${letter(made.center)}`;
    if (made?.make !== "line") return "";
    const [a, b] = made.through.map(letter);
    return "extent" in made && made.extent === "segment" ? `segment ${a}${b}` : `line ${a}${b}`;
  };
  const crossed = ([a, b]: readonly [number, number]) => `${shape(a)} and ${shape(b)} cross`;
  return {
    letter,
    shape,
    step(step: Step, id: number): string {
      switch (step.make) {
        case "free":
          return `Point ${letter(id)}, placed by eye`;
        case "on":
          return `Point ${letter(id)}, by eye on ${shape(step.of)}`;
        case "cross":
          return `Point ${letter(id)}, where ${crossed(step.of)}`;
        case "line":
          return `Line through ${step.through.map(letter).join(" and ")}`;
        case "circle":
          return `${"arcs" in step ? "Arc" : "Circle"} around ${letter(step.center)}, as wide as ${step.width.map(letter).join(" to ")}`;
      }
    },
    spot(spot: Spot, spots: readonly Spot[]): string {
      if (spot.kind === "point") {
        const step = steps[spot.id - givenCount(start)] as Step | undefined;
        return `Point ${letter(spot.id)}${step && "at" in step ? ", placed by eye" : ""}`;
      }
      // Two things often cross twice, so say which one this is.
      const twin = spots.find((s) => s !== spot && s.kind === "crossing" && String(s.of) === String(spot.of));
      let where = "";
      if (twin) {
        const [x, y] = [spot.at[0] - twin.at[0], spot.at[1] - twin.at[1]];
        where = Math.abs(y) > Math.abs(x) ? (y > 0 ? "Upper: " : "Lower: ") : x > 0 ? "Right: " : "Left: ";
      }
      return `${where}where ${crossed(spot.of)}`;
    },
  };
}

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
