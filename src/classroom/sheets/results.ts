import type { Assignment, ClassDetail, HomeworkStatus, Override, SetSummary, SetWork } from "../../core/classApi";
import { dueFor, extraFor, gradebookValue, pointsFor, requiredSet, statusOf } from "../../core/homework";
import type { AnyPractice } from "../../core/practice";
import type { Cell } from "./csv";
import type { Look, Sheet, Styled } from "./xlsx";

export interface Result {
  status: HomeworkStatus;
  set: SetSummary | undefined;
  /** Every set, extra credit and earlier tries included. */
  sets: SetSummary[];
  override: Override | undefined;
  due: number;
  points: number | null;
  extra: ReturnType<typeof extraFor>;
}

/** One student's result on one assignment. The table, the spreadsheet and the student's page all come from this. */
export function resultFor(detail: ClassDetail, a: Assignment, seat: string, now: number): Result {
  const override = detail.overrides.find((o) => o.assignment === a.id && o.seat === seat);
  const sets = detail.sets.filter((s) => s.assignment === a.id && s.seat === seat);
  const set = requiredSet(sets, override?.restarts);
  return {
    status: statusOf(a, override, set, now),
    set,
    sets,
    override,
    due: dueFor(a, override),
    points: pointsFor(a, override, set, now),
    extra: extraFor(a.extra, sets),
  };
}

export const STATUS: Record<HomeworkStatus, { words: string; look: Look }> = {
  done: { words: "Done", look: "good" },
  late: { words: "Late", look: "late" },
  partly: { words: "Partly done", look: "late" },
  missing: { words: "Missing", look: "bad" },
  excused: { words: "Excused", look: "quiet" },
  "not-started": { words: "Not started", look: "quiet" },
};

export const statusWords = ({ status, set }: Pick<Result, "status" | "set">) =>
  status === "partly" && set ? `Partly done (${set.done} of ${set.count})` : STATUS[status].words;

export interface SheetOptions {
  assignments: Assignment[];
  /** Null leaves names out. */
  nameOf: ((seat: number) => string | null) | null;
  now: number;
}

const date = (at: number) => {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const dateAndTime = (at: number) => `${date(at)} ${new Date(at).toTimeString().slice(0, 5)}`;
const head = (value: string): Styled => ({ value, look: "head" });
const FORMS = { done: "done or not done", points: "points", percent: "percent" };

/** Who a row is about: the seat, and the name if wanted. */
const who = (options: SheetOptions) => ({
  heads: [head("Seat"), ...(options.nameOf ? [head("Name")] : [])],
  cells: (seat: number): Cell[] => [seat, ...(options.nameOf ? [options.nameOf(seat) ?? ""] : [])],
  widths: [6, ...(options.nameOf ? [24] : [])],
});

/** One row for each student, in the gradebook's order. First the status, then a block to copy into the gradebook. */
export function homeworkSheet(detail: ClassDetail, options: SheetOptions): Sheet {
  const { assignments, now } = options;
  const { heads, cells, widths } = who(options);
  const block = (note: string) => assignments.map((_, i) => (i === 0 ? { value: note, look: "quiet" as const } : null));
  return {
    name: "Homework",
    frozen: { rows: 3, columns: heads.length },
    widths: [...widths, ...assignments.map(() => 20), 3, ...assignments.map(() => 14)],
    rows: [
      [
        ...heads.map(() => null),
        ...block("What each student did"),
        null,
        ...block(`For the gradebook: ${FORMS[detail.gradebook]}`),
      ],
      [
        ...heads.map(() => null),
        ...assignments.map((a) => `Due ${date(a.dueAt)}`),
        null,
        ...assignments.map((a) => (detail.gradebook === "points" ? `Out of ${a.points}` : null)),
      ],
      [...heads, ...assignments.map((a) => head(a.title)), null, ...assignments.map((a) => head(a.title))],
      ...detail.seats.map((seat) => {
        const results = assignments.map((a) => resultFor(detail, a, seat.id, now));
        return [
          ...cells(seat.number),
          ...results.map((r): Styled => ({ value: statusWords(r), look: STATUS[r.status].look })),
          null,
          ...results.map((r, i) => gradebookValue(detail.gradebook, assignments[i], r.override, r.set, now)),
        ];
      }),
    ],
  };
}

/** Kept apart from the homework, because it can only add. */
export function extraSheet(detail: ClassDetail, options: SheetOptions): Sheet {
  const { heads, cells, widths } = who(options);
  const rows = options.assignments
    .filter((a) => a.extra)
    .flatMap((a) =>
      detail.seats.flatMap((seat) => {
        const { extra } = resultFor(detail, a, seat.id, options.now);
        return extra.finished ? [[...cells(seat.number), a.title, extra.finished, extra.counted, extra.points]] : [];
      }),
    );
  return {
    name: "Extra credit",
    frozen: { rows: 1, columns: 0 },
    widths: [...widths, 30, 14, 14, 14],
    rows: [[...heads, ...["Homework", "Sets finished", "Sets that count", "Extra points"].map(head)], ...rows],
  };
}

/** How much help each student needed. It doesn't change a grade. */
export function helpSheet(detail: ClassDetail, options: SheetOptions): Sheet {
  const { heads, cells, widths } = who(options);
  const rows = options.assignments.flatMap((a) =>
    detail.seats.flatMap((seat) => {
      const { set } = resultFor(detail, a, seat.id, options.now);
      if (!set?.answers) return [];
      const { done, count, correct, firstTry, answers, hintsUsed, longWay } = set;
      return [[...cells(seat.number), a.title, count, done, correct, firstTry, answers, hintsUsed, longWay]];
    }),
  );
  const titles = [
    "Homework",
    "Problems",
    "Done",
    "Right",
    "Right first time",
    "Tries in all",
    "Hints",
    "Took the long way",
  ];
  return {
    name: "Tries and help",
    frozen: { rows: 1, columns: 0 },
    widths: [...widths, 30, ...titles.slice(1).map(() => 12)],
    rows: [[...heads, ...titles.map(head)], ...rows],
  };
}

export function attemptsSheet(
  detail: ClassDetail,
  options: SheetOptions,
  work: SetWork[],
  practices: Readonly<Record<string, AnyPractice>>,
): Sheet {
  const { heads, cells, widths } = who(options);
  const place = new Map(detail.seats.map((s, i) => [s.id, { number: s.number, i }]));
  const order = new Map(options.assignments.map((a, i) => [a.id, { a, i }]));
  const known = work.filter((s) => place.has(s.seat) && order.has(s.assignment));
  known.sort(
    (x, y) =>
      order.get(x.assignment)!.i - order.get(y.assignment)!.i ||
      place.get(x.seat)!.i - place.get(y.seat)!.i ||
      x.startedAt - y.startedAt,
  );
  const rows = known.flatMap((s) => {
    const { a } = order.get(s.assignment)!;
    const practice = practices[a.activity];
    const kind =
      s.kind === "extra" ? `Extra credit ${s.number + 1}` : s.number ? `Homework, start ${s.number + 1}` : "Homework";
    return s.attempts.map((t) => [
      ...cells(place.get(s.seat)!.number),
      a.title,
      kind,
      t.index + 1,
      describe(practice, s.problems[t.index]),
      t.tryNumber,
      t.hints,
      t.checked.longWay ? "Right, the long way" : t.checked.correct ? "Right" : "Wrong",
      t.checked.detail ?? "",
      (t.checked.mistake && practice?.mistakes[t.checked.mistake]?.teacher) ?? "",
      t.seconds,
      dateAndTime(t.answeredAt),
    ]);
  });
  const titles = [
    "Homework",
    "Set",
    "Problem",
    "What it was",
    "Try",
    "Hints",
    "Result",
    "Answer",
    "Mistake",
    "Seconds",
    "When",
  ];
  return {
    name: "Every attempt",
    frozen: { rows: 1, columns: 0 },
    widths: [...widths, 26, 16, 9, 34, 6, 6, 18, 34, 34, 9, 17],
    rows: [[...heads, ...titles.map(head)], ...rows],
  };
}

/** A problem saved long ago may no longer suit the activity's code. */
export function describe(practice: AnyPractice | undefined, problem: unknown): string {
  try {
    return practice?.describe(problem) ?? "";
  } catch {
    return "";
  }
}

export const plainRows = (sheet: Sheet): Cell[][] =>
  sheet.rows.map((r) => r.map((c) => (c !== null && typeof c === "object" ? c.value : c)));

/** Such as "Period 2 homework 2027-01-15". Safe as a file's name. */
export const fileName = (label: string, what: string, now: number) =>
  `${label} ${what} ${date(now)}`
    .replace(/[^\p{L}\p{N} ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
