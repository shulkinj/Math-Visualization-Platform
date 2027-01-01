# Roadmap

_Updated 2027-01-01_

- [Goals](#goals)
- [Now](#now)
- [Next](#next)
- [New activities](#new-activities)
- [Games](#games)
- [Later](#later)

## Goals

1. **Teach with it in 2027.** Use it heavily in one teacher's classes, with a few others trying it.
2. **Cover every Michigan high school math standard.** Algebra 1, then Geometry, then Algebra 2. Games are for fun days and don't count toward this.
3. **Show what each student has mastered, and what to do about it.** Optional sign-in, checked practice, results that fit a gradebook, and class pages that point to who needs help and with what.
4. **Keep guest use free of logins, for good.**
5. **Share it more widely later.** Other teachers first, then possibly districts.

## Now

Each is being built on its own branch. A tick means built, not that it's on the live site.

- [x] **A look of its own.** The Moonrise design replaces the 3Blue1Brown style: smart, welcoming, whimsical, not childish. It should be obvious what to do and what's right.
- [x] **Three sections: Learn, Practice, Play.** One top bar and layout. Learn opens first. Every link already shared keeps working.
- [x] **Open practice.** Anyone can do a practice set. It says clearly that a visitor's work isn't saved, and nothing is sent.
- [x] **One page for each game.** One card and one button on Play, with kinds of games for filters. Each game's page has a large switch for [on your own or with your class](MULTIPLAYER.md#play-against-bots), and bots can join either way.
- [x] **A 3D engine** for games and activities, with a 2D fallback for computers that can't show it.

## Next

- [x] **Nothing a student presses is met with silence.** At the end of what an activity can do, it says why and what to try, and it's never counted as an answer. Live since 2027-01-01
- [x] **Report a bug:** a link beside Privacy, open to everyone. [How to read the reports](BUG_REPORTS.md). Live since 2027-01-01
- [ ] The section words kept clear of the moving picture on phones

**Practice sets,** in this order. Each has levels on one idea, and ends with Spot the mistake.

- [ ] **Tile Rectangles:** a quadratic is a rectangle, and its factors are the sides
- [ ] **Ways Back:** every number except 0 has a move that undoes it
- [ ] **How Do You See It?:** one pattern, many equal rules. Needs a pattern maker first

**Class mode,** tested with made-up students until [the launch list](CLASS_MODE_LAUNCH.md) is done.

- [x] **Nicknames:** a student asks for one, and it shows on their page and in games only after the teacher approves it. On the test site
- [x] **Phase 2.0, subject pages:** Learn and Practice open on subjects, with units that fold, one thing to do first, and one Filters button. No accounts. [How it works](SUBJECT_PAGES.md)
- [x] **Phase 2.1, signed in everywhere:** one top bar, My work, My classes, progress on cards, practice that saves, a student record separate from the class seat, one next step for each student, and due dates on closed units. The server never learns what a student browses. On the test site since 2026-12-30
- [ ] **Phase 2.2, assign anything, to anyone:** a class, a few students, or one who was absent, including activities with no practice set
- [ ] **Phase 2.5, class overview:** straight after 2.2. Who finished, who is slipping, what each homework showed, and the three things to look at first, in pictures. Every answer as a CSV, with a guide to its columns. [The plan](CLASS_DATA_PLAN.md)
- [ ] **Phase 2.3, nothing gets lost:** receipts for saved work, and a way to add a set finished before signing in
- [ ] **Phase 2.4, scored practice:** a teacher chooses for each class which activities count, and students see the choices. Any of them can be extra credit, up to a limit on points
- [ ] **Phase 3, mastery,** in two parts. [What the teacher sees](CLASS_DATA_PLAN.md#the-pages)
  - [ ] **3.1, skills:** skill levels, next steps by skill, rechecks a few weeks later, and a class grid by skill or Michigan standard
  - [ ] **3.2, reteaching and reports:** ready-made groups to reteach, whether it helped, who moved up, and a report for one student
- [ ] **Phase 4, collectibles:** an avatar that starts as the cat, dressed with lunes, the site's moon coins, earned from activities, practice and class games. A teacher can turn it off

What each page shows, and how it looks, is in [the plan](CLASSROOM_PLATFORM_PROMPT.md#the-signed-in-site).

## New activities

Algebra 1 first, in this order. Standards are proposals until the teacher confirms them.

| Topic               | Activities, first one first                                      | Standards                 |
| ------------------- | ---------------------------------------------------------------- | ------------------------- |
| Order of operations | How Many Answers? _(live)_, The Best Agreement                   | A-SSE.1, A-SSE.2          |
| Quadratics          | The Missing Corner, Two Numbers That Add to 10                   | A-REI.4, A-SSE.3, F-IF.8  |
| Lines and slope     | Which Is Steeper?, Which Points Obey?, How Deep Was It at First? | A-REI.10, A-CED.2, F-LE.5 |
| Systems             | Two Clues, When Are They Equal?                                  | A-REI.5, 6, 10, 11        |
| Functions           | Mystery Machine, Move the Picture                                | F-IF.1, 2, 5, F-BF.3      |
| Growth              | Can You Stay Ahead?, What Comes Between?                         | F-IF.3, F-LE.1, 3, F-BF.2 |

**Number puzzles,** alongside these. They share [their rules](PUZZLES.md) and some code, which are ready. Four of the seven are built.

- [x] Odd Sum Out _(live)_
- [x] Signs Wanted _(live)_
- [x] Crossed Facts _(live)_
- [ ] Target Rings
- [ ] Common Ground
- [x] Knight Errands _(live)_
- [ ] Go the Distance

**Proof,** three activities that share `src/core/proofs/`:

- [x] Are You Sure? _(live)_
- [ ] The second one
- [x] Can It Be Done?, levels 1 to 3, live since 2027-01-01. Still to come: cups to flip, and a mix that ends with taking stones

**The rest:**

- **Inequalities, alongside Algebra 1:** Inequality Shading, Guess My Club, Make a Club, Feasible Region (A-REI.12). They can reuse Half-Plane Land Grab's shading. Slope Fan goes with Which Is Steeper?
- **Then, to finish Algebra 1:** data (the largest gap), units, and rearranging formulas.
- **Geometry,** first: No Numbers Allowed, compass and ruler constructions. Its board, checker, Learn page and first four levels of practice (Same length, Cut in half, Square and parallel, Inside a circle) are live since 2027-01-01. Next: level 5.
- **Then in Geometry:** moving figures, proof, similarity, right triangles, circles, solids, probability.
- **Algebra 2:** polynomials, rational and radical expressions, complex numbers, logarithms, trigonometry, statistics, vectors and matrices.

## Games

| Order | Game                                                                | Notes                                                                                                |
| ----- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1     | Block Party, next steps                                             | Convoy and Clockwork are live. Next: try them with students. [Ideas](games/block-party.md#left-for-later) |
| 2     | [Life Wars](games/life-wars.md) _(built)_, The Hidden Rule          | The cheapest to build                                                                                |
| 3     | Fake Equivalents, round two                                         | After students have played the first                                                                 |
| 4     | Sealed Programs, Mirror Maze                                        | Reuse Block Party's moves and the 3D engine                                                          |
| 5     | Branch Cutters, Sudoku Steal, Minesweeper Standoff, Cops and Robber | Logic games                                                                                          |
| 6     | Half-Plane Land Grab, version 2                                     | After students have played the first. [Where to start](games/half-plane-land-grab.md#left-for-later) |

## Later

- **Teaching tools:** a QR code in the Share panel, a presenter mode, step-by-step walk-throughs, saved presets, and one command to start a new activity.
- **A growing site:** a course filter when Geometry starts, and search by standard.
- **School Google accounts,** and grades in Google Classroom. This waits for full-time classroom use. Class cards always work without it.
- **Results kept only on a school computer,** if the school says no to online storage.
- **Live class sync:** one activity across every student's device. Decide after class mode is settled.
- **Before wider use:** an accessibility check (WCAG 2.1 AA), feedback from the first teachers, and Cloudflare's limits.
