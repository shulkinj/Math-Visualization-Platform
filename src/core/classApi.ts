/**
 * What class mode's pages and its server say to each other. Types only, so the pages never import server code.
 * Students are seats: nothing here carries a student's name, in either direction. A nickname a student makes up is the
 * one exception, and only the student and their teacher get it until the teacher approves it.
 */
import type { NicknamePass } from "./nickname";
import type { Attempt } from "./practice/session";
import type { Checked } from "./practice/types";

/** Sent with every request that changes something. Other websites can't add it, which blocks forged requests. */
export const CLASS_HEADER = "x-class-mode";

export interface ClassSession {
  /** Null when nobody is signed in. */
  role: "teacher" | "student" | null;
  /** When this sign-in ends if nothing more is done, in milliseconds since 1970. */
  endsAt: number | null;
  /** The server's clock, because the computer's can be wrong. */
  now: number;
}

export interface SignedOut {
  /** Where to go next, to sign out of the login service too. */
  next: string | null;
}

export interface ClassError {
  error:
    | "not-set-up"
    | "signed-out"
    | "not-allowed"
    | "not-found"
    | "bad-request"
    | "server"
    /** Too many requests. Wait a minute. */
    | "slow-down"
    /** No card has this code. */
    | "wrong-code"
    /** Homework that isn't open yet, or has closed. */
    | "closed"
    /** A setting that can't change once students have started. */
    | "started"
    /** Not a nickname anyone may have, such as a rude word. */
    | "bad-nickname"
    /** Someone else in the class has it. */
    | "nickname-taken"
    /** Far more practice sets in one day than anyone would do. */
    | "enough-today";
}

// ---------- Classes ----------

/** What goes in the teacher's gradebook: done or not, points, or percent. */
export type GradebookForm = "done" | "points" | "percent";

export interface ClassSettings {
  /** Such as "Period 2". Students see it. */
  label: string;
  gradebook: GradebookForm;
  /** The last day of school. Everything is deleted 60 days later. */
  yearEnd: number;
}

export interface ClassInfo extends ClassSettings {
  id: string;
  seats: number;
  /** How many nicknames are waiting for the teacher. */
  waiting: number;
  /** Homework due lately, or still to come, that a student did surprisingly fast. See `paceFlag` in core/homework. */
  fast: number;
  /** The open homework that's due soonest. `students` leaves out anyone excused. */
  next: { title: string; dueAt: number; finished: number; students: number } | null;
}

export interface Workspace {
  id: string;
  createdAt: number;
  classes: ClassInfo[];
  /** Every approved nickname, for this teacher's games. Which seats they belong to isn't said. */
  nicknames: NicknamePass[];
}

export interface Seat {
  id: string;
  number: number;
  /** The nickname in use, which the teacher approved. */
  nickname: string | null;
  /** One waiting for the teacher to say yes or no. */
  proposed: string | null;
}

/** `remove` takes back one that was approved. */
export type NicknameDecision = "approve" | "refuse" | "remove";
export interface NicknameAnswer {
  seat: string;
  /** The nickname the teacher saw, in case the student has changed it since. */
  nickname: string;
  decision: NicknameDecision;
}

/** A student's own. */
export interface MyNickname {
  approved: NicknamePass | null;
  proposed: string | null;
  /** The teacher said no to the last one. */
  refused: boolean;
}

/** Shown once, to print. Only a scrambled version is kept. */
export interface Card {
  seat: number;
  code: string;
}

// ---------- Homework ----------

export type Late = "accept" | "close";

export interface ExtraCredit {
  /** For each set that counts. */
  points: number;
  /** The percent right on the first try, with no hint, for a set to count. */
  accuracy: number;
  /** The most sets that can count. */
  cap: number;
}

/** What can change at any time. */
export interface AssignmentDetails {
  title: string;
  /** Shown to students above the problems. */
  note: string;
  points: number;
  opensAt: number;
  dueAt: number;
  late: Late;
  extra: ExtraCredit | null;
}

/** What can't change once a student has started. */
export interface AssignmentWork {
  /** A mode's id, or null for an activity without modes. */
  mode: string | null;
  level: number;
  count: number;
}

/** An activity's settings, as `SharePayload` in core/share holds them. The page works out what they mean. */
export interface ActivitySettings {
  p?: Record<string, unknown>;
  lock?: string[];
  hide?: boolean;
}

export interface NewAssignment extends AssignmentDetails, AssignmentWork {
  classes: string[];
  activity: string;
  settings: ActivitySettings;
  /** Everyone gets the same problems, instead of each student their own. */
  sameForAll: boolean;
  targets: { seat: string; mode: string | null; level: number }[];
}

export interface Assignment extends AssignmentDetails, AssignmentWork {
  id: string;
  activity: string;
  sameForAll: boolean;
}

export interface Target {
  assignment: string;
  seat: string;
  mode: string | null;
  level: number;
}

/** What the teacher changed for one student. */
export interface OverrideValues {
  excused: boolean;
  dueAt: number | null;
  score: number | null;
}
export interface Override extends OverrideValues {
  assignment: string;
  seat: string;
  /** How many times the student was given a fresh set. */
  restarts: number;
}

export interface SetTotals {
  count: number;
  /** Problems finished with, right or not. */
  done: number;
  correct: number;
  /** Right on the first try, with no hint. */
  firstTry: number;
  /** Right, with a shorter way still to find. */
  longWay: number;
  answers: number;
  hintsUsed: number;
}
export interface SetSummary extends SetTotals {
  id: string;
  assignment: string;
  seat: string;
  kind: "required" | "extra";
  number: number;
  startedAt: number;
  finishedAt: number | null;
  /** Problems whose first answer came surprisingly fast. */
  fast: number;
  /** The middle time to a first answer, or null when there's none yet. */
  usualSeconds: number | null;
}

export interface ClassDetail extends ClassSettings {
  id: string;
  /** In the order of the teacher's gradebook. */
  seats: Seat[];
  /** By due date. */
  assignments: Assignment[];
  targets: Target[];
  overrides: Override[];
  sets: SetSummary[];
}

/** An answer as the teacher sees it. */
export interface SavedAttempt extends Attempt {
  seconds: number;
  answeredAt: number;
  receivedAt: number;
}
export interface SetWork extends SetSummary {
  mode: string | null;
  level: number;
  problems: unknown[];
  attempts: SavedAttempt[];
}
export interface WorkPage {
  sets: SetWork[];
  /** Ask again with this for the rest. Null at the end. */
  next: string | null;
}

// ---------- For students ----------

export type HomeworkStatus = "excused" | "done" | "late" | "partly" | "missing" | "not-started";

export interface StudentAssignment {
  id: string;
  activity: string;
  title: string;
  opensAt: number;
  dueAt: number;
  status: HomeworkStatus;
  /** No more work is taken. */
  closed: boolean;
  done: number;
  count: number;
  points: number;
  finishedAt: number | null;
  /** What it comes to, in the form the teacher's gradebook takes. Null when there's nothing to say yet. */
  result: string | number | null;
  /** Null until the homework is finished, or when there's none. */
  extra: (ExtraCredit & { finished: number; counted: number; underway: boolean }) | null;
}

export interface StudentHome {
  /** Stands for this student in the browser, so that waiting answers are never sent as someone else. */
  id: string;
  seat: number;
  classLabel: string;
  gradebook: GradebookForm;
  nickname: MyNickname;
  /** The server's clock, because a student's can be wrong. */
  now: number;
  assignments: StudentAssignment[];
  progress: StudentProgress;
}

/** What this student has saved, apart from homework that's still to do. Only answers count, never pages opened. */
export interface StudentProgress {
  /** Practice sets begun and not finished, the last one worked on first. */
  underway: { activity: string; mode: string | null; level: number; done: number; count: number }[];
  /** Activities with at least one finished set, homework included. */
  finished: string[];
  /** The activity last worked on, homework included. */
  last: string | null;
}

export interface StudentSet {
  id: string;
  /** The student's id, as in StudentHome. */
  student: string;
  activity: string;
  title: string;
  note: string;
  settings: ActivitySettings;
  /** "practice" is a set the student chose themself. It has no title or note. */
  kind: SetSummary["kind"] | "practice";
  tries: number | null;
  problems: unknown[];
  hints: number[];
  attempts: Attempt[];
}

/** One thing a student did, waiting to be saved. The server decides whether an answer is right. */
export interface Deed {
  /** Random, so sending it twice counts once. */
  key: string;
  problem: number;
  /** Hints taken on this problem so far. */
  hints: number;
  /** Null for taking a hint. */
  response: unknown;
  seconds: number;
  /** How long ago it happened, in milliseconds. Unlike a time, this is right even if the device's clock isn't. */
  ago: number;
}
export interface DeedsSaved {
  /**
   * For each deed. `checked` is null for a hint, or an answer that came after the problem was over. `closed` means it
   * was done after the homework closed, so it wasn't taken.
   */
  results: { key: string; checked: Checked | null; closed?: true }[];
}
