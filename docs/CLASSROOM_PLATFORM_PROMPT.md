# Claude Code prompt: classroom accounts, assignments and mastery

_Written 2026-12-24. To use it, start a Claude Code session in this repo, in plan mode, and send:_

```
Read docs/CLASSROOM_PLATFORM_PROMPT.md and follow it. Do Phase 2.2 only.
```

_Run one phase per session and change the number each time. The order is 2.2, 2.5, 2.3, 2.4, 3.1, 3.2, 4. For 2.5, 3.1 and 3.2, send this instead:_

```
Read docs/CLASSROOM_PLATFORM_PROMPT.md and docs/CLASS_DATA_PLAN.md, and follow them. Do Phase 2.5 only.
Ask me its questions first, then show me a picture of the pages with made-up students, and wait for my approval before building them.
```

_Everything below is addressed to Claude Code._

**Status, 2027-01-01:** Phases 0 to 2 are built and on staging. Phase 2.0, [Subject pages](SUBJECT_PAGES.md), is live. Phase 2.1 is on staging and merged. Class mode is still off on the real site. Phase 2.2 is next, then 2.5, added on 2027-01-01: [Class data](CLASS_DATA_PLAN.md) says what a teacher sees about a class's work, and how it's built. The site plan of 2026-12-28 (Learn, Practice, Play and open practice, both built) and the Moonrise design are now part of this document. [The signed-in site](#the-signed-in-site) says how every signed-in page should look and work. The order of all work is in the [roadmap](ROADMAP.md).

---

## Your task

Add an optional signed-in **class mode** to this math visualization platform: student logins, assignments, freshly generated practice, mastery tracking, a student home page with collectibles, and results in spreadsheets. The first user is one teacher with their own classes. Other teachers, and later whole districts, may follow.

Class mode comes in two editions that share the same screens, rules and tables:

| | **Online edition** (build first) | **Local edition** (optional, later) |
|---|---|---|
| Runs on | Cloudflare, on the same site as today | The teacher's school computer |
| Students sign in with | Class cards the teacher hands out. School Google accounts are an optional extra | Class cards |
| Results are saved | **Automatically**, after every answer, from school or home | Automatically in class; through take-home codes from home |
| Student work is kept | In a cloud database, by seat number and **without names** | Only in one folder on that computer |
| Names are kept | Only on the teacher's computer | Only on the teacher's computer |
| Results go to | Spreadsheet files the teacher downloads and uses to fill in the gradebook by hand. Google export is an optional extra | The same spreadsheets |
| Needs | School approval to keep results in a cloud service | School Wi-Fi that lets student devices reach the teacher's computer |

A student never has to send, submit or bring in results as a separate step in the online edition. Class cards and downloaded spreadsheets must be complete and useful by themselves, for good: never make them depend on Google.

Do **only the phase named in the request**. If none is named, ask which one. Before writing code:

1. Read `SPEC.md` (section 7 is the design), `docs/PRIVACY.md`, `docs/GAME_DESIGN.md`, `docs/MULTIPLAYER.md`, `src/core/types.ts`, `src/core/share.ts`, `src/app/App.tsx`, `src/app/Viewer.tsx`, `relay/worker.ts` and `scripts/check-boundaries.mjs`.
2. Run `git status`. If there is uncommitted work you didn't make, stop and ask the teacher to commit it first.
3. Check that the earlier phases' "Done when" lists really hold.
4. Present a plan and wait for approval.

This document records decisions already made. Follow them. If the code or a vendor's current documentation contradicts one, say so and propose a change; don't work around it silently.

## What must not change

Guest use is a permanent feature, not a trial version of class mode.

- Every existing URL keeps working with no login: `#/`, `#/v/:id`, `#/v/:id?s=…`, `#/practice`, `#/practice/:id`, `#/game/:gameId`, `#/host/:gameId?`, `#/solo/:gameId?`, `#/play`, `#/play/:code`, `#/privacy`. Links already sent to students must open exactly as before, so `SharePayload` v1 stays decodable forever.
- **Visitors stay anonymous.** With nobody signed in, no page contacts `/api` or `/auth`, sets a cookie or records anything. Practice is open to everyone, and says throughout that a visitor's work isn't saved.
- **Games, shared links (`?s=`) and exported files never use the sign-in,** even in a signed-in browser.
- **What a student browses is never sent or recorded.** When someone is signed in, Learn and Practice may ask the class server one general question, "What's my homework and progress?" The request never names the page. Only assigned work and signed-in practice are saved.
- Nothing is locked away by signing in or out. Learn, Practice and Play are the same site for everyone.
- `npm run export` still makes one offline HTML file with no class-mode code in it.
- A static build on a host with no server still runs every visualization.
- Games still work with nicknames and no accounts, on Cloudflare and with `npm run relay:local`, which still writes nothing to disk. The relay still never stores names, moves or scores.
- A visualization with no practice support needs no changes to keep working.
- No third-party scripts, fonts, analytics or ads on any page. Sign-in uses a plain redirect, not a vendor's script.

Phase 0 wrote automated tests for these. They must pass in every later phase. Phase 2.1 changed one: a signed-in student's Learn and Practice now ask one general question, and nothing else does.

## Decisions

### Architecture

| Topic | Decision |
|---|---|
| Server code | New `server/` folder, written with standard `Request` and `Response` and no Node or Cloudflare features, so both editions run the same code. Each edition is a thin shell around it, just as `relay/node.ts` and `relay/worker.ts` are around `relayRoom.ts` |
| Database | Cloudflare D1. Create it with the `us` jurisdiction: **this can't be changed after creation**. Plain SQL migrations and one data layer behind a small driver, so the local edition can later use Node's built-in `node:sqlite` |
| Online shell | `relay/worker.ts` passes `/api/*` and `/auth/*` to `server/`; add both to `run_worker_first` in `wrangler.jsonc`. Same domain as today. Separate local, staging and production databases and secrets |
| Local shell | Only if the local edition is built: `npm run class:local`, serving the site, games and class mode on one port. `relay:local` stays as it is |
| Test data | Only made-up students, except in production or, later, the local edition's data folder |
| Client | New lazy-loaded `src/classroom/`. Leave it out of standalone builds the way `App.tsx` already leaves out `HostApp` and `PlayApp` |
| Routes | `#/class` (My work), `#/class/a/:assignmentId` (do an assignment), `#/teach/…` (My classes and its pages). `#/take-home` comes only with the local edition |
| No class server | On a site without one, `#/class` and `#/teach` explain that in a sentence |
| Development | The Vite dev server proxies `/api` and `/auth` to `wrangler dev` with a local D1 database, as it does `/relay` to the local relay |

Extend `scripts/check-boundaries.mjs`, which today scans only `src/` and `relay/`:

- `core/`, `components/`, `theme/`, `visualizations/`, `games/`, `multiplayer/` and `relay/` may not import `src/classroom/` or `server/`. The exceptions are the shells, `relay/worker.ts` and later the local one, which may import the `server/` entry point.
- `server/` may import `core/` and `visualizations/*/practice.ts`, and nothing else from a visualization.
- `src/classroom/` may import `core/`, `components/` and `theme/`. It finds activities through the registry.

### Saving results automatically

- Each answer is sent to the server when the student gives it. The server checks it, stores it, and only then does the page show "Saved". Finishing the last problem completes the assignment; there is no separate "send" step.
- If the connection drops, the student keeps working. Unsent answers wait in that browser and go by themselves when it returns, or the next time that student signs in there. Show "Not saved yet: keep this page open" until they do, and warn before closing or signing out with unsent work.
- Unsent answers on a shared computer are kept by seat, never shown to or sent as another student, and removed once saved. After 7 days they are cleared, whoever opens the site, and the student is warned of this while any are waiting.
- Work can start on one device and continue on another.

### Names stay on the teacher's computer

- The database knows "Period 2, Seat 12", never who that is. The server has no field for a name on a class-card seat, and refuses one if sent. The exception is a nickname the student makes up (below).
- The teacher types or pastes names on `#/teach`. They are kept in that browser and in a **roster file** the teacher saves on their computer. The page never uploads either. A test watches the network and proves it.
- **Reconnect to the roster file.** Where the browser supports it (Chrome and Edge, through the File System Access API), remember which file the teacher chose and read it again when they sign in, so edits to it show up. The browser may ask for permission first, and only after a click: offer one "Reconnect roster" button, and use the saved copy until then. If the file and the saved copy differ, say so and let the teacher choose; never overwrite either silently. If the file was moved or deleted, keep the saved copy and say so. Other browsers use the saved copy, or the teacher opens the file.
- **Nicknames are approved first.** _Built 2026-12-28._ A student can ask for a nickname on My work. Only they and their teacher see it until the teacher approves it. Then it shows on the student's page, and they can choose it in games. Refused ones are deleted. Games learn it from a random pass left in each browser, never from the sign-in: see `core/nicknamePass.ts`.
- **Hide names when signed out.** Show names only during a teacher session. When it ends, by signing out, running out of time or in another tab, remove them from the page at once, including from open menus, print views and the page title. Pressing Back must not bring them back. The saved copy stays on the computer, so tell the teacher plainly that this doesn't replace locking it, and offer "Remove names from this browser" for a shared computer.
- To use another computer, or after clearing the browser, the teacher opens the roster file again. Without it, everything still works and shows seat numbers.
- Teacher pages and spreadsheets are put together in the teacher's browser, which joins names to seats there.
- Ask the teacher to keep the roster file off shared drives and to keep a second copy. If it's lost, the paper seat list still works.

### Spreadsheets

- "Download spreadsheet" makes a dated Excel file (`.xlsx`) in the teacher's browser. Offer `.csv` too.
- **Homework tab, the one that matters most:** one row per student in gradebook order, one column per assignment, showing done, partly done, late, missing or excused. A second block shows the result in the form the teacher chose for the class, so a column can be copied straight into the gradebook: done or not done, points, percent, or (from Phase 3) standards.
- Other tabs: Extra credit, Common mistakes (2.5), Skills (3.1), Every attempt, and What each column means (2.5). Every answer also comes as a CSV, practice included (2.5). [Details](CLASS_DATA_PLAN.md#spreadsheets)
- The teacher can reorder seats to match the gradebook, choose a class, dates and assignments, and leave names out.
- Treat every cell as text or a number, never a formula.

### The local edition (optional, Phase 7)

Everything in this section applies only to the local edition. It's for a school that won't allow results in a cloud service.

The teacher runs `npm run class:local`, opens `#/teach` on their own computer, and students open the address it prints.

**Where data lives**
- One folder: the database, its backups and the spreadsheets. By default it's outside the project, in the computer's normal application-data location, so it can never be committed to git. The teacher can choose another.
- Check whether the folder is inside iCloud Drive, OneDrive, Google Drive or Dropbox. If so, stop and explain that files there are copied off the computer, and continue only if the teacher confirms.
- The local server makes no outgoing connections at all. A test proves it.
- Back up the database to the same folder each day it's used, keeping 14. Offer "Copy backup to…" for a USB drive, since losing the computer otherwise loses everything. Restoring is one button.
- Show a reminder if FileVault or BitLocker disk encryption is off, where that can be checked. Don't add a separate encryption key: stored beside the file it would protect nothing.

**Students and names**
- Local cards carry no web address or QR link, because the computer's network address can change. The teacher's page shows today's address, large, with one QR code for the whole class.
- Names may be kept in the local database. They are still never sent to a student's device.

**Who can open what**
- Teacher pages and their API answer only to `localhost`: check the connection's address **and** the `Host` header, and require a random key included in the link printed at startup. A student device on the network must get "not found".
- The network connection is plain `http`, because a local address can't easily have a trusted certificate. Someone skilled on the same Wi-Fi could read a seat's traffic. So never send a name, never send another seat's data, and state this limit in the privacy page.
- Browsers turn off `crypto.subtle` and `Secure` cookies on such addresses. Use `src/multiplayer/sha256.ts`, moved to `core/`, for hashing in the browser. The session cookie is `HttpOnly` and `SameSite=Strict`.

**Homework: take-home codes**

Students at home can't reach the teacher's computer, and it may be off. So:

1. The teacher shares one take-home link per assignment, on the ordinary public site. Everything needed is in the link after `#`, like a share link today. It holds no student information.
2. The student types their class card's code. The page works out their own problem set from that code and the assignment. Nothing is sent anywhere. Progress is kept in that browser until it's turned in.
3. At the end the page shows a **take-home code** to copy or save as a small file: seat number, assignment and responses, compressed. No name.
4. Next time in class, the student pastes it on their `#/class` page. This can't be automatic: the public site and the teacher's computer are different addresses, so browsers keep their storage apart. The teacher can also paste or open many at once.
5. The teacher's computer rebuilds that seat's problems and runs `check` on every response. It ignores any score in the code, refuses a code made for another seat, and accepts the same code only once.

To make step 5 possible, store a per-seat seed key derived from the card code when the card is made. Replacing a card must still accept homework begun with the old one for that assignment. Completion times from home come from the student's device, so mark them "reported".

**Spreadsheets** are the same, saved into the data folder without overwriting earlier ones, with an option to save one whenever the server stops.

**Keeping it dependable**
- Survive sudden sleep, a closed lid or a crash without losing an answer that was confirmed to a student. Show students "Saved" only once it's on disk.
- Explain in plain words when students can't connect, reusing the table in `docs/MULTIPLAYER.md`.

### Practice: how an activity becomes assignable

Today activities check answers inside React components and report to nobody. Add an optional file, `src/visualizations/<id>/practice.ts`: pure, no React or DOM, so the same code runs in the browser and on the server.

```ts
export default definePractice({
  skills: ["ineq.flip-when-negative"],           // ids from the skill catalogue
  levels: [{ id: 1, label: "Whole numbers" }],
  modes: [{ id: "spot", label: "Spot the mistake", about: "…" }],  // optional: other ways to work on the same levels
  generate({ seed, mode, level, count, params }) {},   // → Problem[]; same input, same output
  parseResponse(raw) {},                         // untrusted JSON → Response | null
  check(problem, response) {},                   // → { correct, skills, mistake?, detail? }
});
```

- Use `streamFor` in `src/core/math/random.ts` for chance. Never `Math.random()` or `Date.now()`.
- **The server decides correctness.** It creates each set, stores the generated problems with it, and runs `check` on the submitted response. The browser never sends a score. It checks answers itself first, with the same code, so students get feedback without a connection; if the server disagrees, its verdict is kept and shown. Where an activity is a series of moves, the response is the list of moves and `check` replays them.
- Stored problems make old work readable even after a generator changes.
- `mistake` is a short id for a recognizable error, such as `added-denominators`. This is what tells a teacher something useful, so define the common ones for each activity.
- The component gets one new optional prop, `practice` (current problem, position in the set, `submit`, `useHint`). When it's undefined, the activity behaves exactly as it does today.
- Vite's `import.meta.glob` doesn't exist in the Worker's bundle. Generate a static list of `practice.ts` files with a script, and have a test fail when it is out of date.
- The generator ships to the browser, so a determined student could work out answers with developer tools. That is acceptable for classwork. Say so in the docs, and don't call this suitable for high-stakes tests.

What each activity needs:

| Activity | Existing code to build on | Work needed |
|---|---|---|
| `flip-quest` | `makePredictItems`, `answerFor` in `core/numberline`: already seeded | Smallest job. **Do this first** |
| `fractions-explorer` | `parseProblem`, `applyMove`, `isDone`, `answer`, `fewestMoves` in its `logic.ts` | Generator by topic and difficulty; replay moves |
| `solving-inequalities` | As `solving-equations`, with a graph and stories | Built 2026-12-25 |
| `how-many-answers` | Order of operations | Built 2026-12-26 |
| `solving-equations` | `core/algebra`: moves, `status`, `shortestPath` | Generator; a JSON form of moves that can be replayed |
| `tile-rectangles` | `findRectangles`, `checkLevel` in `core/tiles` | Generator, including impossible sets; check the final board or "can't be done" |
| `visual-patterns` | `core/patterns`: `analyzeGrouping` and polynomials | A real pattern generator; only three patterns are built in |
| `opposites-reciprocals` | `addJump`, `applyStretch`, `same` in its `logic.ts` | Generator for starting numbers; replay moves |
| `sign-flip`, `function-explorer`, `linear-transformation` | None: these are for exploring | Assignable to **explore**: done or not done. Never feed mastery |

"Fewest moves" is feedback, never part of a grade. A long correct path is correct, in every mode, "Shortest path" included. It is saved with a separate mark, `longWay`, which mastery uses (below).

### Assignments and extra credit

- **Any activity can be assigned:** to explore, as a practice set, or both in order. Exploring ends with "I'm done", which counts as done or not done, never as mastery.
- **To anyone:** a whole class, some students, or one who was absent, with their own due date. Everyone else shows "Not assigned", never missing, and their grade isn't affected. Never ask or store why a student was chosen, and don't tell the student it's extra.
- An assignment is an activity, its settings (the same `p`, `lock`, `hide` and `t` values a share link holds, resolved **in the page** by the existing `resolveParams` and `isLocked`; the server stores them with limits on size and shape only), a mode if the activity has modes, a level, number of problems, who it's for, open and due dates, late policy, and points. Add "Assign to a class" beside "Share with students"; don't replace sharing.
- **Different work for different students:** one assignment can give chosen students another mode or level. Students see only their own, and nothing on their page says it is easier or harder.
- Each student gets their own seed, so neighbours see different numbers. The teacher can choose one shared set instead.
- Progress saves after every problem and resumes on another device. Submissions carry an idempotency key, survive a dropped connection, and are never counted twice.
- **Extra credit:** once the required set is finished, "New practice set" makes a fresh one from a new seed. The teacher sets whether it's on, points per set, the accuracy needed, and a cap. From Phase 2.4, one limit covers all extra credit in a class. Extra credit is stored and exported separately, and never lowers a grade.
- **Receipts.** Saved work gets a short random number from the server, such as K7M-2QX. It says nothing about the student. Only that student and their teacher can look it up.
- **Guest work can be added after signing in.** The server checks every answer again. It counts as practice, marked "done before signing in", and the teacher chooses whether it also counts as the homework. The student confirms it's theirs. Until then it stays in that one tab, for at most an hour.
- The teacher can excuse a student, extend a date, reopen work or override a score. Overrides keep the original and are recorded in the audit log.

### Mastery and reports

- Keep every attempt: problem, response, correct or not, first try or not, hints used, mistake id, mode, and time. Mastery is calculated from attempts, so the rule can change later without losing history.
- A small skill catalogue in code: id, student-friendly name, prerequisites, and a standards code. The teacher confirmed the first codes on 2026-12-25. Propose codes for new skills, and have the teacher confirm them. A few skills have no standard and say why, so anything grouped by standard needs a place for them.
- **Starting rule**, kept in one pure, tested function: look at the last 8 problems for a skill. First try with no hint counts 1; correct later or with a hint counts 0.5; otherwise 0. "Mastered" needs an average of at least 0.85 over at least 6 problems on at least 2 different days. "Getting there" is 0.6 or more, and anything lower is "Still learning". Fewer than 4 problems shows "Not enough yet", never a low score. Two-choice questions need twice as many problems, because of guessing.
- **Right, the long way**, asked for by the teacher. Solving a problem correctly but inefficiently is never wrong: it scores the same as any right answer, and never lowers a grade. But a skill isn't Mastered while 3 or more of its last 8 problems were solved the long way. It shows "Getting there", with the reason: "Gets these right. Still working on shorter ways." Finding a shorter way on the same problem clears its mark. On a recheck, a long way isn't a miss, and this same rule decides. The teacher sees which problems, with the student's steps; the student sees it as what to try next. The numbers are starting values, kept with the others.
- **Rechecking**, asked for by the teacher, also one pure, tested function. Once a skill is Mastered, it comes due again 3 weeks after its last recheck (or after it was mastered), and should be done by 5 weeks.
  - 2 or 3 fresh problems on the skill are mixed into the student's next assignment, at most 3 skills at a time, longest wait first. When no homework can carry a recheck, it's a [next step](#one-next-step) of its own. A holiday only delays a recheck; it never counts against anyone.
  - All right first time with no hint: still Mastered, and due again in 3 weeks. Any miss: 2 more problems on another day. If those go well it stays Mastered; otherwise it becomes "Getting there" and a practice set is suggested.
  - A recheck is shown as review, not as a test. The teacher can turn it off for a class, or ask for one now.
  - The dates and problem counts are starting values, in one place, to adjust after real use.
- Always show the evidence behind a level. Never display a bare percentage as if it were certain.
- Record time on a problem only to help a teacher notice someone stuck. Never grade it, reward it, or show it to students.
- **Signed-in practice counts too,** not only homework. It feeds the same skills by the same rule.
- **Standards.** A skill usually covers only part of a standard. For each standard, show its skills, and name the parts that no activity practices yet. Never call a standard Mastered while a part is missing. Where a gradebook needs one value for a standard, start with its lowest skill, and show "Not enough yet" if any skill lacks evidence. The teacher wants this left open: keep the rule in one small function, never store its result, and let a later phase offer each class a choice, such as the lowest, the most common or the average level.
- The screens for teachers and students are in [The signed-in site](#the-signed-in-site). Students see only their own work, worded as what to try next. No rankings or comparisons with classmates.

### Student home and collectibles

[My work](#the-signed-in-site) shows what's due, what's finished, skill progress, lunes, and the student's avatar.

Decided by the teacher on 2026-12-28:

- **Each student has a small avatar of their own,** drawn in the Moonrise style. It starts as the cat on the hill that every section page already has. Students dress it, upgrade it and change its scene: colors, hats, trails, the tree, the hills and what's in the sky. Other animals can come later. It appears on My work only, so nobody's choices show on a projector.
- **Coins are little moons, called lunes.** A lune is the crescent in the site's symbol, Hippocrates' moon, and the coin is that crescent in buttercream. Skill levels are round moon phases with a name beside them, so draw the coin only as the lune, always beside a number, and never put the two in one row.

- Lunes buy cosmetics for the avatar, with rarity tiers and themed sets. Original SVG art in the site's palette. Don't copy Fortnite's or anyone else's characters, names or designs.
- Lunes come from finishing assignments and practice, finishing extra sets, reaching mastery, correcting earlier mistakes, and class games (below). Follow `docs/GAME_DESIGN.md`: **never reward raw speed**. Cap lunes per activity per day, and give no coins for repeating a level already mastered.
- Balances come from an append-only ledger written by the server, with a unique key per earning event so nothing pays twice. Buying is one atomic operation that can't overdraw.
- Never: real money, random boxes, countdown shops, lost streaks, trading, or public leaderboards. These are children, and the class is compulsory.
- **Class games pay lunes too, without the game learning who anyone is.** Everyone who finishes gets some, and winners a little more, up to a daily cap, so nobody has to win to keep up.
  1. When a signed-in teacher's game ends, the teacher's browser asks the class server for one-time codes: one for each player, each worth a set amount.
  2. Each player's own screen shows their code. Bots get none.
  3. The student enters it on My work, for that teacher's class only, by the end of the day. It works once.

  The relay and the game still know only nicknames. The server learns that a seat used a code, not which nickname it had or whether it won, beyond the amount. Students could trade codes, which the cap keeps small. Games against bots alone pay nothing, because the result comes from the student's own browser and could be faked.
- Lunes never affect grades, and grades never affect what's for sale. The teacher can turn rewards off for a class.
- Item names and character names come from a list. The only free text from students is a nickname, which the teacher approves first.

### The signed-in site

Signing in adds one page to the site and small marks to the pages already there. It never opens a separate site. Everything follows Moonrise (`SPEC.md`, section 7).

**The same bar everywhere.** Today the student and teacher pages have headers of their own, and the student page has no moon. Both get the shared top bar: moon, Learn, Practice, Play, then **My work** or **My classes**. On the right are the student's seat with "Not you? Sign out", or the teacher's "Sign out". On a phone the fourth section joins the bar at the bottom.

**How it looks**

- Working pages are plain: night purple, flat cards, no moving picture. Students see arched cards, because they are choosing something to do. Teachers see tables.
- Colors keep their jobs. Peach is the one thing to press next, so for students only the [next step](#one-next-step) has a solid button. Green means right or done, with a tick. Red means "not yet" on an answer, and is never used for a student, a level or a late date. Buttercream marks something worth noticing.
- **A skill level is a moon phase with its name beside it:** a thin outline for Not enough yet, a crescent for Still learning, a half for Getting there, a full moon for Mastered. All are buttercream, so nothing depends on telling colors apart, and a low level doesn't look like a wrong answer. A due recheck is a full moon with a dotted ring.
- No red-to-green grids, no percentages as levels, no countdowns.

#### Students: My work (`#/class`)

| Part | What it shows | Phase |
|---|---|---|
| **One next step** | One suggestion, its reason and a button, at the top. [How it's chosen](#one-next-step) | 2.1, more rules in 3 |
| **To do** | An arched card for each, soonest first: the activity's picture, title, due date, "2 of 6 done", and Start or Carry on, neither of them solid | 2.1 |
| **Done** | A short list: title, when, the result in the form the teacher's gradebook uses, and the receipt. Opens the work itself | 2.1, receipts 2.3 |
| **My skills** | Every skill practiced so far, by topic: moon, level, and evidence in words, such as "6 of your last 8 right first time". Opens the problems behind it | 3 |
| **My avatar** | The student's avatar and its hill, with their lunes and the shop behind it. Gone if the teacher turns rewards off | 4 |

- After signing in, students go back to what they were doing. From the sign-in button they land on My work.
- **Cards in Learn and Practice show the student's own progress.** See [Marks](#marks).
- **A practice set says where the work goes.** A visitor sees "Practicing as a guest: not saved". A signed-in student sees "Saved". The words on the Practice page change to match.
- If a set matches homework that's due, say so and offer to do that instead, wherever they started from (2.3).
- A recheck appears inside homework as "A look back", not as a test.
- An empty To do says "Nothing due". The next step above it offers something else.

##### One next step

A signed-in student sees one suggestion, with its reason, at the top of Learn, Practice, each subject page and My work. It uses the box from [Phase 2.0](SUBJECT_PAGES.md) that asks visitors a question.

Its button is the only solid peach one on the page, and opens the exact problem. "Show another" goes through up to two more.

The first rule that fits wins:

| | Suggest | Example, or detail | Phase |
|---|---|---|---|
| 1 | Homework, soonest due first | "Due Friday. You've done 4 of 6." | 2.1 |
| 2 | A practice set that was started | "You've done 3 of 8, and they're saved." | 2.1 |
| 3 | A skill being worked on | If a skill it needs is weaker, that one comes first | 3 |
| 4 | A recheck that's due, when no homework can carry it | "A look back." | 3 |
| 5 | A new skill, once the skills it needs are at least Getting there | It may be one the class hasn't been taught | 3 |
| 6 | The next unfinished activity in teaching order that has a practice set | "New for you." | 2.1 |

- Inside a subject, choose only from that subject. Elsewhere, rules 3 to 6 start with the subject last worked in.
- One pure, tested function, `nextSteps`, takes saved work, homework, skill levels when there are any, and the date. It returns up to three steps, each with a reason. Write it so Phase 3 can add its rules without changing the pages.
- It runs in the browser, on the homework and progress that Learn and Practice already fetch. No request says which page a student is on, and nothing new is stored.
- Rule 6 skips activities with no practice set. Nothing is saved to show they're finished, so it would keep suggesting the same one. They're still on Learn, and can be homework from Phase 2.2, which rule 1 suggests.
- Where a student left off is their last saved problem. Never record an activity that was only opened.
- If the fetch fails, or there's nothing to suggest, the box shows what a visitor sees.
- Nothing is locked, and a suggestion never changes a grade. No reason mentions being behind, other students or time.

##### Marks

- An activity has at most one mark, homework first: "Due Friday", then "4 of 6 done", then "Done" with a tick.
- It shows on the activity's card and on its small link in a closed unit. A subject's card counts what's due: "1 due Friday".
- Late homework says its date in the same color. Never red.

#### Teachers: My classes (`#/teach`)

- **My classes** has a card for each class: students, what's due next, how many have finished it, and "3 things to look at".
- **A class** has six tabs, and opens on Overview. Homework, Students and Settings exist. What every picture shows, and what each number means, is in [Class data](CLASS_DATA_PLAN.md).

| Tab | What it shows | Phase |
|---|---|---|
| **Overview** | At most three things to look at first, each with a button. The latest homework, one dot for each student. Homework week by week | 2.5 |
| **Homework** | The grid of students and assignments in words: Done, Late, 4 of 6, Not started, Missing, Excused, Not assigned. A cell opens the work, when it was started and finished, and its receipt. A homework's title opens its own page: who finished, what was hard, and the mistakes made | Built. Not assigned 2.2, its page 2.5, receipts 2.3 |
| **Skills** | Students down the side, skills across the top as moons, grouped by topic or by standard. A cell opens the evidence: the last 8 problems and the student's steps. A bar above counts each level | 3.1 |
| **Reteach** | This week's most common mistakes, in words, with a real problem and how many students made each. Then skills many are stuck on, and rechecks that need another look. Each has "Assign practice to these students", and later shows whether it helped | 3.2 |
| **Students** | Seats, cards and names. Opens one student's page: homework, skills and actual work, which prints as a report for a family that asks | Built. Homework pattern 2.5, report 3.2 |
| **Settings** | Gradebook form, last day, rechecks on or off, rewards on or off | Built. Switches 3 and 4 |

- **Grades** stay in the form the teacher chose: done or not done, points, percent, or, from Phase 3, standards. The grid, the student's Done list and the spreadsheet use one function, so they can't disagree. Mastery never changes a homework grade.
- **Assign** is a button on open Learn and Practice cards and inside every activity, but not in closed rows (2.2). It opens one page with three short parts: _what_ (explore, practice set, or both), _who_ (classes, or some students), and _when and how it counts_. "Try it yourself" and "Assign" stay in view.
- **"Give to a student who missed it"** is on each assignment, and asks only for the student and a new due date.
- **For projecting:** student names never appear on Learn, Practice or Play. A **Hide names** switch on class pages shows seats instead, and stays on until it's turned off.
- **View as a student** shows My work with made-up homework.
- Tables keep their first column and header row in view, work by keyboard, and scroll sideways on a phone.

#### Games

Games stay outside class mode: nicknames only, never assigned, never part of mastery, and never using a student's sign-in. In Phase 4 a class game can end with a code for [lunes](#student-home-and-collectibles). Teachers use the same page for each game as everyone else. See [how a game's page works](MULTIPLAYER.md#play-against-bots).

#### How a page knows who is signed in

- Signing in sets a second cookie that scripts can read. It holds only the time the sign-in ends, and whether it's a student or a teacher, so that games and shared links can show the right bar without asking. Without it, or after that time, pages contact nobody. Signing out and closing the browser remove it.
- With it, Learn and Practice fetch the student's homework and progress once, then again after work is saved. The request is the same whatever page it comes from. If it fails, the pages work as they do for a visitor.
- Class code still loads only when needed, so visitors never download it.

#### What the database needs

Found by comparing the plan with the tables from Phase 2. Change these with new migrations, before any real student's work exists.

| Now | Needed for | Change |
|---|---|---|
| `practice_sets` must belong to an assignment | Signed-in practice, and guest work added later (2.1, 2.3) | Allow a set with no assignment. Record its activity, and where it came from: homework, practice or guest |
| `assignment_targets` only changes the level for some students. Everyone in the class still gets the assignment | Assigning to some students (2.2) | Record on the assignment whether it's for the class or only those listed, and allow a due date for each student |
| `assignments` must have a level and a number of problems | Assigning something to explore (2.2) | Record what is assigned: explore, practice or both. Save "I'm done" and its time |
| A student's `users` row is their seat. `enrollments` allows one class for each user, `nicknames` belongs to the user, and deleting a class deletes its students | The student record (2.1) | Add `students`, and point each seat to one. Move nicknames to it. `server/db/deleting.ts` and `scripts/class-restore.mjs` both delete students, so both must also delete records with no seat left |
| Extra credit's limit is on each assignment | Scored practice (2.4) | Record each class's choices, whether a set is scored, and one limit for the class |
| No receipts | Receipts (2.3) | A random number on each finished set and exploration, unique in the school |
| Attempts store the skill, mode, first try, hints, long way and time | Overview (2.5), mastery (3) | Levels are worked out from attempts, and never stored. Store only the dates of rechecks. Reading a year of attempts on every visit would be too much, so a set may also keep [a short summary of its own answers](CLASS_DATA_PLAN.md#how-its-built). Measure first |
| No marking periods | Scored practice (2.4), week by week (2.5) | Optional dates for each class. Build them in whichever comes first |

### Sign-in and classes

One `IdentityProvider` interface, with student providers added in this order. The second and third are optional:

1. **Class cards.** The teacher makes numbered seats ("Seat 12") and prints a card for each with a random code. The student types only this code to sign in. The card never shows a name, and the teacher can write one on by hand. Codes are 12 easy-to-read characters in groups of 4 (at least 58 bits of randomness), are stored only as keyed hashes, can be replaced in one click, and attempts are rate-limited. Online cards also have a QR code, which puts the code after `#`, so it never reaches server logs, and the page removes it from the address bar at once.
2. **Google** (Phase 6). OpenID Connect authorization-code flow with PKCE, `state` and `nonce`, requesting only `openid profile`. Identify people by `sub`, never by email. Verify the token's signature, `iss`, `aud`, `exp` and `nonce`, and check that `hd` is on the school's allowed list, on the server.
3. **Clever**, later. See "Later".

Rules for all of them:

- Google Classroom is not a separate login. Students sign in with Google; Classroom is a gradebook connection the teacher adds in Phase 6.
- OAuth callbacks are real server paths such as `/auth/google/callback`. They set the session cookie, then redirect to `/#/class` or `/#/teach`.
- A class card belongs to one class already. Students using Google join with a class code, and the teacher approves them. Signing in alone gives access to nothing.
- Anyone holding a card can sign in as that seat, so a lost card is replaced at once, which also ends its sessions. Show each student their seat and recent work, so a mix-up is noticed.
- **The teacher signs in differently, and more strongly.** Put Cloudflare Access in front of one path, `/auth/teacher`, allowing only the teacher's email with two-step verification. The Worker verifies Access's signed token itself, then starts a teacher session. Protecting one path needs a custom domain, so staging on `workers.dev` puts Access in front of the whole test site instead. Teacher sessions end after 30 minutes idle.
- The teacher role comes only from an allowlist the owner controls. Nobody can choose it, and an unknown account becomes neither teacher nor student.
- Request extra Google permissions only from the teacher, only when they turn on an export. Never from students.
- Never build a password system.
- School computers are shared: sessions end with the browser, after 60 minutes idle, or after 8 hours. "Not you? Sign out" is always visible, and signing out ends the session on the server.

### Data model

Every table except the shared catalogues has a `tenant_id` (the school or, for now, the teacher's workspace), even while there is only one.

| Group | Tables |
|---|---|
| Who | `tenants`, `users` (random id, role; for a student, one seat in one class), `students` (the student record: random id, tenant, when it was made; _from Phase 2.1_), `identities` (provider + subject → user), `profiles` (display name; encrypted online), `sessions` (hashed token) |
| Classes | `classes`, `enrollments` (a seat: one class, and _from Phase 2.1_ its student record), `class_teachers`, `nicknames` (one for each student record _from Phase 2.1_, each seat until then) |
| Work | _Phases 2.1 to 2.4 change some of these: see [What the database needs](#what-the-database-needs)._ `assignments`, `assignment_targets`, `practice_sets` (seed and stored problems), `attempts`, `overrides` |
| Rewards | `coin_ledger`, `owned_items`, `equipped_items` |
| Google | `connections` (encrypted tokens), `export_jobs`, `external_links` (our id → Google's id) |
| Safety | `audit_log`, `deletions` |

**A student record is separate from a class seat, from Phase 2.1.** Homework, practice sets, answers and overrides belong to the seat, and are deleted with its class. The nickname belongs to the record, as skill levels (Phase 3) and lunes (Phase 4) will. A record could later have seats in more than one class, but nothing joins two seats yet. It's deleted, with everything on it, in the same step as its last seat.

Use random ids everywhere; never put a name, email or seat number in a URL. Class-card seats have no name on the server at all. `profiles` is created only in Phase 6, for students who sign in with Google, and is joined just before showing a name to someone allowed to see it. Don't store students' email addresses, photos, birthdays, ID numbers, IP addresses or disability information.

### Security

These apply to both editions unless marked. "The local edition" above lists where it differs.

- Sessions use a random 256-bit token in a cookie. Online it's a `__Host-` cookie: `Secure`, `HttpOnly`, `SameSite=Lax`. Make a new one at sign-in. Never keep tokens in `localStorage`.
- Requests that change something need a matching `Origin` and a custom header. No cross-origin access.
- Every query goes through one data layer that requires the signed-in user and tenant. Routes never write raw SQL. Deny by default.
- _Online:_ encrypt names and Google tokens with AES-GCM using a key in Worker secrets, with a key version so it can be rotated. D1 also encrypts at rest; this adds protection if a database copy leaks.
- Send a strict Content-Security-Policy, HSTS (online only), `Referrer-Policy: no-referrer`, `X-Content-Type-Options` and `frame-ancestors 'none'`. Check that KaTeX, Mafs and three.js still work, and that standalone files are unaffected.
- Validate and size-limit every request body. Rate-limit sign-in, join codes and submissions, allowing for a whole class behind one school IP address.
- Logs never contain names, tokens, request bodies or answers. Keep `observability` off unless that is proven.
- Audit log: who viewed or exported student records, changed a grade, or deleted data. Ids only.
- Use well-maintained libraries for tokens and cryptography. Never write your own.
- _Online:_ secrets live in Wrangler secrets and git-ignored `.dev.vars`.

### Privacy and the law

Design for these from the start. You are not a lawyer: mark anything uncertain as a question for the school.

- **Leaving names out of the database lowers the risk and makes approval easier. It doesn't make approval unnecessary**: results by seat are still student records, because the teacher can match them to students. In the local edition no outside company holds them, but school rules on where they may be kept still apply.
- **FERPA.** Scores tied to a student are education records. The school must authorize this tool and keep control of the data. Use it only for the class.
- **COPPA, for students under 13.** The amended rule has applied in full since April 22, 2026: a written retention policy, a written security program, and no keeping data indefinitely. The FTC chose **not** to write schools' ability to consent for parents into the rule, so ask the district how it handles consent.
- **State student-privacy laws** differ and are often stricter. Many districts require a signed data privacy agreement, even for a tool their own teacher built.
- **Random ids are pseudonyms, not anonymity.** Records that can be linked back to a student are still protected. Only call data "de-identified" when names, ids and exact times are gone and any group smaller than 10 is hidden. Nothing in this plan needs such an export yet.
- **Deleting.** The teacher can export or delete one student, a class, or everything. Default retention: delete student data 60 days after the school year ends. D1 keeps restorable history (30 days on the paid plan, 7 on free), so deleted data lingers that long, as do the local edition's 14 backups. State this in the privacy page. Remind the teacher that spreadsheets they saved must be deleted by hand. Keep deleted ids in `deletions` and re-apply them after any restore. A D1 restore replaces that table too, so always restore with `scripts/class-restore.mjs`, which copies it out and back.
- Don't send student data to any AI service, and don't use it to train anything.
- Aim for WCAG 2.1 AA. Public schools have web accessibility duties under ADA Title II; check the current deadline.

### Export to Google (optional, Phase 6)

Work through a queue: finishing work adds a job, and a scheduled Worker sends it, retrying with backoff. The teacher sees "Last synced" and any failure in plain words. Running a job twice must never duplicate a row or a grade.

1. **Spreadsheet download** already exists from Phase 2 and needs no Google permission. It stays.
2. **Google Sheets**, created by the app in the teacher's school Drive with the narrow `drive.file` permission, which reaches only files the app made or the teacher picked. Write values as `RAW`. The same tabs as the download, by seat number: the server has no names for class-card students. Update rows by a hidden id column. Never change sharing; warn if the file is visible beyond the teacher.
3. **Google Classroom.** The app creates the coursework, linking to `#/class/a/:assignmentId`, and sends results as **draft grades** for the teacher to review and return. An app can only set grades on coursework its own Google Cloud project created, so it can't fill in assignments the teacher made by hand: say this in the interface. Extra credit is a separate item. Classroom add-ons only work with certain paid Education licences, so don't build one now.

Check Google's current documentation for scopes and verification before starting. If the school's own Google organization owns the Cloud project, the app can be "Internal", which avoids Google's public verification but limits it to that school. A personal project must be "External" and may need verification. **Ask the teacher which one before creating anything.**

## Gates: before any real student signs in

The code can't satisfy these alone. Keep the list in `docs/CLASS_MODE_LAUNCH.md`, and tell the teacher plainly while any is open.

**Online edition**
- [ ] Written approval from the school or district to keep results by seat number on Cloudflare, and any required privacy agreement
- [ ] Decision on parent notice or consent
- [ ] School IT has allowed the domain
- [ ] Privacy page, retention policy, and a one-page plan for a data breach, including who to call
- [ ] Backup restore and full deletion both tested on staging
- [ ] `/security-review` run on the whole of class mode, with findings fixed
- [ ] Two-step verification on the Cloudflare and GitHub accounts that can reach the data
- [ ] If Google sign-in is added: IT has set access for the app. By default, Google blocks under-18 school accounts from apps the administrator hasn't reviewed

**Local edition, instead**
- [ ] The principal or IT has agreed to student results being kept on this computer, in writing (an email is fine)
- [ ] It's a school-owned computer with disk encryption, a password and automatic screen lock
- [ ] IT allows student devices to reach it, and a trial on the real school Wi-Fi worked
- [ ] Restoring a backup and deleting a student both tested
- [ ] `/security-review` run, with findings fixed

## Phases

Phases 0 to 5 are the whole main version. **Phases 6 and 7 are optional** and don't depend on each other: start one only when the teacher asks.

**Phase 0: Foundations.** _Finished 2026-12-25. Staging is online behind Cloudflare Access._ Ask the questions below. Add tests for "What must not change". Add `server/`, the data layer, migrations, local and staging environments, security headers, boundary rules, teacher sign-in and `GET /api/health`. Update `SPEC.md` (its non-goals and "no logins" sections now describe guest mode) and draft the privacy page.
_Done when:_ guest tests pass, a test proves guest routes never call the server, and staging has an empty database and a teacher page only the teacher can open.

**Phase 1: Practice engine, no accounts.** _Built 2026-12-25. Guide: `docs/PRACTICE.md`._ `definePractice`, the skill catalogue, the `practice` prop, a set player, and practice files for `flip-quest`, `fractions-explorer` and `solving-equations`. Try them through a development-only page.
_Done when:_ for each, 1,000 seeds per level give valid, solvable problems of the right difficulty; known wrong answers are marked wrong with the right mistake id; and the activities look unchanged to guests.

**Phase 2: Logins, assignments, automatic saving, spreadsheets.** _Built and published to staging 2026-12-26._ Class cards, classes, the roster file, assigning, automatic saving, resuming, extra credit, a completion table, spreadsheets, and deleting a student. **After this phase the teacher can use it for real homework**, once the gate is passed.
_Done when:_ a made-up class of 30 can do an assignment from different networks, with some connections dropping, and the spreadsheet matches with no extra step by students; a repeated answer counts once; a test proves no name leaves the teacher's browser; names return by themselves at the next sign-in on the same browser, and none is left on the page after signing out or timing out; and a test tries **every** API route as signed-out, wrong student, wrong teacher and wrong tenant, and each is refused.

**Phase 2.0: Subject pages.** _Built, and live since 2026-12-30._ Build [Subject pages](SUBJECT_PAGES.md), all of it. It involves no accounts, contacts no server and can go live without the launch list.
_Done when:_ every test in that document passes, the speed limits in it are met, and every link shared before still opens.

**Phase 2.1: Signed in everywhere.** _Built, and on staging since 2026-12-30._ It starts with the student record, committed by itself before anything else:

- Today a student's user row is their seat. An enrollment allows one class for each user, and deleting a class deletes its students. Split them: a seat belongs to one class, and points to a student record that could later have seats in more than one.
- Add it with a new migration. The record holds a random id, the tenant and when it was made. No name, email or seat number. Give every existing seat a record of its own.
- Homework, practice sets, answers and overrides stay with the seat, and are deleted with the class as now. An approved nickname belongs to the student record. Skill levels (Phase 3) and lunes (Phase 4) will too, but don't build tables for them yet.
- Nothing is kept longer than today. When a record's last seat is deleted, delete the record and everything on it in the same step. The 60 days, deleting one student, and re-applying deletions after a restore all still hold.
- Don't build a way to join two seats to one record, for students or the teacher. That waits for the school's approval. A signed-in student still reaches only the class of the card they used.

Then build the shared top bar on every signed-in page, My work (To do and Done), My classes, [One next step](#one-next-step) with rules 1, 2 and 6, [Marks](#marks), practice that saves when signed in, the sign-in-ends cookie, and the new privacy wording.

_Done when:_

- a signed-in student can use all three sections and return to what they were doing;
- tests show that visitors, games and shared links still contact nobody, and that no request says what a student is looking at;
- every seat has exactly one student record after the migration, and no saved work or nickname is lost;
- deleting a student, a class or everything leaves no student record behind;
- in a test, a record with seats in two classes keeps its nickname when one class is deleted, and neither class's teacher can read the other's work;
- a set stopped on one device continues at the next problem on another _(built for homework; new for practice)_;
- a student with no saved work gets the first activity that has a practice set, and a subject with none shows what a visitor sees;
- each rule and each tie between them has a test;
- a test shows that opening an activity without answering sends nothing;
- and `docs/PRIVACY.md` matches.

**Phase 2.2: Assign anything, to anyone.** Exploring as an assignment, "I'm done", some students or one, and "Give to a student who missed it". Also:

- Exploring homework as a next step, with an Explore button, finished by "I'm done".
- Each student's own due date in next steps and marks.
- Assign on open cards and inside activities, but not in closed rows.

_Done when:_ an absent student can get one lesson; nobody else sees it or is marked missing; spreadsheets show "Not assigned"; and a lesson given to one student is that student's next step, and nobody else's page changes.

**Phase 2.3: Nothing gets lost.** Receipts, matching a set to homework that's due, adding guest work, and clearing old unsent answers. Also:

- Next steps and marks update as soon as guest work is added or waiting answers are sent.
- If a set the student starts matches homework that's due, offer the homework, wherever they started from.

_Done when:_ each of these has a passing test: a dropped connection, a sign-in that ran out, a page closed too soon, a student who wasn't signed in, the right activity done outside the homework, and a student and teacher who disagree about whether it was done. Also, answers waiting in this browser count in its next step, so nobody is offered a problem they've already answered there.

**Phase 2.4: Scored practice.** For each class, the teacher chooses which activities count, whether they're regular points or extra credit, the points for a finished set, the lowest level and the modes that count, and how many sets in a marking period. Settings copy easily from another class.

- Students start scored sets themselves, without an assignment. Before starting, they choose scored or just practice.
- My work has a "Counts for class" list, and those cards on Practice have a mark. Each shows its points, what's needed, and how much extra credit is left. The mark comes after homework and before "Done", so an activity still has only one.
- A scored set that was started is a next step, like any other set. Extra credit that hasn't been started is never suggested ahead of homework, or as something a student has to do.
- Extra credit counts answers that are right the first time _(built for homework's extra credit)_. Modes that give a lot of help, such as Explore, never earn it.
- Leaving a scored set doesn't give new problems. Coming back continues the same one.
- One limit covers all extra credit in a class, from homework too. At the limit, practice still works and saves, and adds no points.
- The server works out every score. The browser never sends one.
- Points already earned stay when a setting changes.
- Scored practice and extra credit appear in the results table and the spreadsheets. `docs/PRIVACY.md` says that more work is saved.

_Done when:_ tests cover the limit, two devices at once, unfinished sets and changed settings; the results table and spreadsheets agree; and visitors can still practice everything, with nothing saved.

**Phase 2.5: Class overview.** _Do this straight after 2.2, before 2.3 and 2.4._ Build [Class data](CLASS_DATA_PLAN.md#order-of-work): the Overview tab, a page for each homework, each student's homework pattern, the CSV of every answer, and the Common mistakes and What each column means tabs. Each picture answers a question a teacher asks and leads to an action. It needs no skill levels.

- Ask the questions in [For the teacher to decide](CLASS_DATA_PLAN.md#for-the-teacher-to-decide) first, together.
- Show a picture of the pages with made-up students, and wait for approval before building them.
- Measure with a full year of made-up work before adding anything to the database.

_Done when:_ the list in [that document](CLASS_DATA_PLAN.md#order-of-work) is met.

**Phase 3: Mastery and reports.** Build it in two sessions. **3.1** is the mastery and recheck functions, next steps, My skills, the Skills tab by skill and by standard, and the Skills spreadsheet. **3.2** is Reteach, whether it helped, who moved up, the one-student report and grading by standards. How the teacher's pages look is in [Class data](CLASS_DATA_PLAN.md#the-pages). In all: mastery function, rechecking, rules 3 to 5 of [One next step](#one-next-step) and My skills, the Skills and Reteach tabs, the one-student report, grading by standards, and the Skills and Common mistakes tabs of the spreadsheet. Also:

- A small table says which activity, mode and level practices each skill, with a test that every skill has one.
- After two sets on a skill with no higher level, suggest a skill it needs or another mode, and put the skill on the Reteach tab.

_Done when:_ next-step tests cover everything Mastered, a needed skill that's weak, two sets with no progress, and a new skill the class hasn't been taught; mastery tests cover too little evidence, guessing, hints, right answers that took the long way, recovery after early mistakes, and rechecks that come due, are missed over a holiday, are passed or are failed; each number on screen can be traced to attempts; and the Skills grid, the Reteach groups and the report agree for every student in the made-up class.

**Phase 4: Collectibles.** Lunes and their ledger, codes from class games, shop, the avatar and its hill, at least 20 items, teacher switch.
_Done when:_ simultaneous earning and buying can't double-pay or overdraw, and everything works by keyboard and with reduced motion.

**Phase 5: Remaining activities.** Practice files for `tile-rectangles`, `opposites-reciprocals` and `visual-patterns`, in that order. It doesn't depend on phases 2.1 to 4, so it can go alongside them.
_Done when:_ each new one meets Phase 1's tests.

**Phase 6 (optional): Google.** Google sign-in with encrypted names, then Sheets, then Classroom draft grades.
_Done when:_ class cards still work without any of it; repeating every job changes nothing; and a revoked permission shows a clear message and loses no data.

**Phase 7 (optional): Local edition.** The `node:sqlite` driver, local shell, data folder and backups, and take-home codes.
_Done when:_ every earlier test passes on both editions; the local server makes no outgoing connection; a network device posing as the teacher is refused; stopping it abruptly loses no confirmed answer; and altered or wrong-seat take-home codes are refused.

## Later: keep possible, don't build

| Future need | What to do now |
|---|---|
| Other teachers | `tenant_id` everywhere; no teacher's or school's name in code |
| Co-teachers | `class_teachers` is a table, not a column |
| Clever | Keep providers behind the interface. Clever users can start from Clever's own portal, and those logins arrive without `state`, so the flow must restart from our site. Confirm with Clever whether one teacher can connect without the district |
| Districts | Rosters may come from Clever, OneRoster or Classroom, so record where each enrollment came from. Settings can belong to a tenant |
| Canvas, Schoology | Grade export behind an interface, so LTI 1.3 can be added |
| Large scale | Data layer is the only code that knows about D1, so tenants could get their own databases |
| Signed-in game players | `GamePlayer.id` could map to a user on the teacher's side. Names must still never be stored by the relay |
| Selling it | Independent security audit, contracts, support and billing: a business decision, not a code change |

## Questions to ask in Phase 0

_Asked and answered on 2026-12-25: see `docs/CLASS_MODE_DECISIONS.md`. Don't ask 1 to 5 again._

Ask these together, once. Use the default if the teacher doesn't know, and record answers in `docs/CLASS_MODE_DECISIONS.md`. Don't put student or school names there if the repository is public.

1. Will the school approve results kept by seat number, without names, in a cloud database? _Default: unknown; build with made-up students while waiting. If the answer is no, build Phase 7 straight after Phase 1._
2. Which state, and are any students under 13? _Default: assume yes._
3. What does the gradebook need: done or not done, points, percent, or standards? _Default: completion plus points._
4. When does the school year end? _Needed for deletion._
5. Is there a custom domain, and is the Cloudflare paid plan acceptable? _Default: stay on the free plan for testing. Compare its current limits with a full school day before launch._

Only when Phase 6 begins:

6. Do students have school Google accounts, and will IT approve an app?
7. Can the school's Google organization own the Cloud project? _Default: no; use a personal "External" project for sign-in and Sheets, and hold Classroom export until this is settled._

Only when Phase 7 begins:

8. Does the school computer allow installing Node, and can student devices reach it on the school Wi-Fi? _Test with `npm run relay:local`, which already exists._

## How to work

- Follow the Moonrise design and its color jobs (`SPEC.md`, section 7). Red text goes only on night or card backgrounds: on the hills its contrast is 4.1 to 1, under the 4.5 that WCAG AA asks for.
- Match the existing code: small pure functions with tests, comments that explain why, plain wording for teachers and students.
- Every phase ends with `npm test`, `npm run lint`, `npm run build`, `npm run test:worker` and `npm run test:e2e` passing, then a check in a real browser at Chromebook size (1366 × 768) and phone size.
- Update `README.md`, `SPEC.md` and `docs/PRIVACY.md` in the same change as the behaviour they describe. `docs/PRIVACY.md` currently promises no accounts; it must keep describing guest mode accurately and cover class mode separately.
- Ask before deploying, creating cloud resources, running a migration on a shared database, or adding a dependency that handles sign-in, cryptography or spreadsheets.
- Finish with what works, what you tested and how, what isn't done, and anything the teacher must do.
