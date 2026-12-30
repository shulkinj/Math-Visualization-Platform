import { expect, it } from "vitest";
import type { DeedsSaved, StudentHome, StudentSet } from "../src/core/classApi";
import { DAY, deed, testSite } from "./testing/site";

const FLIP = { activity: "flip-quest", mode: null, level: 1 };

async function classroom() {
  const site = testSite();
  const ada = await site.teacher("ada");
  const room = await site.classOf(ada, 2);
  const [one, two] = await Promise.all(room.cards.map((c) => site.student(c.code)));
  const start = (who: string, way: object = FLIP) => site.ok<StudentSet>("/api/class/practice", who, way);
  const send = (who: string, set: StudentSet, ...deeds: unknown[]) =>
    site.ok<DeedsSaved>(`/api/class/sets/${set.id}/deeds`, who, { deeds });
  const finish = async (who: string, set: StudentSet) => {
    for (let i = 0; i < set.problems.length; i++) await send(who, set, deed(set, i));
  };
  const progress = async (who: string) => (await site.ok<StudentHome>("/api/class/home", who)).progress;
  return { site, ada, room, one, two, start, send, finish, progress };
}

it("saves practice, and carries on from the same problem on another device", async () => {
  const { site, room, one, two, start, send, finish, progress } = await classroom();
  const set = await start(one);
  expect(set).toMatchObject({ activity: "flip-quest", kind: "practice", attempts: [] });
  expect(set.problems).toHaveLength(6);
  await send(one, set, deed(set, 0), deed(set, 1));

  const elsewhere = await site.student(room.cards[0].code);
  const again = await start(elsewhere);
  expect(again.id).toBe(set.id);
  expect(again.problems).toEqual(set.problems);
  expect(again.attempts.map((a) => a.index)).toEqual([0, 1]);
  expect((await start(two)).problems).not.toEqual(set.problems);

  await finish(elsewhere, again);
  expect(await progress(one)).toEqual({ underway: [], finished: ["flip-quest"], last: "flip-quest" });
  // Finished, so the next one is new.
  expect((await start(one)).id).not.toBe(set.id);
});

it("counts only answers as progress, with the last one worked on first", async () => {
  const { site, one, start, send, progress } = await classroom();
  const none = { underway: [], finished: [], last: null };
  expect(await progress(one)).toEqual(none);
  const first = await start(one);
  expect(await progress(one)).toEqual(none);
  // A hint isn't an answer.
  await send(one, first, { ...deed(first, 0), response: null, hints: 1 });
  expect(await progress(one)).toEqual(none);
  await send(one, first, deed(first, 0));
  site.clock.now += 1000;
  const other = await start(one, { ...FLIP, level: 2 });
  await send(one, other, deed(other, 0), deed(other, 1));
  const [a, b] = [
    { ...FLIP, done: 1, count: 6 },
    { ...FLIP, level: 2, done: 2, count: 6 },
  ];
  expect(await progress(one)).toEqual({ underway: [b, a], finished: [], last: "flip-quest" });
  site.clock.now += 1000;
  await send(one, first, deed(first, 1));
  expect((await progress(one)).underway[0]).toEqual({ ...a, done: 2 });
});

it("belongs to one student, and never shows as homework", async () => {
  const { site, ada, room, one, two, start, send } = await classroom();
  const set = await start(one);
  await send(one, set, deed(set, 0));
  expect((await site.send(`/api/class/sets/${set.id}/deeds`, two, { deeds: [deed(set, 1)] })).status).toBe(404);
  expect((await room.detail()).sets).toEqual([]);
  const hw = await site.assign(ada, [room.id]);
  expect((await room.detail()).sets).toEqual([]);
  // Homework makes a set of its own.
  expect((await site.open(one, hw)).id).not.toBe(set.id);
  // Deleted with the student.
  await site.ok(`/api/teach/classes/${room.id}/delete-seats`, ada, { seats: [room.seats[0].id] });
  expect(site.raw.prepare("SELECT * FROM practice_sets").all()).toEqual([]);
  expect(site.raw.prepare("SELECT * FROM attempts").all()).toEqual([]);
});

it("makes one set when two devices start at once", async () => {
  const { one, start } = await classroom();
  const sets = await Promise.all([start(one), start(one), start(one)]);
  expect(new Set(sets.map((s) => s.id)).size).toBe(1);
});

it("refuses what an activity doesn't offer, and far too many sets", async () => {
  const { site, room, one, start, finish } = await classroom();
  for (const way of [
    { ...FLIP, level: 9 },
    { ...FLIP, mode: "spot" },
    { ...FLIP, activity: "sign-flip" },
  ])
    expect((await site.send("/api/class/practice", one, way)).status).toBe(400);
  for (let i = 0; i < 30; i++) await finish(one, await start(one));
  const reply = await site.send("/api/class/practice", one, FLIP);
  expect([reply.status, await reply.json()]).toEqual([429, { error: "enough-today" }]);
  site.clock.now += DAY + 1;
  await start(await site.student(room.cards[0].code));
});
