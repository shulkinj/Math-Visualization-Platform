import { describe, expect, it } from "vitest";
import type { Assignment, ClassDetail, GradebookForm, SetSummary } from "../../core/classApi";
import {
  classroomSheet,
  extraSheet,
  fileName,
  homeworkSheet,
  plainRows,
  resultFor,
  type SheetOptions,
} from "./results";
import { readXlsx } from "./testing";
import { columnName, xlsxFile } from "./xlsx";

describe("the Excel writer", () => {
  it("names columns as Excel does", () => {
    expect([0, 25, 26, 51, 52, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "AZ", "BA", "ZZ", "AAA"]);
  });

  it("gives back what went in, in the right cells", () => {
    const rows = [["Seat", "Name & <kind>", null, 'say "hi"'], [1, "Zoë  Ñandú 李", -2.5, ""], [], [null, null, 0]];
    expect(
      readXlsx(
        xlsxFile([
          { name: "One", rows },
          { name: "Two", rows: [["b"]] },
        ]),
      ),
    ).toEqual({
      One: [["Seat", "Name & <kind>", null, 'say "hi"'], [1, "Zoë  Ñandú 李", -2.5], [], [null, null, 0]],
      Two: [["b"]],
    });
  });

  it("never makes a formula, and drops characters Excel can't open", () => {
    const rows = [["=1+1", "+cmd|' /C calc'!A0", "@SUM(A1)", "a\u0000b\u000bc"]];
    expect(readXlsx(xlsxFile([{ name: "S", rows }])).S).toEqual([["=1+1", "+cmd|' /C calc'!A0", "@SUM(A1)", "abc"]]);
  });
});

const NOW = new Date(2027, 0, 20).getTime();
const homework = (id: string, changes: Partial<Assignment> = {}): Assignment => ({
  ...{ id, title: id, note: "", activity: "flip-quest", mode: null, level: 1, count: 4, points: 10, sameForAll: false },
  ...{ opensAt: 0, dueAt: new Date(2027, 0, 15, 23, 59).getTime(), late: "accept", extra: null },
  ...changes,
});
const work = (assignment: string, seat: string, changes: Partial<SetSummary> = {}): SetSummary => ({
  ...{ id: `${assignment}${seat}${changes.number ?? 0}`, assignment, seat, kind: "required", number: 0, count: 4 },
  ...{ done: 4, correct: 4, firstTry: 2, longWay: 0, answers: 7, hintsUsed: 1, startedAt: 1, finishedAt: 2 },
  ...{ fast: 0, usualSeconds: 20 },
  ...changes,
});
const detail = (gradebook: GradebookForm): ClassDetail => ({
  ...{ id: "c", label: "Period 2", gradebook, yearEnd: NOW },
  // The gradebook's order, not the seats'.
  seats: [
    { id: "s3", number: 3, nickname: null, proposed: null },
    { id: "s1", number: 1, nickname: null, proposed: null },
    { id: "s2", number: 2, nickname: null, proposed: null },
    { id: "s4", number: 4, nickname: null, proposed: null },
  ],
  assignments: [homework("A"), homework("B", { dueAt: NOW + 1e9, extra: { points: 1, accuracy: 75, cap: 1 } })],
  targets: [],
  overrides: [{ assignment: "A", seat: "s4", excused: true, dueAt: null, score: null, restarts: 0 }],
  sets: [
    work("A", "s1"),
    work("A", "s2", { done: 2, correct: 1, finishedAt: null }),
    work("A", "s3", { finishedAt: NOW - 1000 }),
    work("B", "s1"),
    work("B", "s1", { kind: "extra", firstTry: 3 }),
    work("B", "s1", { kind: "extra", number: 1, firstTry: 4 }),
    work("B", "s1", { kind: "extra", number: 2, firstTry: 2 }),
  ],
});
const options = (d: ClassDetail) => ({
  assignments: d.assignments,
  now: NOW,
  nameOf: (n: number) => (n === 1 ? "Ana" : null),
});

it.each([
  ["done", ["Done", null], ["Done", "Done"], ["Not done", null], ["Excused", null]],
  ["points", [10, null], [10, 10], [2.5, null], ["Excused", null]],
  ["percent", [100, null], [100, 100], [25, null], ["Excused", null]],
] as const)("lists homework in the gradebook's order, as %s", (form, three, one, two, four) => {
  const d = detail(form);
  const rows = plainRows(homeworkSheet(d, options(d)));
  expect(rows[2]).toEqual(["Seat", "Name", "A", "B", null, "A", "B"]);
  expect(rows.slice(3)).toEqual([
    [3, "", "Late", "Not started", null, ...three],
    [1, "Ana", "Done", "Done", null, ...one],
    [2, "", "Partly done (2 of 4)", "Not started", null, ...two],
    [4, "", "Excused", "Not started", null, ...four],
  ]);
});

it.each([
  ["done", [10, null], [10, 10], [0, null]],
  ["percent", [10, null], [10, 10], [2.5, null]],
] as const)("lists numbers by last name for Google Classroom, when marked as %s", (form, three, one, two) => {
  const d = detail(form);
  const names: Record<number, string> = { 1: "Ana Ruiz", 2: "Lee, Bo Kai", 3: "Cy Abbott" };
  const rows = (nameOf: SheetOptions["nameOf"]) => plainRows(classroomSheet(d, { ...options(d), nameOf }));
  expect(rows((n) => names[n] ?? null)).toEqual([
    ["Last name", "First name", "Seat", "A", "B"],
    ["Due", null, null, "2027-01-15", expect.any(String)],
    ["Points", null, null, 10, 10],
    ["Abbott", "Cy", 3, ...three],
    ["Lee", "Bo Kai", 2, ...two],
    ["Ruiz", "Ana", 1, ...one],
    ["", "", 4, "Excused", null],
  ]);
  expect(rows(null).slice(0, 4)).toEqual([
    ["Seat", "A", "B"],
    ["Due", ...["2027-01-15", expect.any(String)]],
    ["Points", 10, 10],
    [3, ...three],
  ]);
});

it("flags speed in homework and extra credit, but not in work that was started over", () => {
  const d = detail("done");
  const flags = (...sets: SetSummary[]) => resultFor({ ...d, sets }, d.assignments[0], "s4", NOW).flags;
  const rushed = { fast: 4, firstTry: 1 };
  expect(flags(work("A", "s4", rushed))).toEqual(["rushing"]);
  expect(flags(work("A", "s4"), work("A", "s4", { ...rushed, kind: "extra" }))).toEqual(["rushing"]);
  expect(flags(work("A", "s4"), work("A", "s4", { ...rushed, number: 1 }))).toEqual([]);
});

it("keeps extra credit apart, up to the most that can count", () => {
  const d = detail("points");
  expect(plainRows(extraSheet(d, options(d))).slice(1)).toEqual([[1, "Ana", "B", 3, 1, 1]]);
});

it("leaves names out completely when asked", () => {
  const d = detail("done");
  const text = JSON.stringify(homeworkSheet(d, { ...options(d), nameOf: null }));
  expect(text).not.toMatch(/Ana|Name/);
});

it("makes a file name from any class label", () => {
  expect(fileName("Period 2/3: Álgebra", "homework", NOW)).toBe("Period 2 3 Álgebra homework 2027-01-20");
});
