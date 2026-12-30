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
2. In `meta.ts`, set `id: "my-new-thing"` (it must match the folder name) and the title. Choose a `topic` and `subtopic` from [`src/core/topics.ts`](../src/core/topics.ts), or add a line there.
3. In `index.tsx`, declare `params` and draw with Mafs components inside `<Stage><Scene2D>…</Scene2D></Stage>`.
4. In `thumbnail.tsx`, draw its [moving picture](#thumbnails). `npm test` fails without one.

It then appears on Learn, open to everyone. With [practice](PRACTICE.md#make-an-activity-assignable), it's on the Practice page too. Every param gets a control and is saved in share links. The full contract is in [the spec](../SPEC.md#5-the-visualization-module-contract).

**Helpers:** `C` and `ROLE` in `src/theme/colors.ts` for colors ([what each means](../SPEC.md)), `<Tex>` for math, and `useTween` with `smooth` in `src/core/animation.ts` for motion.

**Compass and ruler:** `core/constructions` and `components/constructions` are a board for any activity. A construction is a list of steps, not a picture, and `alwaysHolds` does those steps again on other starts, so a lucky drawing fails. The compass is set and swung by hand, so a circle can be drawn in part. That changes what's on the page and which crossings show, never what the checker says.

## Thumbnails

Every activity and every game has one, on its card. It plays once when it scrolls into view, and again under the mouse. `draw(t)` returns what to show as `t` goes from 0 to 1, in an SVG 160 wide and 90 high.

- Show what students do, in the activity's own colors. **Don't give away an answer.**
- Keep to one idea and 5 seconds or less. It must be readable about 130 pixels wide, on a phone.
- Make `t = 1` a good picture by itself. It rests there, and people with reduced motion see only that. Don't start blank.
- Import only from `components/thumbnail`, `core/easing`, `core/defineVisualization` and `theme/colors`, because each list loads all of its thumbnails at once.

## Before it's done

- [ ] Checked at Chromebook size (1366 × 768) and phone size
- [ ] [Practice modes](PRACTICE.md#adding-an-activity) suggested to the teacher, if it has right and wrong answers
- [ ] Standards proposed, and confirmed by the teacher
- [ ] The teacher's private standards document updated
- [ ] Its line in [the roadmap](ROADMAP.md) updated
