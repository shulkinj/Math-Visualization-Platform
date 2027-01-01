import type { Card, ClassSession, DeedsSaved, SignedOut } from "../src/core/classApi";
import type { CardProvider } from "./auth/cards";
import type { IdentityProvider } from "./auth/provider";
import { clearUntil, CLEAR_COOKIES, endsAt, type sessions } from "./auth/sessions";
import type { ReportData } from "./db/reports";
import type { signInData } from "./db/signIn";
import type { StudentData } from "./db/student";
import type { TeacherData } from "./db/teacher";
import type { PER_MINUTE } from "./limits";
import { PRACTICE } from "./practiceList";
import { json as reply, redirect, withCookies } from "./replies";
import { MOST_COMMENT } from "../src/core/reports";
import { tidyName } from "../src/core/nickname";
import * as is from "./shape";
import { homeFor, newSeed, openPractice, openSet, saveDeeds } from "./work";

export interface Ready {
  people: ReturnType<typeof signInData>;
  provider: IdentityProvider;
  /** Refuses the request if student sign-in isn't set up. */
  cards: CardProvider;
  sessions: ReturnType<typeof sessions>;
  /** Refuses the request if there have been too many like it. */
  limit(what: keyof typeof PER_MINUTE, key: string): Promise<void>;
  address: string;
}
export interface Ask {
  request: Request;
  /** The ids in the address, by name. */
  ids: Record<string, string>;
  now: number;
  /** What was sent, once it's known to have exactly the right fields. */
  body<T>(shape: is.Shape<T>): Promise<T>;
}

interface At {
  method: "GET" | "POST";
  /** `:name` stands for a random id. Nothing else about a student may go in an address. */
  path: string;
}
export type Route = At &
  (
    | {
        /** Anyone may ask. The route must be safe for someone who isn't signed in. */
        who: "anyone";
        run(ask: Ask, ready: Ready): Promise<Response>;
      }
    | {
        /** Anyone, without even looking at who is signed in. Works where signing in isn't set up. */
        who: "guest";
        run(data: ReportData, ask: Ask): Promise<Response>;
      }
    | {
        who: "teacher";
        /** Gets data for the teacher's own classes only. */
        run(data: TeacherData, ask: Ask, ready: Ready): Promise<Response>;
      }
    | {
        who: "student";
        /** Gets data for the student's own seat only. */
        run(data: StudentData, ask: Ask, ready: Ready): Promise<Response>;
      }
  );

const DONE = { ok: true };
const MOST_SEATS = 60;
const DAY = 86_400_000;

// ---------- What each request may contain. There's no field for a name, only for a nickname. ----------

const seats = is.list(is.id, MOST_SEATS, 1);
const classSettings = {
  label: is.text(40, 1),
  gradebook: is.oneOf("done", "points", "percent"),
  yearEnd: is.time,
};
const work = { mode: is.orNull(is.text(40, 1)), level: is.whole(0, 99) };
const assignment = {
  ...work,
  title: is.text(80, 1),
  note: is.text(500),
  count: is.whole(1, 30),
  points: is.number(0, 1000),
  opensAt: is.time,
  dueAt: is.time,
  late: is.oneOf("accept", "close"),
  extra: is.orNull(is.object({ points: is.number(0, 1000), accuracy: is.whole(0, 100), cap: is.whole(1, 20) })),
  targets: is.list(is.object({ seat: is.id, ...work }), 600),
};
const newAssignment = is.object({
  ...assignment,
  classes: is.list(is.id, 10, 1),
  activity: is.text(60, 1),
  settings: (v) => is.json(8000)(v) as Record<string, unknown>,
  sameForAll: is.flag,
});
const deeds = is.object({
  deeds: is.list(
    is.object({
      key: is.id,
      problem: is.whole(0, 29),
      hints: is.whole(0, 99),
      response: is.json(20_000),
      seconds: is.whole(0, 3600),
      ago: is.whole(0, 30 * DAY),
    }),
    30,
    1,
  ),
});

const report = is.object({
  section: is.oneOf("learn", "practice", "play", "other"),
  // Only its form is checked, because the server has no list of lessons or games.
  item: is.orNull(is.slug),
  comment: is.paragraphs(MOST_COMMENT, 1),
});

const nicknames = is.object({
  answers: is.list(
    is.object({ seat: is.id, nickname: is.text(40, 1), decision: is.oneOf("approve", "refuse", "remove") }),
    MOST_SEATS,
    1,
  ),
});

/** Refuses a way of working that the activity doesn't have. */
function mustOffer(activity: string, ways: { mode: string | null; level: number }[]) {
  if (!Object.hasOwn(PRACTICE, activity)) throw new is.Refused("bad-request");
  const { levels, modes } = PRACTICE[activity];
  for (const { mode, level } of ways)
    if (!levels.some((l) => l.id === level) || !(modes ? modes.some((m) => m.id === mode) : mode === null))
      throw new is.Refused("bad-request");
}

/** Only what a share link may hold, in the shapes it holds them. */
function shareSettings(v: Record<string, unknown>) {
  const { p, lock, hide } = v;
  return {
    ...(p !== null && typeof p === "object" && !Array.isArray(p) && { p: p as Record<string, unknown> }),
    ...(Array.isArray(lock) && { lock: lock.filter((x) => typeof x === "string") }),
    ...(hide === true && { hide: true }),
  };
}

/** Everything the server answers. Each route says who may use it, and anything not listed is refused. */
export const ROUTES: Route[] = [
  {
    method: "GET",
    path: "/api/health",
    who: "anyone",
    run: async (_, { people }) => reply({ ok: await people.ready() }),
  },
  {
    // Doesn't count as activity, so a page left open can check without staying signed in.
    method: "GET",
    path: "/api/session",
    who: "anyone",
    run: async ({ request, now }, { sessions }) => {
      const session = await sessions.current(request);
      const said = reply<ClassSession>({ role: session?.role ?? null, endsAt: session && endsAt(session), now });
      return session ? said : withCookies(said, clearUntil(request));
    },
  },
  {
    method: "POST",
    path: "/api/sign-out",
    who: "anyone",
    run: async ({ request }, { sessions, provider }) => {
      const session = await sessions.current(request);
      await sessions.end(request);
      const next = session?.role === "teacher" ? (provider.signOutUrl ?? null) : null;
      return withCookies(reply<SignedOut>({ next }), CLEAR_COOKIES);
    },
  },
  {
    // The one page behind Cloudflare Access. Reaching it means Access let them through.
    method: "GET",
    path: "/auth/teacher",
    who: "anyone",
    run: async ({ request, now }, { people, provider, sessions }) => {
      const subject = await provider.identify(request);
      if (!subject) return redirect("/#/teach?problem=not-allowed");
      const teacher = await people.findOrAddTeacher(provider.id, subject, now);
      return withCookies(redirect("/#/teach"), await sessions.start(request, teacher, provider.id, subject));
    },
  },
  {
    method: "POST",
    path: "/api/class/sign-in",
    who: "anyone",
    run: async ({ request }, { people, cards, sessions, limit, address }) => {
      await limit("sign-in", address);
      const subject = await cards.identify(request);
      const student = subject && (await people.findStudent(cards.id, subject));
      if (!student) throw new is.Refused("wrong-code");
      return withCookies(reply(DONE), await sessions.start(request, student, cards.id, subject));
    },
  },

  {
    method: "POST",
    path: "/api/report",
    who: "guest",
    run: async (data, { body }) => {
      await data.add(await body(report));
      return reply(DONE);
    },
  },

  // ---------- Students ----------
  {
    method: "GET",
    path: "/api/class/home",
    who: "student",
    run: async (data, { now }) => reply(await homeFor(data, now)),
  },
  {
    method: "POST",
    path: "/api/class/assignments/:assignment/set",
    who: "student",
    run: async (data, { ids, now, body }) => {
      const { kind } = await body(is.object({ kind: is.oneOf("required", "extra") }));
      return reply(await openSet(data, ids.assignment, kind, now));
    },
  },
  {
    // Practice the student chose. Asked only when they press Start, never for looking at an activity.
    method: "POST",
    path: "/api/class/practice",
    who: "student",
    run: async (data, { body }) => {
      const way = await body(is.object({ activity: is.text(60, 1), ...work }));
      mustOffer(way.activity, [way]);
      return reply(await openPractice(data, way));
    },
  },
  {
    method: "POST",
    path: "/api/class/sets/:set/deeds",
    who: "student",
    run: async (data, { ids, now, body }) =>
      reply<DeedsSaved>(await saveDeeds(data, ids.set, (await body(deeds)).deeds, now)),
  },

  {
    // Asks the teacher for a nickname, or with null, takes the asking back.
    method: "POST",
    path: "/api/class/nickname",
    who: "student",
    run: async (data, { body }) => {
      const { nickname } = await body(is.object({ nickname: is.orNull(is.text(100)) }));
      if (nickname === null) await data.withdrawNickname();
      else {
        const tidy = tidyName(nickname);
        if (!tidy.ok) throw new is.Refused("bad-nickname");
        await data.proposeNickname(tidy.name);
      }
      return reply(DONE);
    },
  },

  // ---------- Teachers ----------
  {
    method: "GET",
    path: "/api/teach/workspace",
    who: "teacher",
    run: async (data) => reply(await data.workspace()),
  },
  {
    method: "POST",
    path: "/api/teach/classes",
    who: "teacher",
    run: async (data, { body }) => reply({ id: await data.addClass(await body(is.object(classSettings))) }),
  },
  {
    method: "GET",
    path: "/api/teach/classes/:class",
    who: "teacher",
    run: async (data, { ids }) => reply(await data.detail(ids.class)),
  },
  {
    method: "POST",
    path: "/api/teach/classes/:class",
    who: "teacher",
    run: async (data, { ids, body }) => {
      await data.editClass(ids.class, await body(is.object(classSettings)));
      return reply(DONE);
    },
  },
  {
    method: "POST",
    path: "/api/teach/classes/:class/seats",
    who: "teacher",
    run: async (data, { ids, body }, { cards }) => {
      const { count } = await body(is.object({ count: is.whole(1, MOST_SEATS) }));
      const made = await cards.make(count);
      const numbers = await data.addSeats(ids.class, made, MOST_SEATS);
      return reply<{ cards: Card[] }>({ cards: made.map((c, i) => ({ seat: numbers[i], code: c.code })) });
    },
  },
  {
    method: "POST",
    path: "/api/teach/classes/:class/cards",
    who: "teacher",
    run: async (data, { ids, body }, { cards }) => {
      const sent = await body(is.object({ seats }));
      const made = await cards.make(sent.seats.length);
      const numbers = await data.replaceCards(ids.class, sent.seats, made);
      return reply<{ cards: Card[] }>({ cards: made.map((c, i) => ({ seat: numbers[i], code: c.code })) });
    },
  },
  {
    method: "POST",
    path: "/api/teach/classes/:class/order",
    who: "teacher",
    run: async (data, { ids, body }) => {
      await data.reorder(ids.class, (await body(is.object({ seats }))).seats);
      return reply(DONE);
    },
  },
  {
    method: "POST",
    path: "/api/teach/classes/:class/nicknames",
    who: "teacher",
    run: async (data, { ids, body }) => {
      await data.decideNicknames(ids.class, (await body(nicknames)).answers);
      return reply(DONE);
    },
  },
  {
    method: "POST",
    path: "/api/teach/classes/:class/export",
    who: "teacher",
    run: async (data, { ids, body }) => {
      const sent = await body(is.object({ assignments: is.list(is.id, 500), after: is.orNull(is.id) }));
      return reply(await data.exportWork(ids.class, sent.assignments, sent.after));
    },
  },
  {
    method: "POST",
    path: "/api/teach/classes/:class/delete-seats",
    who: "teacher",
    run: async (data, { ids, body }) => {
      await data.deleteSeats(ids.class, (await body(is.object({ seats }))).seats);
      return reply(DONE);
    },
  },
  {
    method: "POST",
    path: "/api/teach/classes/:class/delete",
    who: "teacher",
    run: async (data, { ids }) => {
      await data.deleteClass(ids.class);
      return reply(DONE);
    },
  },
  {
    method: "POST",
    path: "/api/teach/delete-everything",
    who: "teacher",
    run: async (data) => {
      await data.deleteEverything();
      return reply(DONE);
    },
  },
  {
    method: "POST",
    path: "/api/teach/assignments",
    who: "teacher",
    run: async (data, { body }) => {
      const sent = await body(newAssignment);
      mustOffer(sent.activity, [sent, ...sent.targets]);
      await data.assign({ ...sent, settings: shareSettings(sent.settings) }, newSeed);
      return reply(DONE);
    },
  },
  {
    method: "POST",
    path: "/api/teach/assignments/:assignment",
    who: "teacher",
    run: async (data, { ids, body }) => {
      const sent = await body(is.object(assignment));
      mustOffer(await data.activityOf(ids.assignment), [sent, ...sent.targets]);
      await data.editAssignment(ids.assignment, sent);
      return reply(DONE);
    },
  },
  {
    method: "POST",
    path: "/api/teach/assignments/:assignment/delete",
    who: "teacher",
    run: async (data, { ids }) => {
      await data.deleteAssignment(ids.assignment);
      return reply(DONE);
    },
  },
  {
    method: "GET",
    path: "/api/teach/assignments/:assignment/seats/:seat",
    who: "teacher",
    run: async (data, { ids }) => reply(await data.work(ids.assignment, ids.seat)),
  },
  {
    method: "POST",
    path: "/api/teach/assignments/:assignment/seats/:seat",
    who: "teacher",
    run: async (data, { ids, body }) => {
      const { restart, ...values } = await body(
        is.object({
          excused: is.flag,
          dueAt: is.orNull(is.time),
          score: is.orNull(is.number(0, 1000)),
          restart: is.flag,
        }),
      );
      await data.override(ids.assignment, ids.seat, values, restart);
      return reply(DONE);
    },
  },
];
