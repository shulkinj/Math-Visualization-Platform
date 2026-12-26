import { expect } from "vitest";
import {
  CLASS_HEADER,
  type Card,
  type ClassDetail,
  type NewAssignment,
  type StudentSet,
} from "../../src/core/classApi";
import { practiceExamples } from "./examples";
import { cardProvider } from "../auth/cards";
import type { IdentityProvider } from "../auth/provider";
import { handleRequest, type ServerSetup } from "../handler";
import { memoryDatabase } from "./nodeSqlite";

export const SITE = "https://math.example";
export const DAY = 86_400_000;
export const START = Date.UTC(2027, 0, 11, 14);

/** Teachers sign in here just by saying who they are. Access itself is tested in server.test.ts. */
const anyTeacher: IdentityProvider = {
  id: "test",
  identify: async (r) => r.headers.get("as"),
  stillAllowed: async () => true,
};

/** A whole class mode in memory, for tests. */
export function testSite(options: Partial<ServerSetup> = {}) {
  const clock = { now: START };
  const { db, raw } = memoryDatabase();
  const setup: ServerSetup = {
    db,
    provider: anyTeacher,
    cards: cardProvider("a made-up key that is long enough"),
    now: () => clock.now,
    ...options,
  };
  const send = (path: string, cookie = "", body?: unknown, headers: Record<string, string> = {}) =>
    handleRequest(
      new Request(SITE + path, {
        method: body === undefined ? "GET" : "POST",
        headers: { cookie, ...(body !== undefined && { origin: SITE, [CLASS_HEADER]: "1" }), ...headers },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
      setup,
    );
  const ok = async <T = unknown>(path: string, cookie: string, body?: unknown): Promise<T> => {
    const reply = await send(path, cookie, body);
    const said = (await reply.json()) as T;
    expect(reply.status, `${path}: ${JSON.stringify(said)}`).toBe(200);
    return said;
  };
  const cookieFrom = (r: Response) => r.headers.get("set-cookie")!.split(";")[0];
  const teacher = async (name: string) => cookieFrom(await send("/auth/teacher", "", undefined, { as: name }));
  const student = async (code: string) => {
    const reply = await send("/api/class/sign-in", "", { code });
    expect(reply.status).toBe(200);
    return cookieFrom(reply);
  };

  /** A class with cards, ready to be given homework. */
  const classOf = async (cookie: string, count: number, label = "Period 2") => {
    const { id } = await ok<{ id: string }>("/api/teach/classes", cookie, {
      label,
      gradebook: "done",
      yearEnd: START + 150 * DAY,
    });
    const { cards } = await ok<{ cards: Card[] }>(`/api/teach/classes/${id}/seats`, cookie, { count });
    const detail = await ok<ClassDetail>(`/api/teach/classes/${id}`, cookie);
    return { id, cards, seats: detail.seats, detail: () => ok<ClassDetail>(`/api/teach/classes/${id}`, cookie) };
  };
  const assign = async (cookie: string, classes: string[], changes: Partial<NewAssignment> = {}) => {
    await ok("/api/teach/assignments", cookie, homework(classes, changes));
    const detail = await ok<ClassDetail>(`/api/teach/classes/${classes[0]}`, cookie);
    return detail.assignments.find((a) => a.title === (changes.title ?? "Homework 1"))!.id;
  };
  const open = (cookie: string, assignment: string, kind = "required") =>
    ok<StudentSet>(`/api/class/assignments/${assignment}/set`, cookie, { kind });
  return { clock, db, raw, setup, send, ok, teacher, student, classOf, assign, open };
}

export const homework = (classes: string[], changes: Partial<NewAssignment> = {}): NewAssignment => ({
  classes,
  activity: "solving-equations",
  title: "Homework 1",
  note: "",
  settings: {},
  mode: "avoid",
  level: 1,
  count: 3,
  points: 10,
  opensAt: START - DAY,
  dueAt: START + 2 * DAY,
  late: "accept",
  sameForAll: false,
  extra: null,
  targets: [],
  ...changes,
});

/** What a student sends for one problem: a right answer, or a wrong one with a mistake that has a name if possible. */
export function deed(set: Pick<StudentSet, "activity" | "problems">, problem: number, right = true, changes = {}) {
  const example = practiceExamples[set.activity];
  const wrong = right ? [] : example.wrong(set.problems[problem]);
  const response = right ? example.solve(set.problems[problem]) : (wrong.find((w) => w.mistake) ?? wrong[0]).response;
  return { key: crypto.randomUUID(), problem, hints: 0, response, seconds: 20, ago: 0, ...changes };
}
