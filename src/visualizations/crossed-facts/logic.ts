/** How signs are stored. `write.ts` has what they look like. */
export type Sign = "+" | "-" | "x" | "/";

export interface Statement {
  /** The square it starts in. Squares are numbered along each row of the grid in turn. */
  at: number;
  down?: true;
  sign: Sign;
  /** Starts with its answer: 12 = 5 + 7. */
  first?: true;
}

export interface Crossing {
  /** Squares across the grid. */
  cols: number;
  /** Four, each a different fact about the same three numbers. */
  statements: Statement[];
  /** What each number square shows, along each row in turn. Null is for the student to fill in. */
  given: (number | null)[];
  /** The numbers to choose from. */
  tray: number[];
}

/** Every square of the grid. Undefined where there's no number square, and null where one is empty. */
export type Filled = readonly (number | null | undefined)[];

export const MOST_SIDE = 4;
/** The largest number a link or an answer can hold, either side of zero. */
export const MOST = 1999;

export const cellsOf = ({ cols }: { cols: number }, { at, down }: Statement) => {
  const step = down ? cols : 1;
  return [at, at + step, at + 2 * step];
};

/** The squares of a statement as if it were written with its answer last: 12 = 5 + 7 is 5, 7, 12. */
export function placesOf(grid: { cols: number }, s: Statement): [left: number, right: number, answer: number] {
  const [a, b, c] = cellsOf(grid, s);
  return s.first ? [b, c, a] : [a, b, c];
}

/** The squares that hold numbers, along each row in turn. */
export const squaresOf = (grid: Pick<Crossing, "cols" | "statements">) =>
  [...new Set(grid.statements.flatMap((s) => cellsOf(grid, s)))].sort((a, b) => a - b);

export const rowsOf = (grid: Pick<Crossing, "cols" | "statements">) =>
  Math.floor(squaresOf(grid).at(-1)! / grid.cols) + 1;

/** The grid as it starts out. */
export function startOf(grid: Crossing): Filled {
  const squares = squaresOf(grid);
  return Array.from({ length: rowsOf(grid) * grid.cols }, (_, cell) =>
    squares.includes(cell) ? grid.given[squares.indexOf(cell)] : undefined,
  );
}

/** The squares to fill in, along each row in turn. */
export const emptyOf = (grid: Crossing) => squaresOf(grid).filter((_, i) => grid.given[i] === null);

/** The grid with a number in each empty square. */
export function fillIn(grid: Crossing, numbers: readonly number[]): Filled {
  const empty = emptyOf(grid);
  return startOf(grid).map((n, cell) => (n === null ? numbers[empty.indexOf(cell)] : n));
}

export function work(left: number, sign: Sign, right: number): number {
  if (sign === "+") return left + right;
  if (sign === "-") return left - right;
  return sign === "x" ? left * right : left / right;
}

/** + and × put two parts together. − and ÷ undo them, and start with the total. */
export const joins = (sign: Sign) => sign === "+" || sign === "x";

export type Verdict = "right" | "false" | "twice" | null;

/** What's right about each statement: true, and not written twice. Null while a square is empty. */
export function judge(grid: Crossing, filled: Filled): Verdict[] {
  const read = grid.statements.map((s) => placesOf(grid, s).map((p) => filled[p]));
  return grid.statements.map(({ sign }, i) => {
    const [left, right, answer] = read[i];
    if (left == null || right == null || answer == null) return null;
    if (work(left, sign, right) !== answer) return "false";
    const same = grid.statements.some((s, j) => j !== i && s.sign === sign && read[j].join() === read[i].join());
    return same ? "twice" : "right";
  });
}

/** How many different numbers there are so far. A puzzle has exactly three. */
export const countNumbers = (filled: Filled) => new Set(filled.filter((n) => n != null)).size;

export const isSolved = (grid: Crossing, filled: Filled) =>
  judge(grid, filled).every((v) => v === "right") && countNumbers(filled) === 3;

/** The two parts and what they make. */
export interface Family {
  parts: [number, number];
  total: number;
}
export interface Answer extends Family {
  filled: number[];
}

/**
 * Whether three numbers make only their own four facts. With 2, 4 and 6, 4 − 2 = 2 is true as well, and with 2, 4 and
 * 8, 2 × 2 = 4 is. Then a puzzle could be filled in with something that isn't one of the four.
 */
export const isClear = (three: readonly number[], times: boolean) =>
  new Set(three).size === 3 && !three.some((n) => n === 0 || three.includes(times ? n * n : 2 * n));

/**
 * The ways to finish a puzzle, stopping at two. The signs show where the total goes in every statement, so only the
 * two parts can swap: one way round or the other for the two facts that join them, and for the two that undo them.
 */
export function solve(grid: Crossing): Answer[] {
  const start = startOf(grid);
  const joining = grid.statements.filter((s) => joins(s.sign));
  const undoing = grid.statements.filter((s) => !joins(s.sign));
  const times = joining[0]?.sign === "x";
  const found = new Map<string, Answer>();
  for (const swapJoining of [0, 1])
    for (const swapUndoing of [0, 1]) {
      /** 0 and 1 for the parts, and 2 for the total. */
      const kinds: number[] = [];
      let clash = false;
      const put = (cell: number, kind: number) => {
        clash ||= kinds[cell] !== undefined && kinds[cell] !== kind;
        kinds[cell] = kind;
      };
      [joining, undoing].forEach((pair, undo) =>
        pair.forEach((s, i) => {
          const [left, right, answer] = placesOf(grid, s);
          const one = i ^ (undo ? swapUndoing : swapJoining);
          put(undo ? right : left, one);
          put(undo ? answer : right, 1 - one);
          put(undo ? left : answer, 2);
        }),
      );
      const known: (number | undefined)[] = [undefined, undefined, undefined];
      start.forEach((n, cell) => {
        if (n == null || clash) return;
        clash = known[kinds[cell]] !== undefined && known[kinds[cell]] !== n;
        known[kinds[cell]] = n;
      });
      if (clash) continue;
      const [p, q, t] = known;
      const total = t ?? (p !== undefined && q !== undefined ? work(p, times ? "x" : "+", q) : undefined);
      const undo = times ? "/" : "-";
      const one = p ?? (total !== undefined && q !== undefined ? work(total, undo, q) : undefined);
      const other = q ?? (total !== undefined && p !== undefined ? work(total, undo, p) : undefined);
      // Fewer than two numbers showing could be anything.
      if (one === undefined || other === undefined || total === undefined) continue;
      const family = [one, other, total];
      const filled = start.flatMap((n, cell) => (n === undefined ? [] : [family[kinds[cell]]]));
      const whole = start.map((n, cell) => (n === undefined ? n : family[kinds[cell]]));
      if (family.every(Number.isInteger) && isClear(family, times) && isSolved(grid, whole))
        found.set(filled.join(), { parts: [one, other], total, filled });
    }
  return [...found.values()];
}

/** Which of the three numbers isn't showing, if one isn't. */
export function missingFrom(grid: Crossing, { parts, total }: Family): "part" | "total" | null {
  if (!grid.given.includes(total)) return "total";
  return parts.every((p) => grid.given.includes(p)) ? null : "part";
}

/** What someone gets by joining the numbers showing when a part is missing, or undoing when the total is. */
export function wrongWay(grid: Crossing, family: Family): number[] {
  const { parts, total } = family;
  const times = grid.statements.some((s) => s.sign === "x");
  const missing = missingFrom(grid, family);
  if (missing === null) return [];
  const [a, b] = missing === "total" ? parts : [total, parts.find((p) => grid.given.includes(p))!];
  const all =
    missing === "part" ? [work(a, times ? "x" : "+", b)] : [a, b].map((n) => work(n, times ? "/" : "-", a + b - n));
  return all.filter((n) => Number.isInteger(n) && ![...parts, total].includes(n));
}

/** Whether statements fit on the grid: joined up, and never two along the same row or down the same column. */
export function isLaidOut(grid: Pick<Crossing, "cols" | "statements">): boolean {
  const { cols, statements } = grid;
  const lines = statements.map(({ at, down }) => (down ? `down ${at % cols}` : `across ${Math.floor(at / cols)}`));
  if (new Set(lines).size !== lines.length) return false;
  if (statements.some(({ at, down }) => (down ? at + 2 * cols >= MOST_SIDE * cols : (at % cols) + 2 >= cols)))
    return false;
  const [head, ...rest] = statements.map((s) => cellsOf(grid, s));
  const joined = new Set(head);
  while (rest.length) {
    const next = rest.findIndex((cells) => cells.some((c) => joined.has(c)));
    if (next < 0) return false;
    rest.splice(next, 1)[0].forEach((c) => joined.add(c));
  }
  return true;
}

/**
 * A puzzle in a share link: squares across, statements, what's showing and the tray. A statement such as "4d-r" starts
 * in square 4, goes down, takes away and starts with its answer.
 */
export const writePuzzle = ({ cols, statements, given, tray }: Crossing) =>
  [
    cols,
    statements.map((s) => `${s.at}${s.down ? "d" : "a"}${s.sign}${s.first ? "r" : ""}`).join(","),
    given.map((n) => n ?? "?").join(","),
    tray.join(","),
  ].join(";");

const NUMBER = "-?[1-9]\\d{0,3}";
const LINK = new RegExp(
  `^[34];(\\d\\d?[ad][-+x/]r?,){3}\\d\\d?[ad][-+x/]r?;((${NUMBER}|\\?),){7,8}(${NUMBER}|\\?);(${NUMBER},){4,5}${NUMBER}$`,
);

/** Reads a puzzle from a share link, which anyone can edit. Null unless it makes sense and has exactly one answer. */
export function readPuzzle(text: string): Crossing | null {
  if (!LINK.test(text)) return null;
  const [cols, list, given, tray] = text.split(";");
  const grid: Crossing = {
    cols: Number(cols),
    statements: list.split(",").map((s) => {
      const [, at, way, sign, first] = /^(\d+)([ad])(.)(r?)$/.exec(s)!;
      return { at: Number(at), ...(way === "d" && { down: true }), sign: sign as Sign, ...(first && { first: true }) };
    }),
    given: given.split(",").map((n) => (n === "?" ? null : Number(n))),
    tray: tray.split(",").map(Number),
  };
  const signs = grid.statements
    .map((s) => s.sign)
    .sort()
    .join("");
  if (!["++--", "//xx"].includes(signs) || !isLaidOut(grid)) return null;
  if (squaresOf(grid).length !== grid.given.length || !grid.given.includes(null)) return null;
  if ([...grid.given, ...grid.tray].some((n) => n !== null && Math.abs(n) > MOST)) return null;
  const answers = solve(grid);
  if (answers.length !== 1 || new Set(grid.tray).size !== grid.tray.length) return null;
  return answers[0].filled.every((n) => grid.tray.includes(n)) ? grid : null;
}
