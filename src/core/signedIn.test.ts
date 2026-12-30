import { expect, it } from "vitest";
import { signedInAs, untilIn, untilValue } from "./signedIn";

it("knows who is signed in until the time is up", () => {
  const cookies = `x=1; class-until=${untilValue("student", 5000)}; y=2`;
  expect(signedInAs(cookies, 4999)).toBe("student");
  expect(signedInAs(cookies, 5000)).toBeNull();
  expect(untilIn(cookies)).toEqual({ role: "student", endsAt: 5000 });
});

it("ignores anything else", () => {
  for (const wrong of [
    "",
    "class-until=",
    "class-until=5000",
    "class-until=admin.5000",
    "class-until=student.x",
    "xclass-until=student.9",
  ])
    expect(signedInAs(wrong, 0), wrong).toBeNull();
});
