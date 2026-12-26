import { expect, test } from "@playwright/test";
import { answer, giveHomework, makeClass, newStudent, signInTeacher, TEACH } from "./class";

test("the teacher sees who went too fast, in two kinds, and students see nothing of it", async ({ page, browser }) => {
  await signInTeacher(page);
  const room = await makeClass(page, "Speed", 2);
  const id = await giveHomework(page, room.id);
  const students = await Promise.all(room.cards.map((c) => newStudent(browser, c.code)));
  const doAll = async (n: number, right: boolean) => {
    const s = students[n];
    await s.getByRole("link", { name: "Start" }).click();
    for (let i = 0; i < 3; i++) {
      await answer(s, id, i, right);
      await s.getByRole("button", { name: /Next problem|Finish/ }).click();
    }
    await expect(s.getByText("Saved", { exact: true })).toBeVisible();
    await expect(s.locator("body")).not.toContainText(/fast|rushing/i);
  };
  await doAll(0, true);
  await doAll(1, false);

  await page.goto(`${TEACH}/class/${room.id}`);
  await page.reload();
  const row = (seat: number) => page.getByRole("row", { name: new RegExp(`Seat ${seat}`) });
  await expect(row(1)).toContainText("Very fast, all right");
  await expect(row(2)).toContainText("Rushing");
  await expect(page.getByText("they never change points")).toBeVisible();
  await row(2).getByRole("link").click();
  await expect(page.getByText("(very fast)")).toHaveCount(3);
  await expect(page.getByText(/Usually \d+ s to a first answer/)).toBeVisible();
});
