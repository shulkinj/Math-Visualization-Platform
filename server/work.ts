/** Students' work: making a set, and checking and saving what they did. The server decides what's right. */
import type { Deed, DeedsSaved, StudentHome, StudentSet } from "../src/core/classApi";
import { dueFor, extraFor, gradebookValue, isClosed, requiredSet, statusOf } from "../src/core/homework";
import {
  applyAnswer,
  applyHints,
  paceOf,
  SET_SIZE,
  totalsOf,
  type AnyPractice,
  type Checked,
  type SetProgress,
} from "../src/core/practice";
import type { HomeworkPlace, NewSet, StoredSet, StudentData } from "./db/student";
import { PRACTICE } from "./practiceList";
import { Refused } from "./shape";

/** Far more extra sets than anyone would do, so a script can't fill the database. */
const MOST_EXTRA_SETS = 50;
const MOST_PRACTICE_A_DAY = 30;

export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export async function homeFor(data: StudentData, now: number): Promise<StudentHome> {
  const { seat, classLabel, gradebook, nickname, assignments, overrides, sets, progress } = await data.home();
  return {
    id: data.id,
    seat,
    classLabel,
    gradebook,
    nickname,
    now,
    progress,
    assignments: assignments.map((a) => {
      const o = overrides.find((x) => x.assignment === a.id);
      const mine = sets.filter((s) => s.assignment === a.id);
      const set = requiredSet(mine, o?.restarts);
      const { finished, counted, underway } = extraFor(a.extra, mine);
      return {
        id: a.id,
        activity: a.activity,
        title: a.title,
        opensAt: a.opensAt,
        dueAt: dueFor(a, o),
        status: statusOf(a, o, set, now),
        closed: isClosed(a, o, now),
        done: set?.done ?? 0,
        count: set?.count ?? a.count,
        points: a.points,
        finishedAt: set?.finishedAt ?? null,
        result: gradebookValue(gradebook, a, o, set, now),
        extra: a.extra && set?.finishedAt != null ? { ...a.extra, finished, counted, underway } : null,
      };
    }),
  };
}

const practiceFor = (activity: string): AnyPractice => {
  if (!Object.hasOwn(PRACTICE, activity)) throw new Refused("not-found");
  return PRACTICE[activity];
};

/** The set to work on now: the one already begun, or a new one. */
export async function openSet(
  data: StudentData,
  id: string,
  kind: HomeworkPlace["kind"],
  now: number,
): Promise<StudentSet> {
  const { assignment, settings, sharedSeed, work, override, sets } = await data.assignment(id);
  const required = requiredSet(sets, override?.restarts);
  const extras = sets.filter((s) => s.kind === "extra");
  if (kind === "extra" && (!assignment.extra || required?.finishedAt == null)) throw new Refused("not-allowed");
  const current = kind === "required" ? required : extras.find((s) => s.finishedAt === null);
  // Finished work can still be looked at after it closes.
  if (current?.finishedAt == null && isClosed(assignment, override, now)) throw new Refused("closed");

  let set: StoredSet;
  if (current) set = await data.set(current.id);
  else {
    if (extras.length >= MOST_EXTRA_SETS) throw new Refused("not-allowed");
    const practice = practiceFor(assignment.activity);
    // Everyone shares only the first set. Starting over, or extra credit, means new problems.
    const number = kind === "extra" ? extras.length : (override?.restarts ?? 0);
    const seed = kind === "required" && number === 0 && sharedSeed !== null ? sharedSeed : newSeed();
    const { mode, level } = work;
    const problems = practice.generate({
      seed,
      mode: mode ?? undefined,
      level,
      count: assignment.count,
      params: settings.p as Record<string, unknown> | undefined,
    });
    const made = { activity: assignment.activity, mode, level, seed, problems, tries: practice.tries };
    set = await data.addSet({ assignment: id, kind, number }, made);
  }
  return forStudent(data, set, { title: assignment.title, note: assignment.note, settings, kind });
}

/** The practice set to work on: the one already begun with this activity, mode and level, or a new one. */
export async function openPractice(
  data: StudentData,
  way: Pick<NewSet, "activity" | "mode" | "level">,
): Promise<StudentSet> {
  let set = await data.practice(way);
  if (!set) {
    if ((await data.practiceToday()) >= MOST_PRACTICE_A_DAY) throw new Refused("enough-today");
    const practice = practiceFor(way.activity);
    const seed = newSeed();
    const problems = practice.generate({ seed, mode: way.mode ?? undefined, level: way.level, count: SET_SIZE });
    await data.addPractice({ ...way, seed, problems, tries: practice.tries });
    set = await data.practice(way);
    if (!set) throw new Refused("server");
  }
  return forStudent(data, set, { title: "", note: "", settings: {}, kind: "practice" });
}

function forStudent(
  data: StudentData,
  set: StoredSet,
  about: Pick<StudentSet, "title" | "note" | "settings" | "kind">,
): StudentSet {
  return {
    id: set.id,
    student: data.id,
    activity: set.activity,
    ...about,
    tries: set.tries,
    problems: set.problems,
    hints: set.hints,
    attempts: set.attempts.map(({ index, response, checked, tryNumber, hints }) => ({
      index,
      response,
      checked,
      tryNumber,
      hints,
    })),
  };
}

/** Null for anything that isn't a real answer to this problem. */
function verdict(
  practice: AnyPractice,
  problem: unknown,
  raw: unknown,
): { response: unknown; checked: Checked } | null {
  try {
    const response: unknown = practice.parseResponse(raw);
    return response === null ? null : { response, checked: practice.check(problem, response) };
  } catch {
    return null;
  }
}

/** Checks and saves what a student did, in order. Sending the same thing again changes nothing. */
export async function saveDeeds(data: StudentData, id: string, deeds: Deed[], now: number): Promise<DeedsSaved> {
  for (let tries = 1; ; tries++) {
    const set = await data.set(id);
    // Practice the student chose never closes.
    const homework = set.assignment === null ? null : await data.assignment(set.assignment);
    const practice = practiceFor(set.activity);
    let progress: SetProgress = {
      count: set.count,
      tries: set.tries,
      index: 0,
      hints: set.hints,
      attempts: set.attempts,
    };
    const known = new Map(set.attempts.map((a) => [a.key, a.checked]));
    const added: StoredSet["attempts"] = [];
    let last = set.startedAt;

    const results = deeds.map((d): DeedsSaved["results"][number] => {
      const before = known.get(d.key);
      if (before) return { key: d.key, checked: before };
      const nothing = { key: d.key, checked: null };
      if (d.problem >= set.count) return nothing;
      // When it was done, not when it arrived: a lost connection doesn't make homework late.
      const answeredAt = Math.max(set.startedAt, now - d.ago);
      if (homework && isClosed(homework.assignment, homework.override, answeredAt)) return { ...nothing, closed: true };
      if (d.response === null) {
        progress = applyHints(progress, d.problem, d.hints);
        return nothing;
      }
      const said = verdict(practice, set.problems[d.problem], d.response);
      if (!said) return nothing;
      const next = applyAnswer(progress, d.problem, said.response, said.checked, d.hints);
      if (next.attempts.length > progress.attempts.length) {
        added.push({ ...next.attempts.at(-1)!, key: d.key, seconds: d.seconds, answeredAt, receivedAt: now });
        known.set(d.key, said.checked);
        last = Math.max(last, answeredAt);
        progress = next;
        return { key: d.key, checked: said.checked };
      }
      return nothing;
    });

    if (!added.length && progress.hints.every((h, i) => h === set.hints[i])) return { results };
    const totals = totalsOf(progress);
    const finishedAt = set.finishedAt ?? (totals.done === totals.count ? last : null);
    try {
      const pace = paceOf(practice, set.problems, [...set.attempts, ...added]);
      await data.save(set, added, progress.hints, totals, finishedAt, pace);
      return { results };
    } catch (e) {
      // Another device saved at the same moment. Look again, and apply these to the set as it is now.
      if (tries >= 5) throw e;
    }
  }
}
