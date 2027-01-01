import { givenCount } from "./geometry";
import { letterOf, type Spot } from "./spots";
import type { Start, Step } from "./types";

/** What things on the board are called, for the list of steps, the choices and screen readers. */
export function namesFor(start: Start, steps: readonly Step[]) {
  const letter = (id: number) => letterOf(start, steps, id);
  const angle = ({ corner, sides: [a, b] }: { corner: number; sides: readonly [number, number] }) =>
    `${letter(a)}${letter(corner)}${letter(b)}`;
  const curve = (made: object) => ("arcs" in made ? "arc" : "circle");
  const shape = (id: number): string => {
    const given = start.shapes[id - start.points.length] as Start["shapes"][number] | undefined;
    const made: Step | Start["shapes"][number] | undefined = given ?? steps[id - givenCount(start)];
    if (made?.make === "circle") return `the ${curve(made)} around ${letter(made.center)}`;
    if (made?.make === "halve") return `the line halfway between ${made.between.map(letter).join(" and ")}`;
    if (made?.make === "split") return `the line that halves angle ${angle(made)}`;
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
        case "halve":
          return `Line that cuts ${step.between.map(letter).join(" to ")} in half, at a right angle`;
        case "split":
          return `Line that cuts angle ${angle(step)} in half`;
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
