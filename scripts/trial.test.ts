/**
 * A trial run: 30 made-up students do their homework over a bad connection, some on two devices at once, and the
 * teacher's spreadsheet must match what they did. In memory with `npm test`, and on the Cloudflare Worker with a real
 * D1 database with `npm run test:worker`.
 */
import { expect, it } from "vitest";
import { practiceExamples } from "../server/testing/examples";
import { homework, testSite } from "../server/testing/site";
import type { Reply } from "../src/classroom/api";
import { attemptsSheet, extraSheet, helpSheet, homeworkSheet } from "../src/classroom/sheets/results";
import { readXlsx } from "../src/classroom/sheets/testing";
import { xlsxFile } from "../src/classroom/sheets/xlsx";
import { Outbox } from "../src/classroom/student/outbox";
import {
  CLASS_HEADER,
  type Card,
  type ClassDetail,
  type DeedsSaved,
  type SetWork,
  type StudentSet,
  type WorkPage,
} from "../src/core/classApi";
import { mulberry32 } from "../src/core/math/random";
import practice from "../src/visualizations/solving-equations/practice";

const STUDENTS = 30;
const COUNT = 4;
const worker = process.env.WORKER_CLASS;

/** Sends to the Worker if there is one, or to the same server in memory. */
function site() {
  const now = () => Date.now();
  if (!worker) {
    const { setup, send } = testSite();
    setup.now = now;
    const teacher = async () => cookieOf(await send("/auth/teacher", "", undefined, { as: "anyone" }));
    return { send, teacher };
  }
  const send = (path: string, cookie = "", body?: unknown) =>
    fetch(worker + path, {
      redirect: "manual",
      method: body === undefined ? "GET" : "POST",
      headers: { cookie, ...(body !== undefined && { origin: worker, [CLASS_HEADER]: "1" }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  return { send, teacher: async () => cookieOf(await send("/auth/teacher?as=teacher@example.com")) };
}
const cookieOf = (r: Response) => r.headers.get("set-cookie")!.split(";")[0];

function memory() {
  const kept = new Map<string, string>();
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
}

/** What a student will do on each problem: wrong answers first, then the right one. */
interface Plan {
  wrong: number;
  hints: number;
}

/** Odd seats go far too fast. */
const secondsFor = (seat: number) => (seat % 2 ? 2 : 60);

it("30 students finish over a bad connection, and the spreadsheet matches what they did", async () => {
  const { send, teacher } = site();
  const ok = async <T>(path: string, cookie: string, body?: unknown): Promise<T> => {
    const reply = await send(path, cookie, body);
    const said = (await reply.json()) as T;
    expect(reply.status, `${path}: ${JSON.stringify(said)}`).toBe(200);
    return said;
  };
  const cookie = await teacher();
  const { id } = await ok<{ id: string }>("/api/teach/classes", cookie, {
    ...{ label: "Trial", gradebook: "points", yearEnd: Date.now() + 1e10 },
  });
  const { cards } = await ok<{ cards: Card[] }>(`/api/teach/classes/${id}/seats`, cookie, { count: STUDENTS });
  const now = Date.now();
  const extra = { points: 2, accuracy: 100, cap: 1 };
  await ok(
    "/api/teach/assignments",
    cookie,
    homework([id], { count: COUNT, opensAt: now - 1e6, dueAt: now + 1e8, extra }),
  );
  const [assignment] = (await ok<ClassDetail>(`/api/teach/classes/${id}`, cookie)).assignments;

  const faults = { lost: 0, unheard: 0, twice: 0 };
  /** Does a whole set. With `devices` 2, both do the same problems at the same moment. */
  async function doSet(seat: number, code: string, kind: "required" | "extra", plans: Plan[], devices: number) {
    const signIn = await send("/api/class/sign-in", "", { code });
    expect(signIn.status).toBe(200);
    const mine = cookieOf(signIn);
    const set = await ok<StudentSet>(`/api/class/assignments/${assignment.id}/set`, mine, { kind });
    const { solve, wrong } = practiceExamples[set.activity];

    await Promise.all(
      Array.from({ length: devices }, async (_, device) => {
        const chance = mulberry32(seat * 100 + device + (kind === "extra" ? 50 : 0));
        const post = (deeds: unknown) => send(`/api/class/sets/${set.id}/deeds`, mine, { deeds });
        const box = new Outbox(set.student, {
          storage: memory(),
          stillMe: async () => true,
          now: Date.now,
          later: (run) => setTimeout(run, 1),
          send: async (_set, deeds): Promise<Reply<DeedsSaved>> => {
            const luck = chance();
            if (luck < 0.2) {
              faults.lost++;
              return { ok: false, problem: "offline" };
            }
            if (luck < 0.3) {
              faults.twice++;
              await Promise.all([post(deeds), post(deeds)]);
            }
            const reply = await post(deeds);
            if (luck > 0.85) {
              faults.unheard++;
              return { ok: false, problem: "offline" };
            }
            const said = (await reply.json()) as DeedsSaved & { error: "server" };
            return reply.ok ? { ok: true, data: said } : { ok: false, problem: said.error };
          },
        });
        for (const [problem, plan] of plans.entries()) {
          const p = set.problems[problem];
          const add = (response: unknown, hints: number, said: boolean | null) =>
            box.add({ set: set.id, problem, response, hints, seconds: secondsFor(seat), said });
          for (let h = 1; h <= plan.hints; h++) add(null, h, null);
          for (let w = 0; w < plan.wrong; w++) add(wrong(p)[0].response, plan.hints, false);
          add(solve(p), plan.hints, true);
          // Sometimes there's time to send, sometimes the next answer comes first.
          if (chance() < 0.5) await box.flush();
        }
        await expect.poll(() => box.get().waiting, { timeout: 30_000, interval: 5 }).toBe(0);
        // Closed and opened again: nothing is left to send.
        expect(box.waitingFor(set.id)).toEqual([]);
      }),
    );
  }

  const planFor = (seat: number, problem: number): Plan => ({
    wrong: seat % 3 === 0 ? (seat + problem) % 3 : 0,
    hints: seat % 5 === 0 && problem === 1 ? 2 : 0,
  });
  /** The last three seats: only started, never started, and never started but excused. */
  const [partly, never, excused] = [STUDENTS - 2, STUDENTS - 1, STUDENTS];
  const twoDevices = (seat: number) => seat % 4 === 0;
  await Promise.all(
    cards.map(async ({ seat, code }) => {
      if (seat === never || seat === excused) return;
      const plans = Array.from({ length: seat === partly ? 2 : COUNT }, (_, p) => planFor(seat, p));
      await doSet(seat, code, "required", plans, twoDevices(seat) ? 2 : 1);
      if (seat <= 5) await doSet(seat, code, "extra", Array(COUNT).fill({ wrong: seat === 5 ? 1 : 0, hints: 0 }), 1);
    }),
  );
  // The connection really was bad.
  for (const n of Object.values(faults)) expect(n).toBeGreaterThan(10);

  const seats = (await ok<ClassDetail>(`/api/teach/classes/${id}`, cookie)).seats;
  await ok(`/api/teach/assignments/${assignment.id}/seats/${seats[excused - 1].id}`, cookie, {
    ...{ excused: true, dueAt: null, score: null, restart: false },
  });
  const detail = await ok<ClassDetail>(`/api/teach/classes/${id}`, cookie);
  const work: SetWork[] = [];
  for (let after: string | null = null; ;) {
    const page: WorkPage = await ok(`/api/teach/classes/${id}/export`, cookie, { assignments: [assignment.id], after });
    work.push(...page.sets);
    after = page.next;
    if (!after) break;
  }
  const options = { assignments: [assignment], now: Date.now(), nameOf: (seat: number) => `Student ${seat}` };
  const book = readXlsx(
    xlsxFile([
      homeworkSheet(detail, options),
      extraSheet(detail, options),
      helpSheet(detail, options),
      attemptsSheet(detail, options, work, { "solving-equations": practice }),
    ]),
  );

  const all = Array.from({ length: STUDENTS }, (_, i) => i + 1);
  expect(book.Homework.slice(3)).toEqual(
    all.map((seat) => {
      const row = (status: string, points: number | string) => [seat, `Student ${seat}`, status, null, points];
      if (seat === excused) return row("Excused", "Excused");
      if (seat === never) return [seat, `Student ${seat}`, "Not started"];
      return seat === partly ? row("Partly done (2 of 4)", 5) : row("Done", 10);
    }),
  );
  expect(book["Extra credit"].slice(1)).toEqual(
    all.slice(0, 5).map((s) => [s, `Student ${s}`, "Homework 1", 1, s === 5 ? 0 : 1, s === 5 ? 0 : 2]),
  );

  const attempts = book["Every attempt"].slice(1);
  for (const seat of all.slice(0, partly)) {
    const count = seat === partly ? 2 : COUNT;
    const plans = Array.from({ length: count }, (_, p) => planFor(seat, p));
    const rows = attempts.filter((r) => r[0] === seat && r[3] === "Homework");
    // Each problem ends with exactly one right answer, and tries are numbered 1, 2, 3 with no gaps.
    for (const [p] of plans.entries()) {
      const tries = rows.filter((r) => r[4] === p + 1);
      expect(tries.map((r) => r[6])).toEqual(tries.map((_, i) => i + 1));
      expect(tries.map((r) => String(r[8]).startsWith("Right"))).toEqual(tries.map((_, i) => i === tries.length - 1));
      // Two devices can really give two wrong answers. One device gives exactly what was planned.
      if (!twoDevices(seat)) expect(tries.length).toBe(plans[p].wrong + 1);
    }
    const help = book["Tries and help"].find((r) => r[0] === seat)!;
    expect(help.slice(3, 6)).toEqual([COUNT, count, count]);
    expect(help[7]).toBe(rows.length);
    if (!twoDevices(seat)) {
      expect(help[6]).toBe(plans.filter((p) => !p.wrong && !p.hints).length);
      expect(help[8]).toBe(plans.reduce((n, p) => n + p.hints, 0));
      const first = Number(help[6]);
      const flag = first === COUNT ? "Very fast, all right" : first < (2 / 3) * COUNT ? "Rushing" : undefined;
      expect(help.slice(10)).toEqual([secondsFor(seat), ...(seat % 2 ? [COUNT, ...(flag ? [flag] : [])] : [0])]);
    }
  }
}, 60_000);
