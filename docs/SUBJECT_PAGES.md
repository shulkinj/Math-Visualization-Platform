# Subject pages

Make Learn and Practice easier to use as they grow: teaching order, subject cards first, units that fold inside a subject, one clear thing to do first, one Filters button, and pictures that play again. Keep the look, the activity cards and every shared link as they are.

Read first: README.md, SPEC.md, docs/ADDING_ACTIVITIES.md, src/core/topics.ts, src/core/registry.ts, src/app/Gallery.tsx, src/app/play/PlayPage.tsx, everything in src/app/site/, and src/components/thumbnail/Thumbnail.tsx. Start a branch from main called subjects-then-units. Below, a unit means a subtopic. Commit after each numbered part.

1. TEACHING ORDER
- Today listVisualizations sorts by title, so each unit is A to Z. Put the order of activities in one list of ids in src/core/topics.ts, and sort by it.
- Add a test that every activity is on the list exactly once, with a message that says where to add a new one. Say so in docs/ADDING_ACTIVITIES.md too.
- Arithmetic, units in this order: Fractions (fractions-explorer), Negatives & inverses (opposites-reciprocals), Order of operations (how-many-answers), Number puzzles (odd-sum-out, crossed-facts, signs-wanted).
- Algebra: Patterns & expressions (visual-patterns), Equations (solving-equations), Inequalities (sign-flip, flip-quest, solving-inequalities), Quadratics & factoring (tile-rectangles).
- Linear Algebra, then Calculus, as now.
- Logic: Proof (are-you-sure), then a new unit, Logic puzzles (knight-errands, moved from Arithmetic). Its id, links and saved work must not change.
- Say what's inside when naming a new unit: "Scatter plots & lines of fit", not "Patterns in pairs".

2. THE FIRST PAGE of Learn and of Practice
- One arched card for each subject, in the subject's color: the picture of its first activity, its name, how many activities it has, and a button for each unit.
- The picture and name are one button, which opens the subject. A unit's button opens the subject with that unit open, scrolls it to just below the line in part 3, and moves the keyboard focus to it.
- Three cards across for 5 or 6 subjects, four for more. One on a phone.
- Practice shows only subjects with a practice set.
- There's a search box, and no Filters button.

3. INSIDE A SUBJECT
- The title is the subject.
- A slim line stays under the top bar while the page scrolls. It always has "← All subjects", and adds the subject's name once the title has scrolled out of sight. It never covers a unit that was just opened or reached with Tab.
- Under the search box is one box with the first thing to do. It's hidden while searching.
  - On Learn it asks a question about the subject's first activity, with three answers to press. Pressing one marks it and shows a "Find out" button, which opens that activity. It never says which answer is right. Nothing is saved or sent.
  - On Practice, and for a subject with no question, it says "Start here" with the first activity there and a Start button.
  - "Find out" and "Start" are the only solid peach buttons on the page.
  - Make it one component. Phase 2.1 puts a signed-in student's own next step in the same place, so leave room for that, but don't build it.
  - Keep the questions beside the teaching order, with a test that each one's activity is first in its subject. If the order changes, the test should say which question to rewrite.
  - fractions-explorer: "Is one half plus one third the same as two fifths?" Yes / No / Not sure
  - visual-patterns: "Could you know how many dots are in figure 100 without drawing it?" Yes / No / Not sure
  - linear-transformation: "You know where two arrows land. Do you know where every other point lands?" Yes / No / Not sure
  - function-explorer: "A curve goes up, then down, then up again. How many times is it perfectly flat?" Once / Twice / Three times
  - are-you-sure: "Joining dots on a circle makes 2 regions, then 4, 8 and 16. What comes next?" 32 / Something else / Not sure
- Each unit is a row: a button with an arrow, its name and how many activities it has. While it's closed, links to its activities sit beside the button, in order, each with its small picture. Leave room after each name for a short mark, such as "Due Friday", which Phase 2.1 adds.
- Open, it shows today's cards, never more than three across. One or two cards keep the size that three have.
- Units start closed, except the one that was chosen. In a subject with three activities or fewer, or only one unit, they all start open. Count everything on Learn, so a subject starts the same way on Practice. Keep the three as a named constant.
- Opening one never closes another. Open all becomes Close all.
- Give it an address, such as #/?subject=algebra&unit=inequalities and the same on #/practice, so the Back button and shared links work. #/ and #/practice stay the first pages. Nothing about the student goes in the address.
- Going back from an activity returns to the same place with the same units open. Learn and Practice share which are open, for as long as the page is open.

4. FILTERS AND SEARCH, on Learn and Practice
- One Filters button beside the search box replaces the row of subject buttons. It shows inside a subject and while searching, not on the first page. It opens a list of subjects, each with its count. It never moves the page.
- Write it so a second filter, such as course, can be added later. It would then show on the first page too.
- When one is chosen, the button is lit and says so: "Filters: Algebra". Choosing closes the list. So do Escape, which returns the focus to the button, and a press anywhere else.
- Searching from any page shows every match, with its units open.
- Play keeps its row of buttons for kinds of games, and its layout. Only its pictures change, in part 5.

5. PICTURES THAT PLAY AGAIN, in Thumbnail.tsx
- Cards play when they come into view, and again on every hover or keyboard focus, on subject cards too. One that is playing finishes instead of starting over.
- With no mouse (hover: none), cards play each time they come back into view.
- The small pictures in the rows rest on their last frame, and play only when their own link is hovered or focused.
- A picture that leaves the screen stops at once and rests on its last frame. Closed units don't draw their large pictures.
- With reduced motion, everything stays on its last frame.
- No new packages. When nothing is playing, nothing asks for animation frames.

6. ACCESS
- Unit rows use the W3C accordion pattern: a real button as the only thing inside the heading, with aria-expanded and aria-controls. Activity links are outside the heading, in an ordered list.
- Everything works by keyboard, with a focus ring you can see. Closed cards can't be reached by Tab. Nothing depends on color alone.
- On a phone, closed rows show names without pictures, everything you press is at least 44 px tall, and nothing scrolls sideways at 360 px.

7. TESTS
- The order, the first page, each unit's button landing with its first card on the screen (1366 x 768 and 390 x 664), which subjects start open, on Learn and on Practice, the box with the first thing to do (all of it on the screen at both sizes, no Find out before a guess, and no request sent), the line with the subject's name after a jump, Open all, where Filters shows, searching, the Back button, and coming back from an activity. Play still shows its kinds of games. Update tests that expect cards or subject buttons to be showing.
- Moving pictures. Pause the background animation, and count which pictures change:
  - Seven seconds after opening, nothing moves and no frames are asked for.
  - Three hovers of a card, and of a small link, give three plays, and nothing else moves. Tab does the same. A hover during a play doesn't restart it.
  - With touch, a card scrolled away and back plays again, every time.
  - While scrolling the whole page with touch, no picture that's off the screen moves.
  - Small pictures never move by themselves, and never on a phone.
  - With reduced motion, nothing moves on hover, Tab or scrolling.
- A speed check, as npm run perf, not part of npm test: in Chrome, with the processor slowed 4 times, scroll down and back in 5 seconds, on Learn's first page at phone size, and on a subject with every unit open at 1366 x 768. Do each with and without reduced motion. Limits: 95% of frames within 20 ms, no task over 50 ms, and at most 25 percentage points more main-thread time than with reduced motion, with the background paused both times. Then report the total with the background playing. If a limit is missed, tell me the numbers before changing anything. Try 30 frames a second on touch screens first, then playing once a visit there.

8. FINISH
- Run npm test, npm run lint, npm run build, npm run test:e2e and npm run perf. Look at each page at both sizes.
- Update the thumbnail section of docs/ADDING_ACTIVITIES.md, docs/ROADMAP.md, and the README if it describes the lists.
- Commit on the branch, and show me a short summary with the speed numbers. Don't deploy or merge.
