/**
 * How an approved nickname gets from a class account into a game, when games never use the sign-in. Each approved
 * nickname has a random pass. The class pages leave the student's own in the student's browser, and all of a teacher's
 * in the teacher's. In a game the student's screen shows its pass to the teacher's, which looks for the same one.
 */
import type { NicknamePass } from "./nickname";

/** On the teacher's computer: every approved nickname in their classes, with no seats. */
const TEACHERS = "mvp.nicknames";
/** On a student's computer: their own. */
const MINE = "mvp.nickname";
/** As long as a student stays signed in without doing anything, so it isn't left for the next person. */
const KEEP_MS = 60 * 60_000;

const isPass = (v: unknown): v is NicknamePass =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as NicknamePass).name === "string" &&
  typeof (v as NicknamePass).pass === "string";

/** Null when it isn't there, isn't ours, or a school policy blocks storage. */
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Games then offer the usual names.
  }
}

export const saveApproved = (passes: NicknamePass[]) => write(TEACHERS, passes.length ? passes : null);
export function readApproved(): NicknamePass[] {
  const saved = read(TEACHERS);
  return Array.isArray(saved) ? saved.filter(isPass) : [];
}

export const saveMine = (mine: NicknamePass | null) =>
  write(MINE, mine && { name: mine.name, pass: mine.pass, until: Date.now() + KEEP_MS });
export function readMine(): NicknamePass | null {
  const saved = read(MINE);
  if (!isPass(saved)) return null;
  if ((saved as { until?: number }).until! > Date.now()) return { name: saved.name, pass: saved.pass };
  write(MINE, null);
  return null;
}
