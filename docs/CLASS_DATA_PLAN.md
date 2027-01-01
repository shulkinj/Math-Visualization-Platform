# Class data: what a teacher sees, and what to do about it

_Planned 2027-01-01. Nothing here is built yet. It's built in two phases of [the class mode plan](CLASSROOM_PLATFORM_PROMPT.md#phases): **2.5, Overview** and **3, Mastery**._

**The goal:** a teacher opens a class and knows within ten seconds what to do next, such as who to talk to, what to teach again and what to assign. Every picture leads to an action, and every number leads to the students' own work.

- [Questions it answers](#questions-it-answers)
- [Where the data comes from](#where-the-data-comes-from)
- [What each number means](#what-each-number-means)
- [The pages](#the-pages)
- [How the pictures look](#how-the-pictures-look)
- [Spreadsheets](#spreadsheets)
- [How it's built](#how-its-built)
- [Privacy](#privacy)
- [Order of work](#order-of-work)
- [Testing it](#testing-it)
- [For the teacher to decide](#for-the-teacher-to-decide)

## Questions it answers

If a picture doesn't answer one of these, leave it out.

| The teacher asks | What answers it | What they can do from there | Phase |
|---|---|---|---|
| Did they do it? | **Completion**, one dot for each student | Extend the date, excuse, or reopen | 2.5 |
| Who is slipping? | **Each student's last homeworks**, side by side | Open the student's page. Talk to them | 2.5 |
| What did this homework show? | **One homework's page**: what was hard, and the mistakes made | Talk it through in class, with a real problem on the screen | 2.5 |
| Is it getting better? | **Week by week** for the class | Change how much is assigned, or when it's due | 2.5 |
| What do they know? | **Skills**, a grid of moons | Assign practice on one skill to those who need it | 3 |
| Which standards are covered? | **Standards**, with the parts not yet practiced | Plan the next unit. Fill in a gradebook that uses standards | 3 |
| What should I teach again, and to whom? | **Reteach**: ready-made groups | Assign practice to the group | 3 |
| How is this student doing? | **One student's report**, which prints | Use it in a meeting with the family | 3 |

## Where the data comes from

Every answer is already saved in the class database as it's given. The spreadsheet is made from that when the teacher downloads it. So the pages read the database, never a file, and the two can't disagree.

**Saved today for every answer:** the problem, what the student answered, right or not, which try it was, hints, the kind of mistake, whether it took the long way, the skills it shows, seconds, and when.
**For every set:** homework or the student's own practice, the activity, way and level, totals, and when it was started and finished.
**In code:** each skill's Michigan standards, and the skills it needs first.

That's enough for everything in Phase 2.5, and nearly everything in Phase 3. What's missing:

| Gap | Why it matters | Fix |
|---|---|---|
| The teacher can't see practice a student chose to do | It's saved, but no page or spreadsheet shows it | Phase 2.5 shows how much was done. Phase 3 counts it toward skills |
| "Every attempt" is a tab in the Excel file only, and covers homework only | The teacher wants to keep and analyze the detail | See [Spreadsheets](#spreadsheets) |
| No marking periods | "This term" can't be shown, and Phase 2.4 needs them too | Optional dates in Settings. Build them in whichever phase comes first |
| Reading every answer each time a page opens would cost too much | See [How it's built](#how-its-built) | A short summary on each set |

## What each number means

Each is one pure, tested function in `src/core/insights/`. The pages, the spreadsheets and the student's own page all use the same ones. Homework statuses and points already have theirs, in `src/core/homework.ts`: use them, don't write new ones.

### Completion

| Number | How it's worked out |
|---|---|
| **Expected** | Students given the homework, less those excused. From Phase 2.2, "Not assigned" isn't expected either |
| **Finished** | Expected students whose status is Done or Late |
| **On time** | Finished, and Done rather than Late. An extended date counts as on time |
| **Started** | At least one answer. Opening homework isn't recorded, so never claim a student "didn't open it" |
| **Student's pattern** | The last 6 homeworks they were expected to do, oldest first. Before 3, say "Not enough yet" |
| **Slipping** | 2 or more Missing in their last 4 that are past due, or 2 fewer finished than in the 4 before |
| **Where they stopped** | For Partly done: the problem they reached, and whether its last answer was wrong |

Always show counts, such as "24 of 28", and never a percentage alone.

### One homework

| Number | How it's worked out |
|---|---|
| **Right first time** | Problems right on the first try with no hint, out of problems done |
| **Needed more** | Problems right in the end, after another try or a hint |
| **Not yet** | Problems tried and never right |
| **Common mistakes** | Students who made each kind of mistake at least once. Count students, not answers, so one student trying ten times doesn't look like a class problem |
| **Stuck** | 3 or more wrong tries on one problem, or 3 times the class's middle time on that kind of problem |

**Students usually get different numbers,** so "problem 3" isn't the same problem for everyone. Group by skill and kind of mistake. Compare problem by problem only when the teacher chose one shared set.

### Skills and standards

The levels, rechecks and the rule for standards are already decided: see [Mastery and reports](CLASSROOM_PLATFORM_PROMPT.md#mastery-and-reports). This plan only adds how they're shown, and these:

| Number | How it's worked out |
|---|---|
| **Class on a skill** | How many students are at each level, with "Not enough yet" always shown as its own group |
| **Worth reteaching** | At least 5 students, and at least a third of those with enough evidence, are Still learning or share a mistake in the last 14 days |
| **Moved up, moved down** | Each student's level now, against their level 4 weeks ago, worked out from the same answers with an earlier date |
| **Standard's coverage** | Which of its skills have an activity, which the class has practiced, and which parts nothing here practices yet |

The thresholds are starting values, kept in one file, `src/core/insights/rules.ts`. Adjust them after real use.

## The pages

A class has six tabs: **Overview, Homework, Skills, Reteach, Students, Settings**. It opens on Overview. Homework, Students and Settings exist.

### My classes: one line more on each card (2.5)

Beside what's due next: a small row of dots for the last homework, and the first thing to look at, in words.

### Overview (2.5)

Three parts, and nothing else:

1. **Look at these first.** At most three, most useful first, each a sentence and a button. This is the most important part of the page.
   - "4 students have missed 2 of their last 4 homeworks." → _See who_
   - "9 of 26 forgot to reverse the sign on Tuesday's homework." → _See their work_
   - "Friday's homework: 11 haven't started, and it's due tomorrow." → _See who_
   - Nothing to say? "Nothing needs you today."
2. **Latest homework.** One dot for each student, grouped as Done, Late, Partly done, Not started or Missing, with the count beside each name. Pressing a group lists its students.
3. **Week by week.** Homework finished on time, late and missing, for the last 8 weeks or the marking period.

From Phase 3, a fourth: **Skills this month**, the five practiced most, each with its count at every level.

### Homework tab, and one homework's page (2.5)

- The grid stays as it is. Add a line under each column, "24 of 28 finished", and each student's pattern beside their name.
- Pressing a homework's title opens **its page**:
  - **Who:** the same dots as Overview.
  - **What was hard:** one bar for each skill, split into Right first time, Needed more and Not yet.
  - **Mistakes:** in words, most students first, each with one real problem, worked as the student did it and with no name. **Show this on the screen** opens it large, for the class to discuss.
  - **Worth a look:** the students who got stuck, and the speed flags that exist today, worded as they are now.
  - **Next:** _Assign again_ or _Assign something else_. From Phase 2.2, also _to these students_.

### Skills (3)

Students down the side, skills across the top, a moon in each cell. Already designed in [the plan](CLASSROOM_PLATFORM_PROMPT.md#teachers-my-classes-teach). Add:

- **By skill or by standard.** By standard, each column is a standard with its skills inside. A dotted column names a part that nothing here practices yet. Skills with no standard go at the end, with the reason.
- **A summary above the grid:** for each skill, one bar split by level. Pressing part of it picks out those students.
- **Order the students** by gradebook order or by who needs the most help on one skill. Never a ranked list with positions.
- **Then and now:** a switch that marks who moved up or down in the last 4 weeks.
- Show only skills the class has met, so the grid starts small. "Show all" has the rest.

### Reteach (3)

A short list of cards, the most students first. Each has:

- the skill or mistake, in words, with one real problem
- the group: who, and what each of them did
- a weaker skill it depends on, if that's the likely cause: "6 of these 9 are also still learning one-step equations. Start there"
- **Assign practice to these students**, already filled in with the activity, way and level
- afterward, **did it help?** The group's levels before, and after the practice was done

A card goes when its group has improved, or when the teacher presses _Done_. That press is the only new thing it stores.

### One student's page and report (pattern and work in 2.5, skills in 3)

Homework pattern, skills with their evidence, what they're working on, practice they chose to do, and their actual work. It prints on two pages in plain words, for a family with no account. It compares the student only with their own earlier work, never with the class.

## How the pictures look

- Use the Moonrise design and its color jobs. Teachers' pages stay plain: night purple, flat, no moving picture.
- **One dot is one student** where it fits. A class is about 30 people, so dots are clearer and more honest than percentages.
- **Never color alone.** Each status has its own shape and its name: full for Done, full with a clock hand for Late, half for Partly done, outline for Not started, dashed outline for Missing. Bars have their numbers written on or beside them.
- **No red and green grids.** Red isn't used for a student, a level or a late date. What needs attention is buttercream.
- Skills use the moon phases that are already decided.
- Small SVG and HTML components in `src/components/charts/`: `DotGroups`, `SplitBar`, `WeekBars` and `Pattern`. **No chart package.**
- Each picture has a one-sentence title that says what it shows, such as "24 of 28 finished". A **Show as a table** button gives the same numbers to screen readers and everyone else.
- Everything works by keyboard, at 1366 × 768, and on a phone, where grids scroll sideways with names in view.
- **Hide names** shows seats instead on every picture, list and group.
- Under 4 problems or under 5 students, say "Not enough yet" instead of drawing a trend.

## Spreadsheets

The teacher can take everything away to analyze however they like. All are made in the browser, by seat, with names only if asked for.

- **Every answer, as CSV:** one row for each answer, from homework and the student's own practice. It adds to today's columns: source, activity, way, level, skills, standards, when the set was started and finished, and whether it was sent later.
- **Skills, as a tab and a CSV** _(3)_: one row for each student and skill, with the level, the problems behind it, and the standards.
- **Common mistakes, as a tab** _(2.5)_: homework, mistake, and how many students.
- **What each column means, as a tab:** its name, what it is, and its possible values.
- Column names and their order are a promise, because teachers build on them. A test fails if one changes. New columns go at the end.
- Dates are written as 2027-01-15 14:30, true and false as Yes and No, and lists with semicolons, so every spreadsheet program reads them.

## How it's built

**Where the work happens.** The server sends saved work, and the browser works out the numbers, as it does now. The server never stores a level, a group or a judgment about a student.

**Reading less.** A class of 30 doing three sets a week of 10 problems makes roughly 45,000 answers in a school year, allowing for second tries. Reading them all each time a tab opens could use up the free database's daily reads, which are [5 million rows](https://developers.cloudflare.com/d1/platform/pricing/). Reading sets instead is about 3,000 rows. So:

1. Overview and completion use only the sets' running totals, which exist.
2. Add one column to `practice_sets`, `summary`: for each problem done, its skills, tries, hints, mistakes, long way, seconds to the first answer, and day. It's written in the same step as the answer, like the running totals. It's only a shorter copy of the answers, so it can be rebuilt from them, and a test does that and compares. This changes the earlier plan, which said Phase 3 needed no new columns.
3. One new request, `GET /api/teach/classes/:class/insights?since=`, returns the sets with their summaries, a page at a time. The browser keeps them in memory while the class is open, and asks only for what's new.
4. Answers themselves are read only when the teacher opens a student's work, or downloads a spreadsheet.

Measure before building step 2: make a full school year of made-up work, and read the row counts and times. If reading the answers themselves turns out cheap enough, leave step 2 out and say so.

**Files**

| Where | What |
|---|---|
| `src/core/insights/` | `completion.ts`, `homework.ts`, `skills.ts`, `reteach.ts`, `firstThings.ts` (what goes in "Look at these first") and `rules.ts`. Pure, no dates read from the clock |
| `src/components/charts/` | The four pictures |
| `src/classroom/teach/` | `OverviewTab`, `HomeworkPage`, later `SkillsTab`, `ReteachTab` and `StudentReport` |
| `src/classroom/sheets/` | New tabs, built from the same functions |
| `server/` | The new request, the migration with the next free number, and filling in `summary` for sets that exist |
| `scripts/` | The made-up class |

Every query still goes through the teacher's data layer, so a teacher reaches only classes they teach. The new request goes in the test that tries every route as the wrong person.

## Privacy

- Nothing new is collected from students. These pages show work that's already saved, to the teacher who could already open it.
- Levels, groups and "slipping" are worked out when a page opens and aren't stored. They're deleted with the work they come from.
- **No automatic decisions.** Nothing changes a grade, assigns work or contacts anyone by itself. The teacher presses every button.
- Nothing goes to an AI service. "Look at these first" is a few written rules, and each says what it's based on.
- Say what the data shows, not what a student is like: "3 homeworks missing", never "unmotivated". Never guess why.
- Students see their own work and levels only. "Slipping", groups and speed flags are never shown to students. The report leaves them out.
- Names are added in the teacher's browser, as now. Groups are sent to the server only as seats, when the teacher assigns.
- Opening a class's insights, and exporting, are written in the audit log.
- Update `docs/PRIVACY.md` in the same change: that answers are also summarized for the teacher, by class and by student. The [launch list](CLASS_MODE_LAUNCH.md) promises "no profiles" in writing, so that sentence must say what skill levels are: for teaching this class, and never used for anything else. Ask the school to agree to it.

## Order of work

**Phase 2.5, Overview.** It can start as soon as 2.2 is done, which adds "Not assigned" and assigning to some students. It doesn't need 2.3 or 2.4, and it's useful before mastery exists.

1. Make the made-up class, and measure.
2. Show the teacher a picture of Overview and of one homework's page, with made-up students. **Wait for approval before building them.**
3. The completion and homework functions, with tests.
4. The request, and `summary` if it's needed.
5. The four pictures, then Overview, the homework page and the student's pattern.
6. The CSV of every answer, Common mistakes, and What each column means.

_Done when:_

- a teacher can find every planted problem in the made-up class from Overview, without a spreadsheet;
- each number on the screen opens the work behind it, and matches the spreadsheet;
- excused and not assigned students never lower a count;
- a class with no homework, one student, or nothing finished shows something sensible;
- every picture works by keyboard, as a table, in Hide names, and without color;
- a full year of made-up work opens in under 2 seconds on a Chromebook, and a day of normal use stays under a tenth of the free plan's reads;
- and `docs/PRIVACY.md` matches.

**Phase 3, Mastery,** in two sessions, because it's large:

- **3.1, Skills:** the mastery and recheck functions, My skills for students, the new next steps, the Skills tab by skill and by standard, and the Skills spreadsheet.
- **3.2, Reteach and reports:** the Reteach tab, "did it help?", then and now, the one-student report, and grading by standards.

Its "Done when" list is in [the plan](CLASSROOM_PLATFORM_PROMPT.md#phases). Add: the Skills grid, the Reteach groups and the report agree with each other for every made-up student.

**Later, if teachers ask:** comparing two classes of the same course, a weekly summary to print, and a seating-group maker.

## Testing it

`npm run class:sample` fills the local database, never a shared one, with a class of 30 and 12 weeks of work, the same every time. Some students are made to show something, and tests check that the pages find exactly those:

| Made-up student or group | Must show |
|---|---|
| 9 who forget to reverse an inequality | One mistake with 9 students, and later one Reteach group |
| 3 who stop doing homework in week 8 | "Slipping", by week 10 |
| 1 absent for two weeks and excused | Not slipping |
| 1 who adds tops and bottoms until week 6, then stops | Moved up. Not in today's group |
| 1 who guesses quickly | The rushing flag, and not Mastered |
| 1 with only three problems | "Not enough yet" everywhere |
| 1 who is always right by the long way | Getting there, with the reason |
| 1 who practices a lot and does no homework | Skills shown, and homework still missing |

## For the teacher to decide

Each has a default. Ask when its phase starts, all together.

| Question | Default |
|---|---|
| Build Overview (2.5) right after 2.2, before receipts and scored practice? | Yes. It helps every day, and the others can wait |
| What counts as slipping? | 2 missing of the last 4 |
| When is something worth reteaching? | 5 students, and a third of those with enough evidence |
| Does a student's own practice count toward skills? | Yes, as already decided. It never counts as homework |
| Show the teacher how much optional practice each student does? | Yes, on the student's page only. Students are already told their teacher can see it |
| Which dates are the marking periods? | None until they're entered. Until then, show the last 8 weeks |
| Should the report for families show seat or name? | The name, added on the teacher's computer when it prints |
