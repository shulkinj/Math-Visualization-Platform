# Block Party

Roll 1×1×2 blocks to their goals by planning whole routes first, then running every route at once. Everything is in the open and nothing is left to chance, so you can work out the whole run before you press the button. One bump and it stops.

There are two games, which share one planner:

- **Convoy** is for a class. A team of 2 to 4 gets all its blocks home together, in as few turns as it can.
- **Clockwork** is for one person. Get one block past gray blocks that repeat a loop. A whole class can play it too, each on their own.

It's a logic puzzle and doesn't teach a standard.

- [Teacher guide](#teacher-guide)
- [Rules](#rules)
- [Every option](#every-option)
- [Work on the code](#work-on-the-code)
- [Left for later](#left-for-later)

## Teacher guide

**Players:** 1 to 40, and everyone plays every round. **Time:** 4 rounds of up to 6 minutes each, plus time to talk about the best runs. It hasn't been timed with a real class.

1. Open `#/game/block-party`, choose **With your class** and press **Open the room**. The lobby says how many teams there'll be.
2. Students get a moment to find their team. Teammates need to talk, so let them sit together.
3. The whole class has the same board. Your screen shows it and how each team is doing, but never anyone's routes.
4. When every team is done, or time is up, your screen replays up to 4 different best runs side by side. Click one, or press 1 to 4, to see it bigger, and Esc to see them all.

| You want to                       | Do this                                                                    |
| --------------------------------- | -------------------------------------------------------------------------- |
| Finish the round                  | **End round now**                                                          |
| Show a way to do it in the fewest | **Show an answer**, once the round is over                                 |
| Go on                             | **Next board**. Nothing moves on by itself after a round                   |
| Try it yourself first             | Choose **On your own** on the game's page                                 |

**If a student does nothing for a minute, or drops off,** their teammates can plan that block too. It goes back to its owner as soon as they do something. A block nobody owns, in a team smaller than the board, can be planned by anyone on the team.

**If one student is planning for everyone,** remember that they can't change a block whose owner is active. Ask each student to explain their own block's route.

## Rules

- **A route** is a list of moves: rolls, and waits. It can have up to 24.
- **Every turn,** all the blocks make their next move at once. A block whose route has ended stays where it is.
- **Home** is standing up on your own goal. A block that's home is out of the way from the next turn on. Another block's goal is a plain tile to you.
- **A bump** is two blocks ending a turn on the same tile, or trading places. Following a block that moves away is fine. A bump stops the run, and everyone goes back to the start with their routes kept.
- **Look ahead:** the slider shows where every block will be on any turn. A roll from there replaces the rest of that block's route. A wait goes in between, and pushes the rest back a turn.
- **To run,** someone presses **Run**. It goes as soon as everyone who's active agrees, or 10 seconds later. Changing any route calls it off.
- **Points:** 10 for getting every block home in the fewest turns possible, less 1 for each extra turn and 1 for each bump before it (3 at most). Getting home is always worth at least 4. A team that doesn't make it gets 1 for each block it got home in its best run, up to 3. Everyone on the team gets the same.
- A team that's home can try again for more. Only its best counts.

Keys: arrows or WASD to roll, space to wait, Backspace to undo, `,` and `.` to go back and on a turn, and 1 to 4 to choose a block.

## Every option

| Option                | Starts at    | Notes                                                      |
| --------------------- | ------------ | ---------------------------------------------------------- |
| Game                  | Convoy       | Clockwork, when playing alone                              |
| Boards                | Easy to hard | Or all easy, medium or hard. None comes up twice in a game |
| Rounds                | 4            | 1 to 6                                                     |
| Team size             | Up to 4      | Pairs have two blocks each. Teams of 3 get boards with 3   |
| New teams every round | Off          | On, students are kept from meeting the same people again   |
| Most time for a round | 6 min        | 0 for no limit, which is what playing alone uses           |

## Work on the code

| File                       | Job                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| `board.ts`                 | Rolls, tiles, and turning or flipping a board                                                 |
| `run.ts`                   | What happens when a set of routes is run                                                      |
| `solve.ts`                 | The fewest turns a board can be done in, by trying everything                                 |
| `boards/`                  | The 54 boards, and `check.ts`, which says what's wrong with one                               |
| `state.ts`, `rules.ts`     | Teams, rounds, points, late students and the teacher's controls                               |
| `views.ts`                 | What each student and the projector are sent. Routes go only to the team until the round ends |
| `scene.ts`                 | A board and a run as plain data for the [3D engine](../ENGINE3D.md)                           |
| `Planner.tsx`, `Stage.tsx` | Planning routes and looking ahead, and drawing the board                                      |
| `bots.ts`                  | A stand-in for a student, for the simulator and tests                                         |

**To add a board,** put it in one of the files in `boards/` with its `best` and an `answer`, and run `npm test`. The tests prove that nobody can do it in fewer turns, that the shortest routes alone don't work, and that the blocks really get in each other's way.

**To play a whole class with bots:**

```bash
npm run sim -- block-party --players 30 --mode convoy
```

## Left for later

Moving a student to another team, bots as teammates, boards for more than 4 blocks, special tiles, and students making boards for each other.
