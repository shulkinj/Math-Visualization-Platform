# Life Wars

Everyone has a small zone on one shared board. Each round, everyone secretly plants up to 8 cells in their zone. Then the whole board runs by the rules of Conway's Game of Life, and cells grow, fade and spread into other people's zones. You score every cell that's your color at the end.

- [Teacher guide](#teacher-guide)
- [Rules](#rules)
- [Every option](#every-option)
- [Work on the code](#work-on-the-code)

## Teacher guide

**What it's for:** seeing how a few simple rules, repeated, lead to results nobody expects. Students predict, test, compare and explain. It suits a fun day or a club. It doesn't cover a course standard.

**Time:** allow about 15 to 20 minutes for 4 rounds. **Players:** 2 to 40. Two students sharing a laptop can join as "Ava & Ben".

### Before class

1. Open `#/play`, choose **Life Wars**, and pick **With your class**.
2. The usual settings are a good start. With 8 or more players, everyone is put into 4 teams, so the board has 4 colors to follow instead of 40.
3. To try it alone, pick **On your own** and press **Play**. You play against 7 bots unless you change that. With a small class, add bots.

### During the game

| Step             | Students                                        | You                                                                    |
| ---------------- | ----------------------------------------------- | ---------------------------------------------------------------------- |
| How Life works   | Step through five short examples, or skip them  | The examples play by themselves. Press a number to stop on one         |
| Place your cells | Plant cells, test their zone alone, and lock in | The board shows only how many are in. Encourage everyone to test first |
| The board runs   | Watch their own zone, or the whole board        | Before you press **Run the board**, ask what they expect               |
| Look back        | See what happened to their cells, with a slider | Use the question on the board. Press a highlight to go to it           |
| Final scores     | See the scores, and any awards they won         | Ask an award winner what they tried                                    |

### Good to know

- **Testing matters most.** In games between bots, cells placed at random left nothing at the end about half the time. Bots that tried 5 ideas first were left with nothing only 6% of the time.
- **A test isn't a promise.** It runs a student's zone alone. In the shared run, more than half of the zones turned out differently because of their neighbors. That difference is worth talking about.
- **Memorized patterns don't win.** Every zone starts with the same 3 wild cells, in new places each round. They get in the way of any opening learned beforehand.
- **No one is rushed or knocked out.** Speed earns nothing, and everyone gets a fresh zone each round. If time runs out, whatever is planted counts.
- **Patterns** adds a mark to every color, on that screen only. It helps anyone who finds the colors hard to tell apart.
- **With less movement** set on a computer, that screen shows the start, a few generations on the way, and the end. The slider still shows every one.
- **Sound is off** until you press the sound button.
- **Late students** get a zone when the next round starts. Someone who refreshes comes back to the same cells, with the same number of tests left.

## Rules

- **The board.** Everyone's zone is 8 by 8, with a gap of 4 between zones. The edges wrap around, so nobody is stuck in a corner. Zones are shuffled every round.
- **Each generation,** every cell counts the live cells among the 8 around it, and the whole board changes at once.
  - A live cell with 2 or 3 live neighbors stays, and keeps its color. Otherwise it goes.
  - An empty cell with exactly 3 live neighbors comes alive, in the color that at least two of them share.
  - If all three are different colors, the new cell is **wild**. It's alive, but it belongs to nobody.
- **Wild cells at the start.** They're in the same places in every zone, everyone can see them, and nobody can plant on them.
- **Score.** One point for each cell of yours alive after the last generation, added up over the rounds.
- **Teams.** Teammates share a color. They see each other's cells once those are locked in. A team's score is all of its cells.

**Awards:** Full Bloom (most cells at the end of one round), Explorer (most cells born in other colors' zones), Rock Solid (most cells in patterns that settled) and Fresh Idea (biggest gain from one round to the next). Anyone can win one, whatever team they're on, and ties share it.

## Every option

| Option                     | Default               | What it does                                                                                        |
| -------------------------- | --------------------- | --------------------------------------------------------------------------------------------------- |
| Rounds                     | 4                     | 1 to 8                                                                                              |
| Generations                | 30                    | 20, 30 or 50. With more, zones affect each other more. 30 take about 12 seconds to watch            |
| Colors                     | 4 teams for 8 or more | Or one for each player, or 2 to 6 teams. Teams chosen in the lobby are used instead                 |
| Cells to place             | 8                     | 5 to 12                                                                                             |
| Wild cells                 | 3                     | 0 to 5. With none, a memorized opening does very well                                               |
| Test runs each round       | 10                    | 5, 10, 20, or as many as they like                                                                  |
| Most time to place         | 90 seconds            | 30 to 240                                                                                           |
| Start each round by itself | Off                   | On, the look back ends once every student is ready, or after 90 seconds. Games alone always do this |

## Work on the code

The rules of Life are in `src/core/life/`, for any activity to use. The game is in `src/games/life-wars/`.

| File                                | What's in it                                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `core/life/board.ts`, `zone.ts`     | One generation, a whole run, whose a new cell is, and running a zone alone                           |
| `rules.ts`, `state.ts`, `layout.ts` | The phases, what players can do, and where zones go                                                  |
| `views.ts`                          | Who may see what                                                                                     |
| `intros.ts`, `Intro.tsx`            | The examples (run by the same code as the game, with tests for what they say)                        |
| `Placer.tsx`                        | Planting and testing. Tests never leave the student's device                                         |
| `LifeBoard.tsx`, `look.ts`          | Painting the board, and the mark for each color                                                      |
| `show.ts`, `useRun.ts`              | The run's timing, and its clock. The host sends what was planted, and each screen works out the rest |
| `debrief.ts`, `awards.ts`           | The highlights, the questions and the awards                                                         |
| `bots.ts`, `sim.ts`                 | Bots, which get only a student's view, and the balance report                                        |

Check rules, leaks and balance with bots:

```bash
npm run sim -- life-wars --players 25
```

Add `--rounds 2`, `--generations 50`, `--colors off`, `--wild 0`, `--seed 7`, `--skill hard` or `--games 40`.
