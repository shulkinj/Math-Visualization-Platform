import { expect, it } from "vitest";
import { testSite } from "../server/testing/site";
import type { Card } from "../src/core/classApi";
import { afterRestore, COPY } from "./class-restore.mjs";

it("restores a class without bringing back deleted students or lost cards", async () => {
  const site = testSite();
  const { raw } = site;
  const ada = await site.teacher("ada");
  const kept = await site.classOf(ada, 3);
  const gone = await site.classOf(ada, 1, "Period 3");
  const homework = await site.assign(ada, [kept.id]);
  const removed = await site.assign(ada, [kept.id], { title: "Removed" });
  const early = await site.student(kept.cards[1].code);
  await site.open(early, homework);
  const before = Buffer.from(raw.serialize());

  const [first, second, third] = kept.seats;
  await site.ok(`/api/teach/classes/${kept.id}/delete-seats`, ada, { seats: [first.id] });
  await site.ok(`/api/teach/classes/${gone.id}/delete`, ada, {});
  await site.ok(`/api/teach/assignments/${removed}/delete`, ada, {});
  const { cards } = await site.ok<{ cards: Card[] }>(`/api/teach/classes/${kept.id}/cards`, ada, {
    seats: [second.id],
  });
  await site.ok(`/api/teach/classes/${kept.id}/seats`, ada, { count: 1 }); // Didn't exist at the earlier moment.

  const copied = { deletions: raw.prepare(COPY.deletions).all(), cards: raw.prepare(COPY.cards).all() };
  expect(copied.deletions).toHaveLength(4);
  raw.deserialize(before);
  raw.exec("PRAGMA foreign_keys = ON");
  raw.exec(afterRestore(copied).join(";\n"));

  // Each student who is left has their record, and nobody else does.
  const records = "SELECT id FROM students ORDER BY id";
  expect(raw.prepare(records).all()).toEqual(
    raw.prepare(records.replace("id FROM students", "student_id AS id FROM enrollments")).all(),
  );
  const again = await site.teacher("ada");
  const workspace = await site.ok<{ classes: { id: string; seats: number }[] }>("/api/teach/workspace", again);
  expect(workspace.classes).toMatchObject([{ id: kept.id, seats: 2 }]);
  const detail = await kept.detail().catch(() => null);
  expect(detail).toBeNull(); // The old session is over.
  const now = await site.ok<{ assignments: { id: string }[]; sets: unknown[] }>(`/api/teach/classes/${kept.id}`, again);
  expect(now.assignments.map((a) => a.id)).toEqual([homework]);
  expect(now.sets).toHaveLength(1);

  // The replaced card stays dead, its replacement works, and an untouched one still does.
  const tryCard = async (code: string) => (await site.send("/api/class/sign-in", "", { code })).status;
  expect(await tryCard(kept.cards[1].code)).toBe(403);
  expect(await tryCard(cards[0].code)).toBe(200);
  expect(await tryCard(kept.cards[2].code)).toBe(200);
  expect(await tryCard(kept.cards[0].code)).toBe(403);
  expect(third.number).toBe(3);
});

it("refuses to write anything that isn't an id", () => {
  const bad = { id: "x'; DROP TABLE users; --", tenant_id: "t", kind: "student", at: 1 };
  expect(() => afterRestore({ deletions: [bad], cards: [] })).toThrow("isn't an id");
});
