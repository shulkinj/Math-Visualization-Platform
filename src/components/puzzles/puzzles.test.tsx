import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { HintButton, NumberTray, Walkthrough } from ".";

/** How each piece starts out. */
const count = (html: string, text: string) => html.split(text).length - 1;

it("keeps the reason back until a question is answered", () => {
  const html = renderToStaticMarkup(
    <Walkthrough
      steps={[
        {
          prompt: "Which is even?",
          options: [
            { label: "Three", correct: false, feedback: "Try making pairs." },
            { label: "Four", correct: true, feedback: "Yes!" },
          ],
          why: "It makes pairs with none left over.",
        },
      ]}
    >
      New puzzle
    </Walkthrough>,
  );
  expect(html).toContain("Question 1 of 1");
  for (const early of ["pairs", "Yes!", "New puzzle"]) expect(html).not.toContain(early);
});

it("says which numbers are used and chosen, and is one stop for the Tab key", () => {
  const html = renderToStaticMarkup(
    <NumberTray
      label="Numbers to place"
      pieces={[{ text: "7", used: true }, { text: "7" }, { text: "×", name: "times" }]}
      picked={1}
      onPick={() => {}}
    />,
  );
  expect(count(html, 'aria-label="7, used"')).toBe(1);
  expect(count(html, 'aria-disabled="true"')).toBe(1);
  expect(count(html, 'aria-label="times"')).toBe(1);
  expect(count(html, 'aria-pressed="true"')).toBe(1);
  expect(count(html, 'tabindex="0"')).toBe(1);
});

it("doesn't show a hint before it's asked for", () => {
  expect(renderToStaticMarkup(<HintButton hint="Look at the top row" />)).not.toContain("top row");
});
