import { badStep, colOf, explore, rowOf, type Errands } from "./logic";

export interface Hint {
  text: string;
  /** It also draws the lines. */
  lines?: true;
}

/**
 * Hints for where the student is, the most useful first. When it might be impossible, none of them says whether it is.
 */
export function hintsFor(puzzle: Errands, path: readonly number[]): Hint[] {
  const { size, circles, last, maybe } = puzzle;
  const hints: Hint[] = [];
  const bad = badStep(puzzle, path);
  if (bad >= 0)
    hints.push({ text: `Look at the step to ${bad + 1}. Is it two squares one way, then one to the side?` });
  const route = bad < 0 && !maybe ? explore(puzzle, path).routes[0] : undefined;
  if (bad < 0 && !maybe && !route) {
    let back = path.length - 1;
    while (back > 0 && explore(puzzle, path.slice(0, back)).routes.length === 0) back--;
    hints.push({
      text: back ? `This way gets stuck. Go back to ${back}.` : "This way gets stuck. Try another first circle.",
    });
  }
  if (maybe)
    hints.push({
      text: "Every move switches between light and dark. How many circles of each color does the knight need?",
    });
  if (last !== undefined) hints.push({ text: "Start from the flag. Which circles could the knight have come from?" });
  hints.push({
    text: "The lines show every possible move. If a circle has only one line, when does the knight land there?",
    lines: true,
  });
  if (route && path.length < circles.length) {
    const next = route[path.length];
    hints.push({
      text: `Number ${path.length + 1} is in row ${rowOf(size, next) + 1}, column ${colOf(size, next) + 1}, counting from the top left.`,
    });
  }
  return hints;
}
