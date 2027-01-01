# Adding an activity

## Start with the idea

Every activity is for exploring first:

1. Open with a question worth wondering about, not a rule.
2. Let students play before anything is explained.
3. Let them make a guess, then try to break it.
4. Ask why it must be true. The reason is the point, not the answer.
5. Bring in names and notation last.

Exploring has no scores. Checked practice comes after, as a separate mode, and students click rather than type.

## Build it

1. Copy `src/visualizations/_template/` to `src/visualizations/my-new-thing/`.
2. In `meta.ts`, set `id: "my-new-thing"` (it must match the folder name) and the title. Choose a `topic` and `subtopic` from [`src/core/topics.ts`](../src/core/topics.ts), or add a line there. Then put the id in `TEACHING_ORDER` in the same file, where it should be taught. `npm test` fails until it's there. If it becomes the first in its subject, the subject's opening question needs rewriting too.
3. In `index.tsx`, declare `params` and draw with Mafs components inside `<Stage><Scene2D>…</Scene2D></Stage>`.
4. In `thumbnail.tsx`, draw its [moving picture](#thumbnails). `npm test` fails without one.

It then appears on Learn, open to everyone. With [practice](PRACTICE.md#make-an-activity-assignable), it's on the Practice page too. Every param gets a control and is saved in share links. The full contract is in [the spec](../SPEC.md#5-the-visualization-module-contract).

**Helpers:** `C` and `ROLE` in `src/theme/colors.ts` for colors ([what each means](../SPEC.md)), `<Tex>` for math, and `useTween` with `smooth` in `src/core/animation.ts` for motion.

**Compass and ruler:** `core/constructions` and `components/constructions` are a board for any activity. A construction is a list of steps, not a picture, and `alwaysHolds` does those steps again on other starts, so a lucky drawing fails. The compass is set and swung by hand, so a circle can be drawn in part. That changes what's on the page and which crossings show, never what the checker says.

## Thumbnails

Every activity and every game has one, on its card. It plays when it scrolls into view, and again each time it's hovered or reached with the keyboard. On a touch screen it plays every time it comes back into view. A closed unit shows it small, and there it plays only when its own link is hovered or reached. The first activity's picture is also its subject's, on the first page. `draw(t)` returns what to show as `t` goes from 0 to 1, in an SVG 160 wide and 90 high.

- Show what students do, in the activity's own colors. **Don't give away an answer.**
- Keep to one idea and 5 seconds or less. It must be readable about 130 pixels wide, on a phone, and recognizable at 64.
- Make `t = 1` a good picture by itself. It rests there, and people with reduced motion see only that. Don't start blank.
- Import only from `components/thumbnail`, `core/easing`, `core/defineVisualization` and `theme/colors`, because each list loads all of its thumbnails at once.

## When something can't be done

**Nothing a student presses is met with silence.** Every limit, such as the smallest piece, the end of a dial or an unfinished answer, says why in a short note, and what to try instead. It's never sent or counted as an answer.

- For a button, use `WhyButton` from `src/components/why/` and pass `why`, the reason. It looks switched off, and says the reason when it's pressed.
- For dragging or clicking in the picture, call `say(text, place)` from `useWhy`, and put its `note` on the page.
- Keep `disabled` for the moment while something moves.
- Say what to do next: "40 pieces would be too small to see. Press Undo, or group them", not "Limit reached".
- Better still, don't offer a problem that can't be finished.

## Before it's done

- [ ] Every control tried at both of its ends, and every button pressed before it's ready: each says why
- [ ] Checked at Chromebook size (1366 × 768) and phone size
- [ ] `npm run perf`, if its picture draws a lot
- [ ] [Practice modes](PRACTICE.md#adding-an-activity) suggested to the teacher, if it has right and wrong answers
- [ ] Standards proposed, and confirmed by the teacher
- [ ] The teacher's private standards document updated
- [ ] Its line in [the roadmap](ROADMAP.md) updated
