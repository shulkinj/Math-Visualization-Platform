# Half-Plane Land Grab

Everyone starts with a small plot on a shared map of points. Each round, everyone secretly builds one fence: an inequality like `y ≥ 3/2 x + 4`. It claims the free points on its side, within reach. When two claims overlap, the **tighter fence wins**: whoever claimed fewer free points gets the ones they both covered.

- [Teacher guide](#teacher-guide)
- [Rules](#rules)
- [How the game grows: the ramp and spice](#how-the-game-grows-the-ramp-and-spice)
- [Every option](#every-option)
- [Work on the code](#work-on-the-code)

## Teacher guide

**What it's for:** connecting an inequality to a region. Students choose the slope, the point, the side, and whether the line itself counts, and every choice shows up on the map. It suits graphing linear inequalities, and with spice, systems of two.

**Time:** about 25 minutes for 8 rounds. **Players:** 2 to 40. Two students sharing a laptop can join as "Ava & Ben".

### Before class

1. Open `#/host` and pick **Half-Plane Land Grab**.
2. Choose the rounds. For a full class, choose **Map size: Roomy** and a **Reach** of 3 or 4, or most of the land goes in round 1 (see [Making the land last](#making-the-land-last)).
3. To try it alone, turn on **Practice with bots** and press **Play**. You play as a student in the same tab.

### During the game

| Step      | Students                                       | You                                                                  |
| --------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| New twist | See a worked example of anything new           | Let it play, or press a step to go back to it                        |
| Plan      | Build a fence, check points in it, and lock in | The board shows only how many are in. Ask what a tighter fence costs |
| Reveal    | Watch the fences go up and the land change     | Before a contest is decided, ask "Which fence is tighter?"           |
| Look back | See what their own claim won                   | Use the question on the board. Press a highlight to go to it         |
| Final map | See the finished map and any awards they won   | Ask who found a claim nobody else could take                         |

### Good to know

- **No one is rushed.** Speed earns nothing. The time limit is only a cap, and the round ends early once everyone is in. If time runs out, a claim someone has started counts as it is.
- **Checking a point is free.** Students tap **Check**, then any point, and see its numbers put into their inequality.
- **Nobody is knocked out.** Land you own can't be taken, and anyone far behind the leader reaches one step farther.
- **Calm mode** turns off the movement for the whole class. **Patterns** adds a texture to every color, on that screen only.
- **Sound is off** until you press the sound button.
- **Late students** get land when the next round starts. Someone who loses their connection comes back to the same claim.

### Making the land last

On the standard map with a reach of 6, bots playing 12 at a time left about 5% of the land free after round 1. That makes for a quick, crowded game, with little left for later rounds. The setup warns you when this is likely. On a roomy map with a reach of 4, the same 12 bots still had 77% free after round 1 and 8% after round 8.

If nobody can claim anything more, the game goes to the final map early.

## Rules

- **Map.** Every point is worth 1, except gems worth 3 or 5.
- **Start.** Everyone gets a flag and the 3 by 3 plot around it.
- **Claim.** Choose a starting point on your own land, then a fence: a point it goes through, a slope and a side. You claim every free point on that side within reach of the starting point. A solid fence (`≤`, `≥`) includes the points on the line. A dashed one (`<`, `>`) leaves them out.
- **Overlaps.** A claim's size is the number of free points it covers. The smallest claim on a point gets it. If the smallest claims are equal and from different sides, the point stays free.
- **Score.** Your score is the value of the land you own.
- **Teams.** Teammates start near each other, share land, and never compete with each other. They see each other's claims once those are locked in. A team's score is all of its land.
- **Behind?** Anyone with at most half the leader's land gets 1 more reach next round.

**Awards:** Cartographer (most land value), Tightest Fence (most value won for its size), Boom Baron (most from booms), Tide Turner (most contested points won) and Frontier (biggest single expansion). With teams, there's a set for teams too.

## How the game grows: the ramp and spice

With **Start simple** on, round 1 has eight easy slopes and solid lines only. Round 2 adds dashed lines. Round 3 opens every slope with a rise and run up to 6.

**Spice** adds twists after that. The list of rounds in the setup shows exactly what each round will have.

| Spice  | What it adds                                                                                         | Rounds needed |
| ------ | ---------------------------------------------------------------------------------------------------- | ------------- |
| None   | Nothing                                                                                              | Any           |
| Mild   | Zones from halfway (never before round 3)                                                            | 3             |
| Hot    | Mild, plus zones that can be bands like `x − 3 ≤ y ≤ x + 3`, and wedges two rounds after zones start | 5             |
| Custom | Whichever you choose, starting when you choose                                                       | Any           |

- **Flood:** an inequality marks land nobody can claim this round. Flooded points don't add to a claim's size.
- **Boom:** every point won there is worth 2 more for good, up to 7.
- **Wedge:** a claim may use two fences, and covers only the points that satisfy both.

## Every option

| Option                      | Default           | What it does                                                                                              |
| --------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------- |
| Rounds                      | 8                 | 2 to 12                                                                                                   |
| Start simple                | On                | The ramp above. Off, everything but spice is open from round 1                                            |
| Spice                       | None              | See above                                                                                                 |
| Map                         | One for the class | Or boards of up to 8                                                                                      |
| Make teams of               | Don't             | Teams of about this many, with bots included. A number of teams chosen in the lobby is used instead       |
| Reach                       | 6                 | 3 to 8                                                                                                    |
| Map size                    | Standard          | Roomy adds land to suit the players, rounds and reach                                                     |
| Help those behind           | On                | The extra reach                                                                                           |
| Show where rivals can reach | On                | Faint hatching on free land, closer together where more rivals can reach                                  |
| Zones on students' maps     | Shaded            | Or only the inequality. The shading is then hidden on every screen while planning, and returns afterwards |
| Most time to plan           | 75 seconds        | 30 to 240                                                                                                 |
| Start each round by itself  | Off               | On, the look back lasts 20 seconds                                                                        |
| Practice with bots          | Off               | 1 to 12 bots: a mix, novice, average or sharp                                                             |

## Work on the code

The game is in `src/games/half-plane-land-grab/`. Everything is decided in whole numbers.

| File                                | What's in it                                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `rules.ts`, `state.ts`, `setup.ts`  | The phases, what players can do, and the starting map                                  |
| `map.ts`, `resolve.ts`, `zones.ts`  | Reach and regions, who gets which point, floods and booms                              |
| `schedule.ts`, `intros.ts`          | What each round allows, and the worked examples (checked by the same code as the game) |
| `views.ts`                          | Who may see what                                                                       |
| `show.ts`, `useShow.ts`, `atlas.ts` | The reveal's timing, its clock and sounds, and painting the map                        |
| `debrief.ts`                        | `analyzeRound`, the questions and the awards                                           |
| `bots.ts`, `sim.ts`                 | Bots, which get only a student's view, and the balance report                          |

Shared pieces other activities can use:

- `core/math/halfplane.ts`: exact tests, and inequalities as TeX, words and worked steps.
- `components/board/HalfPlaneLayer.tsx`: shades one inequality, or where several overlap. An inequality-shading or feasible-region activity can put it on a `Board`.
- `components/board/CameraBoard.tsx` and `Minimap.tsx`: a big board to drag, pinch and zoom.
- `core/math/placement.ts`: spreads starting places out evenly.

See every effect with `npm run dev` at `#/games/half-plane-land-grab/fx-lab`. It also shows the time each frame takes.

Check rules, leaks and balance with bots:

```bash
npm run sim -- half-plane-land-grab --players 30
```

Add `--rounds 6`, `--spice hot`, `--seed 7`, `--skill sharp` or `--games 40`.

### Left for later

For version 2, after students have played this one ([roadmap](../ROADMAP.md#games)). Each has one place to start:

- **Taking owned land:** `resolveRound` decides who gets a point, and today it only looks at free ones.
- **Income or harvests each round:** `award` in `rules.ts` is where scores change.
- **Walls and defenses:** a new kind of `ZoneEvent` that belongs to a group.
- **Fog of war:** `common` in `views.ts` is the only place the map is sent from.
- **Alliances:** land belongs to groups, so an alliance is a change of group.
