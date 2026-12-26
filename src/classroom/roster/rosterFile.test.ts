import { describe, expect, it } from "vitest";
import { csvText, parseCsv } from "../sheets/csv";
import { differences, pastedNames, readRoster, rosterText, sameNames, type Names } from "./rosterFile";

const [A, B] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
const classes = [
  { id: A, label: "Period 2" },
  { id: B, label: "Algebra, honors" },
];
const names: Names = { [A]: { 1: "Zoë Müller", 12: "O'Neil, Sam" }, [B]: { 3: '"Ace" Li' } };

describe("the roster file", () => {
  it("comes back the same", () => {
    const text = rosterText(names, classes);
    expect(text).toContain("Period 2,1,Zoë Müller,");
    expect(readRoster(text, classes)).toEqual(names);
    expect(sameNames(readRoster(text, classes)!, names)).toBe(true);
  });

  it("survives being edited in a spreadsheet", () => {
    // Semicolons, columns moved, ids lost, a class typed in different capitals, and blank lines.
    const edited = "Seat;Name;Class\r\n2;  Ana   Ruiz ;PERIOD 2\r\n;;\r\nx;Nobody;Period 2\r\n4;;Period 2\r\n";
    expect(readRoster(edited, classes)).toEqual({ [A]: { 2: "Ana Ruiz" } });
  });

  it("follows a class that was renamed, by its id", () => {
    const renamed = [{ id: A, label: "Period 7" }];
    expect(readRoster(rosterText(names, classes), renamed)?.[A]).toEqual(names[A]);
  });

  it("isn't just any file", () => {
    for (const text of ["", "hello", "Seat,Score\n1,2", "\u0000\u0001"]) expect(readRoster(text, classes)).toBeNull();
  });

  it("counts what's different", () => {
    expect(differences(names, { [A]: { 1: "Zoe Müller", 12: "O'Neil, Sam", 13: "New" } })).toBe(3);
    expect(differences({ [A]: { 1: "" } }, {})).toBe(0);
  });

  it("reads a pasted list", () => expect(pastedNames("Ana\r\n\n  Ben  Li \nCy")).toEqual(["Ana", "Ben Li", "Cy"]));
});

describe("CSV", () => {
  it("never holds a formula, and gives back what went in", () => {
    const nasty = ["=1+1", "+1", "-1", "@SUM(A1)", "\t=1", " =1", "'=1", "'quoted", "a\nb", 'say "hi"', "a,b", "ok"];
    const text = csvText([nasty, [1.5, -2, null, "x"]]);
    for (const line of text.split("\r\n")) for (const cell of line.split(",")) expect(cell).not.toMatch(/^"?[=+@\t]/);
    const [first, second] = parseCsv(text);
    expect(first).toEqual(nasty);
    expect(second).toEqual(["1.5", "-2", "", "x"]);
  });
});
