import { expect, it } from "vitest";
import type { NicknameDecision, StudentHome, Workspace } from "../src/core/classApi";
import { testSite } from "./testing/site";

async function start() {
  const site = testSite();
  const ada = await site.teacher("ada");
  const c = await site.classOf(ada, 3);
  const students = await Promise.all(c.cards.map((card) => site.student(card.code)));
  const ask = (i: number, nickname: string | null) => site.send("/api/class/nickname", students[i], { nickname });
  const mine = async (i: number) => (await site.ok<StudentHome>("/api/class/home", students[i])).nickname;
  const answer = (answers: [i: number, nickname: string, decision: NicknameDecision][], who = ada) =>
    site.send(`/api/teach/classes/${c.id}/nicknames`, who, {
      answers: answers.map(([i, nickname, decision]) => ({ seat: c.seats[i].id, nickname, decision })),
    });
  const passes = async (who = ada) => (await site.ok<Workspace>("/api/teach/workspace", who)).nicknames;
  return { site, ada, c, students, ask, mine, answer, passes };
}

it("shows a nickname to nobody but the student and teacher until it's approved", async () => {
  const { site, ada, c, ask, mine, answer, passes } = await start();
  expect((await ask(0, "  Nova   Star ")).status).toBe(200);
  expect(await mine(0)).toEqual({ approved: null, proposed: "Nova Star", refused: false });
  expect(await mine(1)).toEqual({ approved: null, proposed: null, refused: false });
  expect((await c.detail()).seats[0]).toMatchObject({ nickname: null, proposed: "Nova Star" });
  expect((await site.ok<Workspace>("/api/teach/workspace", ada)).classes[0].waiting).toBe(1);
  expect(await passes()).toEqual([]);

  expect((await answer([[0, "Nova Star", "approve"]])).status).toBe(200);
  const { approved, proposed } = await mine(0);
  expect([approved?.name, proposed]).toEqual(["Nova Star", null]);
  // The same pass on both sides is what lets a game believe it.
  expect(await passes()).toEqual([approved]);
  expect((await c.detail()).seats[0]).toMatchObject({ nickname: "Nova Star", proposed: null });
});

it("keeps the approved one while another waits, and approves only what the teacher saw", async () => {
  const { ask, mine, answer, passes } = await start();
  await ask(0, "Nova");
  await answer([[0, "Nova", "approve"]]);
  const before = (await mine(0)).approved;
  await ask(0, "Comet");
  expect(await mine(0)).toEqual({ approved: before, proposed: "Comet", refused: false });
  // The student changes it after the teacher's page loaded.
  await ask(0, "Something Else");
  await answer([[0, "Comet", "approve"]]);
  expect(await mine(0)).toEqual({ approved: before, proposed: "Something Else", refused: false });
  await ask(0, null);
  expect(await mine(0)).toEqual({ approved: before, proposed: null, refused: false });

  await ask(0, "Comet");
  await answer([[0, "Comet", "approve"]]);
  expect((await mine(0)).approved!.pass).not.toBe(before!.pass);
  await answer([[0, "Comet", "remove"]]);
  expect(await mine(0)).toEqual({ approved: null, proposed: null, refused: true });
  expect(await passes()).toEqual([]);
});

it("forgets one the teacher refused", async () => {
  const { site, ask, mine, answer } = await start();
  await ask(0, "Zyxquor");
  await answer([[0, "Zyxquor", "refuse"]]);
  expect(await mine(0)).toEqual({ approved: null, proposed: null, refused: true });
  for (const table of ["nicknames", "audit_log"])
    expect(JSON.stringify(site.raw.prepare(`SELECT * FROM ${table}`).all())).not.toContain("Zyxquor");
  await ask(0, "Nova");
  expect((await mine(0)).refused).toBe(false);
});

it("turns down rude, odd and taken ones", async () => {
  const { ask, mine, answer } = await start();
  for (const bad of ["sh1t", "x", "x".repeat(17), "<b>Nova</b>"]) expect((await ask(0, bad)).status, bad).toBe(400);
  expect((await mine(0)).proposed).toBeNull();

  await ask(0, "Nova");
  await ask(1, "NOVA");
  // Two students asked at once: they can't both have it.
  const both = await answer([
    [0, "Nova", "approve"],
    [1, "NOVA", "approve"],
  ]);
  expect([both.status, await both.json()]).toEqual([409, { error: "nickname-taken" }]);
  await answer([[0, "Nova", "approve"]]);
  expect((await answer([[1, "NOVA", "approve"]])).status).toBe(409);
  expect((await ask(2, "nova")).status).toBe(409);
  // Asking for the one you have changes nothing.
  await ask(0, "Nova");
  expect(await mine(0)).toMatchObject({ approved: { name: "Nova" }, proposed: null });
});

it("lets only the class's own teacher decide", async () => {
  const { site, c, students, ask, mine, answer, passes } = await start();
  await ask(0, "Nova");
  const grace = await site.teacher("grace");
  expect((await answer([[0, "Nova", "approve"]], grace)).status).toBe(404);
  expect((await answer([[0, "Nova", "approve"]], students[0])).status).toBe(403);
  // Nor through a class of their own.
  const own = await site.classOf(grace, 1);
  const sneaky = { answers: [{ seat: c.seats[0].id, nickname: "Nova", decision: "approve" }] };
  expect((await site.send(`/api/teach/classes/${own.id}/nicknames`, grace, sneaky)).status).toBe(404);
  expect((await mine(0)).approved).toBeNull();
  await answer([[0, "Nova", "approve"]]);
  expect(await passes(grace)).toEqual([]);
});
