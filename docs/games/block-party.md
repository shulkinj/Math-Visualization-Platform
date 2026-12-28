# Block Party

Everyone rolls a 1×1×2 block to their own goal, on the same board, at the same time. Everyone in a pod secretly plans up to 3 moves ahead. Each turn, everyone's next move happens at the same time. Blocks bump, block each other and fall. Stand your block on your goal to dock, score, and set off again for another lap.

This is the first version. It's a logic puzzle and doesn't teach a standard.

- [Teacher guide](#teacher-guide)
- [Rules](#rules)
- [Pods](#pods)
- [Every option](#every-option)
- [Work on the code](#work-on-the-code)
- [Left for later](#left-for-later)

## Teacher guide

**Players:** 1 to 40. Up to 16 play at once, and in a bigger class some watch each round and take turns. **Time:** about 13 minutes for 3 rounds, going by simulated games. It hasn't been timed with a real class.

1. Open `#/host` and pick **Block Party**. The setup page lists the rounds, and the lobby says how the class will be split.
2. To try it alone, turn on **Practice with bots** and press **Play**. Turned on in a room, the bots join your students.

| You want to                 | Do this                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------- |
| See one pod bigger          | Click it, or press 1 to 4. Esc shows them all                                         |
| Hold or hurry one pod       | **Pause** or **Resolve now** on its panel. Anyone with nothing planned is out of time |
| Finish the round            | **End round now**                                                                     |
| Hurry every pod by one turn | **Next step**, while a round is on                                                    |
| Move a student              | Between rounds, drag a name to a pod, or onto another name to swap                    |
| Need more time for that     | **Pause**, in the bar at the top                                                      |

Students tap up to 3 arrows and see where each roll would take their block. **Undo** takes back the last one and **Clear** takes back them all. Keys work too: arrows or WASD, space to wait, Backspace to undo and Esc to clear. A student whose pod is done, or who is sitting out, can watch any other pod.

Sound is off until you press the sound button. The pod in focus, or under the pointer, is heard in full and the others quietly.

## Rules

- **Plans** hold up to 3 moves. The first happens this turn and the rest wait their turn. You can add, undo or clear until then. Only you see your plan. The others see just that you're ready.
- **Turns** go as soon as everyone in the pod has something planned and the last turn has been seen, or when time runs out. The last person to plan has a moment to change their mind. Being first earns nothing.
- **A bump, a fall or a dock clears your plan.** While your block is off the board, you can plan its next lap.
- **Bumps:** two blocks heading for the same tile both bounce back. So do two that would trade places, and one that runs into a block that isn't moving. A bounce can stop the block behind it. Following a block that really moves away is fine.
- **Falling:** over a gap, off the edge, or standing up on a cracked tile. Lying across cracked tiles is safe. A block that falls comes back at its start the next turn. A bounce comes first, so a block that bounces doesn't fall.
- **Docking** takes standing up on your own goal. Another player's goal is a plain tile to you.
- **Waits:** 3 for each round. Running out of time uses one. With none left, the block is nudged: a safe roll, chosen by chance.
- **Points:** 3 for each dock. For each lap, the first in the pod gets 2 more and the second 1 more. Ties share, and the next place is skipped.
- **A round** lasts twice the shortest path plus 6 turns, so there's time for about two laps.
- **Drones** fill empty seats. They roll about by chance, bump like anyone, and never score.

## Pods

Each pod plays at its own speed and never waits for another. New ones are made every round:

- **Shuffle** mixes the class so students meet as few of the same opponents as possible.
- **Bracket** is a ladder. After a random first round, the leaders play in Gold, then Silver, Bronze and Copper. Everyone plays every round. With the Finals on, Gold in the last round is the championship.

With more than 16 students, nobody sits out twice in a row unless there are more than 32. Students who sit out more often have fewer chances to score, so for a big class choose enough rounds for turns to even out.

## Every option

| Option                | Starts at | Notes                                                  |
| --------------------- | --------- | ------------------------------------------------------ |
| Rounds                | 3         | 1 to 8                                                 |
| Pods                  | Shuffle   | Or bracket                                             |
| End with the Finals   | On        | Bracket only                                           |
| Number of pods        | Automatic | Or 1 to 4                                              |
| Players in a pod      | 4         | 2 to 4. What automatic aims for                        |
| Most time for a turn  | 20 s      | The clock also allows 2.5 s for watching the last turn |
| Most time for a round | 9 min     | Each pod still finishes the turn it's on               |
| Practice with bots    | Off       | Up to 12, at three skills or a mix                     |

## Work on the code

| File                    | Job                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `board.ts`              | Rolls, tiles, and turning or flipping a map                                                                |
| `resolve.ts`            | One turn: who bounces, falls, docks and comes back. Returns a trace, pass by pass                          |
| `solve.ts`              | Shortest paths                                                                                             |
| `maps/`                 | The maps, and `check.ts`, which says what's wrong with one                                                 |
| `pod.ts`                | One pod's game. It can't name another pod, so pods can't affect each other                                 |
| `state.ts`, `rules.ts`  | The season: rounds, breaks, late joiners and the teacher's controls                                        |
| `views.ts`              | What each student and the projector are sent. A plan goes only to its owner                                |
| `scene.ts`, `reveal.ts` | A board as a 3D scene, and a trace as an animation, both as plain data for the [3D engine](../ENGINE3D.md) |
| `audio.ts`              | Which pod is heard, how loud, and from which side                                                          |
| `bots.ts`, `sim.ts`     | Bots and the simulator                                                                                     |

Pods are planned by `planPods` in `src/multiplayer/pods/`, which any game can use.

**To add a map,** put it in `maps/two.ts` or `maps/four.ts` and run `npm test`. It must look the same after a half turn (two seats) or a quarter turn (four seats), take 9 to 12 rolls, have goals that can be entered two ways, make the players' paths meet, and have no spot where one parked block shuts someone out.

**To check balance:**

```bash
npm run sim -- block-party --players 16 --pods 4 --pod-mode bracket
```

In 20 games of 16 bots, each player averaged 1.4 docks and 2.9 bounces a round, and 7% of rounds went by without a dock. Average points a round were 3.5 for novice bots, 6.6 for average ones and 8.6 for sharp ones. Bots never choose to fall and always plan in time, so the simulator's falls and nudges are always 0.

## Left for later

Boards for 8 players, teams, hints, a rule for standoffs, replays, awards and a richer look are planned for the next versions.
