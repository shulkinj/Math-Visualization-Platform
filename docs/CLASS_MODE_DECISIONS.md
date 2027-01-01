# Class mode: decisions

Answers and choices made while building [class mode](CLASSROOM_PLATFORM_PROMPT.md). This repository is public, so don't put the name of a school, student or teacher here.

## The teacher's answers (2026-12-25)

| Question                                                    | Answer                                                                        | What it means                                                                                  |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Will the school approve results kept online by seat number? | Not known. To be settled in 2027, before class mode is used with a full class | Made-up students only until then. If the answer is no, build Phase 7                           |
| State, and ages?                                            | Michigan. High school, 14 and up                                              | See below                                                                                      |
| What does the gradebook need?                               | Not known, so support them all                                                | The teacher chooses per class: done or not, points, percent, or standards (Phases 2 and 3)     |
| When does the school year end?                              | Open                                                                          | The teacher sets the date for each class. Needed before real students use it                   |
| Domain and paid plan?                                       | `numinamath.org` for the real site. Free plan for testing                     | Staging uses a free `workers.dev` address. For the real site, see [setup](CLASS_MODE_SETUP.md) |

**Privacy law to raise with the school.** This is a list of questions, not legal advice.

- FERPA applies whatever the students' ages.
- COPPA covers children under 13, so it shouldn't apply to these classes. It would if younger students were ever added.
- Michigan has a Student Online Personal Protection Act ([Act 368 of 2016](https://www.legislature.mi.gov/documents/mcl/archive/2026/July/mcl-Act-368-of-2016.pdf)). Ask the school whether it covers a tool made by its own teacher.

## Choices made in Phase 0

| Choice                                                                                                                        | Why                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Staging puts Cloudflare Access in front of the **whole** test site; the real site will use it for `/auth/teacher` only        | Cloudflare documents protecting a single path only on your own domain. A whole Worker can be protected on `workers.dev`, and a test site should be private anyway                               |
| The server checks Access's token and the list of teachers itself                                                              | A mistake in Access's settings then lets nobody in                                                                                                                                              |
| A teacher is remembered by a hash of their email address                                                                      | Access's own id changes if someone is removed and added again, which would lose their workspace. The address itself isn't stored. A hash can be checked against a guess, so treat it as private |
| Taking a teacher off the list ends their sessions at once                                                                     | It's checked on every request                                                                                                                                                                   |
| The class database exists only for `local` and `staging`                                                                      | `npm run deploy` works as before, with class mode off, until the launch list is done                                                                                                            |
| Tables for classes, work, rewards and the audit log come with the phases that use them                                        | An unused table is a guess                                                                                                                                                                      |
| Sign-in is tested with a pretend Access in front of the server                                                                | The server has no test mode that could be left on                                                                                                                                               |
| New packages: `jose` (checks sign-in tokens) and, for tests only, `@playwright/test`, which uses the Chrome already installed | Approved by the teacher                                                                                                                                                                         |

## Choices made in Phase 1 (2026-12-25)

Approved by the teacher:

| Choice | Why |
|---|---|
| New activities stay open to guests with nothing extra to do, and get the same practice checks if they add `practice.ts` | The teacher will keep adding activities |
| Solving Equations is solved by clicking terms and choosing moves, as guests do. The finished path is the answer, and nothing is typed in to be checked | A box for the answer invites students to paste the equation into an AI tool. This replaced a typed answer the teacher tried first |
| A move Fractions Explorer refuses counts as a wrong try. Extra correct moves never do | The refused moves are the common misunderstandings |
| One try in Flip Quest, any number in the other two | Flip Quest shows the answer as soon as you choose |

Made while building:

| Choice | Why |
|---|---|
| Sets share out the kinds of answer evenly | Tapping one answer throughout can't score well |
| The checker plays a student's moves again to find the answer | The page can't just claim the equation was solved |
| An answer is sent before the animation plays | Watching it, or reloading, can't change the answer |
| On an upright phone, every activity fills the screen, and the options fold away behind a button | Asked for by the teacher. A widescreen picture was too small to use |

## Choices made after Phase 1 (2026-12-25)

Asked for by the teacher:

| Choice | Notes |
|---|---|
| Solving Equations has four modes, each assignable separately at every level: Explore, Spot the mistake, Avoid the mistake, Shortest path | For giving students different work |
| A right answer that took the long way is right, in every mode, with a separate mark that the skill is still being mastered | Replaces an earlier choice, that Shortest path marked it "not yet". See [Practice](PRACTICE.md#right-the-long-way) |
| A skill isn't Mastered while 3 or more of its last 8 problems took the long way | Confirmed by the teacher. For Phase 3, with the other mastery rules in the plan |
| Skills are rechecked a few weeks to a month after they're mastered | The rule is in the plan, for Phase 3. It needs saved results |
| Algebra 1 first, then Geometry and Algebra 2 | Order for new activities |
| Standards codes confirmed | Below |
| Solving Inequalities has the same form and modes as Solving Equations | Second activity with modes |
| Option titles are colored by kind of move in Avoid the mistake and Shortest path | As the tags are in Explore |

Made while building:

| Choice | Why |
|---|---|
| Every option in Avoid and Shortest path shows the equation it leads to, with no labels such as "shortcut" | Otherwise the wording gives the wrong ones away |
| A wrong option is marked and the equation stays put | Students can go on from a correct equation |
| Typing any move ("Or try anything") is left out of Avoid and Shortest path | It would sidestep the choices |
| Explore marks each answer as it's given, with an animation. A wrong one is sent at once and asked again | Asked for by the teacher. Reloading the page can't hide a wrong answer |
| Shortest path marks a move green when it's correct, and shows which moves were extra only at the end | Shown sooner, students could undo until they found the shortest path |
| Spot the mistake asks what went wrong as well as where | With only 1 to 7 steps to choose from, a guess is too easy |
| Wrong options are colored like the move they imitate | Otherwise the color gives them away |
| Solving Equations' code moved to `core/solving` and `components/solving` | Both activities use it. Guests see the same page |
| Inequalities are graphed by clicking: a number, a circle, a direction | Nothing to type, and each mistake is recognized separately |
| Stories start by choosing the inequality | Clicking can show A-CED.1 and A-CED.3 only this far |
| Fewest moves now counts taking the same term from both sides as one move | It said 3 for 3(x + 1) = 3x + 5, which takes 2 |
| Two-step equations include like terms, such as 3x + 2x = 20 | "Multiplied instead of adding" can't happen without them |

**Standards codes: confirmed by the teacher on 2026-12-25,** written as Michigan writes them, with no cluster letter.

| Skill | Codes |
|---|---|
| When an inequality reverses | A-REI.3 |
| Simplify fractions | 4.NF.1 |
| Add and subtract, matching pieces | 4.NF.3 |
| Add and subtract, different pieces | 5.NF.1 |
| Multiply fractions | 5.NF.4 |
| Divide fractions | 6.NS.1 |
| One-step equations | 6.EE.7, 7.EE.4a, A-REI.3 |
| Two-step equations | 7.EE.4a, A-REI.3 |
| x on both sides, parentheses, fractions | 8.EE.7b, A-REI.3 |
| No solution, or every number | 8.EE.7a, A-REI.3 |
| Explain steps and find mistakes | A-REI.1 |
| One-step inequalities | 6.EE.5, A-REI.3 |
| Inequalities with several steps | 7.EE.4b, A-REI.3 |
| Never true, or always true | A-REI.3 |
| Graph an inequality's solutions | 6.EE.8, 7.EE.4b |
| Write and use an inequality for a story | 7.EE.4b, A-CED.1, A-CED.3 |
| Say which numbers work, and find mistakes | 6.EE.5, 6.EE.8 |

**For the number puzzles, confirmed on 2026-12-28:**

| Skill | Codes |
|---|---|
| Add and subtract within 100 | 2.NBT.5 |
| Add and subtract within 1,000 | 2.NBT.7 |
| Multiply and divide within 100 | 3.OA.7 |
| Use related facts to find a missing number | 1.OA.4, 3.OA.6 |
| Know what = means | 1.OA.7 |
| Add and subtract with negative numbers | 7.NS.1 |
| Multiply and divide with negative numbers | 7.NS.2 |
| Factors, primes and composites | 4.OA.4 |
| Common factors | 6.NS.4 |
| Measure lengths | 2.MD.1 |
| Distances on a grid | 8.G.8 |
| Search in an organized way | None. It's a way of working, not a topic |

**For proof, confirmed on 2026-12-30.** Practice covers part of each: students order and check proofs, but don't write one from nothing.

| Skill | Codes |
|---|---|
| Prove facts about lines and angles | G-CO.9 |
| Prove facts about triangles | G-CO.10 |
| Prove facts about parallelograms | G-CO.11 |
| Judge claims, order an argument, find its flaw | None. It's a way of reasoning, not a topic |

## Added to the plan for Phase 2 (2026-12-25)

- The browser remembers the roster file and reads it again at sign-in, where it can.
- Names disappear from the page when the teacher's session ends. The list itself stays on the computer.

## Choices made in Phase 2 (2026-12-26)

Decided by the teacher:

| Choice | Notes |
|---|---|
| Homework is marked by completion. Any right answer earns full points | Tries, hints and the long way are saved and shown separately, for the mastery tracker in Phase 3. A new class's gradebook starts as "done or not done" |
| Late work is chosen for each assignment: accept it, marked late, for full points; or close at the due date | An extended date is never late |

Three changes to the plan, approved by the teacher:

| Choice | Why |
|---|---|
| Restoring uses a script that keeps the list of deletions | Cloudflare's restore replaces the whole database, that list included |
| The browser checks answers first, and the server checks them again | Students can work without a connection. The server's verdict is kept |
| The server stores an activity's settings without knowing what they mean | The list of settings is in each activity's page. Size and shape are still limited |

Made while building:

| Choice | Why |
|---|---|
| Extra credit counts by the percent right **first time** | With unlimited tries, everything ends up right |
| The browser says how long ago an answer was given | Work done offline isn't late. The teacher sees "sent later" |
| Signing in as a student ends a teacher's sign-in in that browser | One cookie holds both |
| A seat's number is never used again | An old name can't land on a new student |
| Codes are shown once, to print. A lost card is replaced | We keep only a scrambled version |
| "Assign to a class" is only a link | Guest pages still never contact the server |
| New package: `fflate`, for Excel files | Small, needs no others. Approved by the teacher |

## Speed flags and Google Classroom (2026-12-26)

Asked for by the teacher:

| Choice | Notes |
|---|---|
| Two flags for working too fast: all right, or mostly wrong | They need different responses. Neither changes points, and students don't see them |
| A spreadsheet tab laid out for Google Classroom | Last name first, a column for each assignment, numbers only |

Made while building:

| Choice | Why |
|---|---|
| The first flag says "Very fast, all right", not "AI" | Speed can't prove it, and this is a student record. The explanation names AI as one possibility |
| Judged by the first answer to each problem | A quick second try is normal |
| Times come from the student's browser | Reloading the page restarts a problem's clock, and a technical student could fake a time |
| Classroom's tab is typed in by hand | Its help pages describe importing grades only from Google Forms quizzes |
| In a "done or not done" class, that tab gives all the points or none | It matches the gradebook block. The teacher's own score replaces it |

## The site plan (2026-12-28)

Decided by the teacher. The three sections and open practice are built. The rest is Phases 2.0 to 2.4 of [the plan](CLASSROOM_PLATFORM_PROMPT.md#phases), which now includes all of this.

| Choice | Notes |
|---|---|
| The site has three sections: Learn, Practice, Play, in that order | Signing in adds My work or My classes, and locks nothing away |
| Practice is open to everyone | It says throughout that a visitor's work isn't saved |
| When someone is signed in, Learn and Practice may contact the class server | This changes today's rule that activity pages never do. Visitors still send nothing, and games and shared links never use the sign-in |
| What students browse is never recorded | Only assigned work and signed-in practice are saved |
| Any activity can be assigned, to a class or to some students | Exploring counts as done or not done, never as mastery. Others show "not assigned", never missing |
| Work done as a guest can be added after signing in | As practice. The teacher chooses whether it counts as homework |
| Unsent answers are cleared from a shared computer after 7 days | The student is warned first |
| Google sign-in waits for full-time classroom use | Class cards do the job until then |
| Each game has one card and one page, with a large switch for On your own or With your class | Built 2026-12-28. Bots can join either way. The Play page's filters are kinds of games, and its search finds the math. [How it works](MULTIPLAYER.md#play-against-bots) |
| Skill levels are shown as moon phases | Always with the level's name |
| Each student gets an avatar to dress and upgrade | It starts as the cat. Paid for with lunes, the site's moon coins, from activities, practice and class games |
| Class games pay lunes through a one-time code | Each player's screen shows one at the end, and they enter it on My work. The game never learns who anyone is |
| Class pages have a Hide names switch | For projecting |
| Students can ask for a nickname, and it shows nowhere until the teacher approves it | Built 2026-12-28. On the student's page and in games |

Made while building nicknames:

| Choice | Why |
|---|---|
| An approved nickname stays in use while a new one waits | Asking for a change shouldn't lose it |
| The teacher's answer names the nickname they saw | If the student changed it a second earlier, nothing unseen is approved |
| A refused nickname is deleted, and isn't written in the log | It may be somebody's real name, or rude |
| No two approved nicknames in a class are the same, whatever the capitals | They'd be mixed up in a game |
| A random pass proves a nickname in a game | Games still never use the sign-in, and nobody can borrow someone else's |

## Subject pages and next steps (2026-12-30)

Decided by the teacher. [Subject pages](SUBJECT_PAGES.md) is Phase 2.0. The rest is in [the plan](CLASSROOM_PLATFORM_PROMPT.md#one-next-step).

| Choice | Why |
|---|---|
| Subjects first, then units that fold | A busier single page would keep growing |
| Number puzzles are the last unit in Arithmetic | They're more challenging |
| Each subject opens with one thing to do, not with its first unit open | It asks for one action, and keeps every unit in sight |
| Due dates and progress show on closed units and subject cards too | Closed units hide the cards |
| One next step for each student, in the plan's order: homework, a set that was started, a skill being worked on, a recheck, a new skill, then the next activity | One clear thing to do. Students can always choose something else |
| A next step may suggest a skill the class hasn't been taught | Homework comes first, and nothing is locked |
| "New for you" skips activities with no practice set | Nothing is saved to show they're finished, so the same one would keep coming up. They can still be homework |
| Where a student left off comes only from saved work | The privacy page promises not to report what they look at |
| The student record is separate from the class seat, from Phase 2.1 | It's hard to change once real students sign in. For now it's deleted with its last seat, so nothing is kept longer. Keeping it after a class ends needs the school's approval |

Decided by the teacher for Phase 2.1:

| Choice | Why |
|---|---|
| The cookie that pages can read also says "student" or "teacher" | Play and activities can show the right bar without contacting the server |
| An activity is "Done" after one finished practice set, at any level | Simple to understand. Levels come with skills in Phase 3 |
| Late homework that's still open stays the first suggestion, with its date | It still counts, and nothing says the student is behind |
| "Things to look at" are nicknames waiting and homework done surprisingly fast | They're the two that need a teacher. Fast homework drops off two weeks after it was due |
| At most 30 new practice sets a day for each student | Far more than anyone would do, so a script can't fill the database |
| Practice tells a signed-in student that their teacher can see it | It's true from the first day it's stored. The page that shows it to the teacher comes in Phase 3 |

Made while building it:

| Choice | Why |
|---|---|
| Starting the same activity, way and level again carries on with the unfinished set | Nobody loses a half-done set, and two devices share one |
| A set nobody has answered isn't a next step | Only answers count as work. Nothing records what was only opened |
| Nothing is asked again until a list is on the screen | One request after a set, not one after every answer |
| When two pieces of homework are due together, the one already begun comes first | It's quicker to finish |
| If practice can't be saved, the student can still do it as a guest | A dropped connection shouldn't stop anyone practicing |

## Class data (2027-01-01)

Asked for by the teacher: see and use everything that's recorded, with pictures, to decide what to do next. The details are in [Class data](CLASS_DATA_PLAN.md). These are proposals until the teacher confirms them when Phase 2.5 starts:

| Proposal | Why |
|---|---|
| Overview is a phase of its own, 2.5, straight after 2.2 | Completion and common mistakes need no skill levels, so they can help sooner |
| Phase 3 is built in two parts, skills first | It was too large for one session |
| At most three things to look at first, each with a button | A page full of charts doesn't say what to do |
| One dot for each student, and counts rather than percentages | A class is about 30 people |
| Levels, groups and "slipping" are worked out when a page opens, never stored | They can't go stale, and they're deleted with the work |
| A set may keep a short summary of its own answers | Otherwise every visit reads a year of answers |

## To settle later

- The one value a standard gets in the gradebook. It starts as the lowest of its skills. A later phase can offer each class a choice.
- Whether the person who opens a room for friends should be able to play too.

- Whether the times that count as "very fast" are right. They're estimates until real students have used them. AI tools that click slowly won't be flagged at all.

- Whether two-step verification in Cloudflare Access is included in the free plan. Their documentation doesn't say.
- Cloudflare's free plan allows 10 ms of processing and 100,000 requests a day, and its database 100,000 rows written a day. Measure a full class against these before launch. By our estimate, 150 students doing 10 problems each write under 10,000 rows. Making a Shortest path set can take up to 16 ms on a laptop, so watch that one.
- Whether Cloudflare's limit on sign-ins works on the free plan. Staging accepted the setting on 2026-12-26, but nobody has tested going over it.
- Security headers now stop other websites from showing this one inside a frame. Links are unaffected.
