# Classroom games

- [Run a game](#run-a-game)
- [Slope Snipers: briefing and equations](#slope-snipers-briefing-and-equations)
- [Play against bots](#play-against-bots)
- [Planned: one page for each game](#planned-one-page-for-each-game)
- [Slope Snipers: the fleet rules](#slope-snipers-the-fleet-rules)
- [Fake Equivalents](games/fake-equivalents.md): rules, teacher guide, and writing prompts
- [Half-Plane Land Grab](games/half-plane-land-grab.md): rules, teacher guide, and every option
- [Put it online with Cloudflare](#put-it-online-with-cloudflare)
- [Play without the internet](#play-without-the-internet)
- [Students can't connect](#students-cant-connect)
- [Add a new game](#add-a-new-game)
- [How it works](#how-it-works)
- [Games to build next](ROADMAP.md#games)

## Run a game

1. Open `…/#/play`, choose **Host** on a game, set the options, and press **Open lobby**.
2. Students go to `…/#/play` and type the 4-letter code, or scan the QR code.
3. Press **Start**. A big class is split into boards of up to 6 (8 with the fleet rules).

While playing, keep the host tab showing: the game runs in it, and browsers slow down hidden tabs. If you refresh by accident, choose **Go back to it** within 10 minutes. Click a student's name to rename or remove them.

To play alone, see [Play against bots](#play-against-bots). To see both the teacher and student screens with no server, open `…/?transport=local#/host` and join from other tabs of the same browser.

## Play against bots

To play any game alone, open `#/host`, pick the game, turn on **Practice with bots**, and press **Play**. You play as a student in that same tab, with no code to join, and it doesn't need the game server. The game moves on by itself once you've made each move.

Students can play Slope Snipers alone too: under **On your own** on the Play page. There's no code, and nothing is sent anywhere, so it also works for practice at home. Students choose how many bots, how good they are, and which rules to use. There's no timer unless they add one.

| Level  | Classic                                           | Fleet                                                                              |
| ------ | ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Easy   | Any line that hits something                      | Mostly guesses, and sometimes repeats a line that worked                           |
| Medium | The line with the most points, usually            | Follows its own clues, shields itself sometimes, and forgets about half the storms |
| Hard   | The line that pays best against likely rival aims | Uses everyone's public lines, looks where they cross, and defends itself           |

Bots get the same view a student in their seat would, so they can't see hidden vaults or unrevealed lines. Refreshing the page ends a game against bots.

Fake Equivalents and Half-Plane Land Grab bring their own bots. In those, press **Next** to skip a wait.

## Planned: one page for each game

Decided 2026-12-28. Not built yet. Today a game can have two cards and two setup pages, and three of the four games hide playing alone behind a "Practice with bots" checkbox.

**The Play page** lists each game once, by subject. "With your class" and "On your own" go away. A card says "1 or more players · about 15 min" and has one button, **Play**.

**The game's page** is `#/game/:id`. It has the site's top bar, which setup pages lack today, and "← Play". From the top:

1. The title, one sentence about the game, and its moving picture.
2. **A large Multiplayer switch,** off to begin with. Off: "You against bots, on this screen." On: "Everyone joins from their own device with a code."
3. **Bots:** how many, and how good. Off needs enough to play against. On starts at 0, under the label "Add bots".
4. The two or three options that matter most, then **More options**, folded away. Teams, student names and anything only a teacher can use appear only with Multiplayer on.
5. One peach button that stays in view: **Play**, or **Open the room**.

Turning the switch keeps every other choice. The lobby shows the same options and the bots.

| Game | Alone today | Bots in a room today | Work |
|---|---|---|---|
| Slope Snipers | Yes, on a page of its own | No | The platform has to run bots in a room (below) |
| Fake Equivalents | Yes, behind the checkbox | Yes, behind the same checkbox | Rename the options |
| Half-Plane Land Grab | Yes, behind the checkbox | Yes, behind the same checkbox | Rename the options |
| Block Party (on its own branch) | Yes, behind the checkbox | Yes, behind the same checkbox | Rename the options |

- **One set of bot options for every game,** supplied by the platform: a number and easy, medium or hard. A game that brings its own bots maps these to its own skills, and its `practice` option goes away. A room saved with the old names still opens.
- **Platform bots in a room.** `HostSession` runs them the way `SoloGame` does, and the two should share that code. Bots count toward the fewest players, so two friends or one student can start any game. They even out small boards, are always named as bots ("Otter Bot"), give up their seat when a person needs it, and get only a player's view.
- **Playing with friends.** The device that opens the room shows the board and doesn't play, because that screen can show what players shouldn't see. The page says so. Letting that person play too is a later question.
- **Old links keep working.** `#/host/:id` opens the page with Multiplayer on, and `#/solo/:id` with it off. `#/host` alone still chooses the next game while a room is open, and otherwise leads to Play, as does `#/solo`. `#/play/:code` doesn't change.
- **With Multiplayer off, nothing is sent anywhere,** so it still works with no game server.

_Done when:_ every game has one card; each can be played alone, with others, and with others and bots; a test opens every old link; and the switch works by keyboard, on a phone, and at 1366 × 768 without scrolling to find the button.

## Slope Snipers: briefing and equations

These are in both sets of rules.

- **Captain's briefing.** The game opens with a short sea-battle tutorial, with a beam to practice aiming. Each student can skip it. The game starts when everyone is ready, after 4 minutes, or when you press **Skip the briefing for everyone** on the projector. You can page through it on the projector too. Students can reopen it any time with **How to play**. To leave it out, turn off **Start with the briefing**.
- **After locking in,** each student sees their own rise and run become a fraction, the fraction reduce, and the slope and y-intercept become the equation. They can jump ahead. Results wait until they've finished.
- **Equation bonus.** Before locking in, students may write the equation themselves for 1 extra coin (or point). Any correct form counts: `y = 3/2x + 10`, `y = 1.5x + 10`, `3x - 2y = -20`. A wrong or blank answer costs nothing. In fleet, it pays once for each line a student fires, not for scans, because everyone can see coins and that would give the scan away. To leave it out, turn off **Bonus for writing the equation**.

- **The battle.** The board is a sea chart with peg holes, and each base is a warship whose guns turn with the aim. Fired lines get crosshairs and scans send out sonar rings. While students wait, a radar shows who has locked in. At the reveal, ships fire one after another, then the lists and scores appear. **Watch the battle again** replays it on that screen only. In fleet, each line ends in a peg: red with the number of hits, or white with 0 for a miss.

A hit's peg sits at the end of the line, never on the vault, so the animation gives no hiding places away. Only a vault's owner sees the burst on it. Students whose device asks for reduced motion get the finished picture right away.

What students type stays in their own browser. Only the numbers of the equation are sent.

## Slope Snipers: the fleet rules

Under the game's options, set **Rules** to **Fleet**. It's battleship with lines, for up to 8 on a board.

1. **Hide.** Everyone has a public base and 10 coins, and taps two grid points to hide two vaults. Anything not hidden when time runs out, or when you press **Next step**, is hidden for them.
2. **Plan.** Each volley, spend up to 3 energy. **Fire** a line through your base to steal 2 coins from every vault on it, or **scan** a line to count, in secret, the rival vaults above, on and below it. If you turn off **Scans count both sides**, a scan only says whether any vault is on the line.
3. **Results.** All lines land at once. If one player hits a vault, they get the coins. If two or more do, the owner still loses them but nobody gets them.
4. At 0 coins you're back next volley with 4 coins and two new hiding places.

| Who                           | Learns                                                                                                                                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shooter                       | Whose vaults each line hit, the coins, and whether a shield absorbed or reflected it. For a scan, the vaults above, on and below the line                                                                         |
| Owner of a vault that was hit | Who fired, the exact equation, and the coins lost                                                                                                                                                                 |
| Everyone, and the projector   | Every fired line, its equation, and how many vaults it hit. Never whose or where, and never that someone scanned. Storms, who took or sank each treasure chest, and totals of moves, absorbed and reflected shots |

### Floating treasure

Each volley, wooden chests float where everyone can see them: by default one worth 3 coins and one worth 1. Fire through a chest to take it. If two rivals hit the same one, it sinks and nobody gets it. Teammates share. A chest stays until someone hits it, and a new one appears the next volley. At least two players can hit the 3-coin chest when it appears, unless there's a storm. Shields, scans and drifts don't affect chests, but a mirror or swap storm bends the lines that hit them. **Floating treasure** sets how many there are, from 0 to 3.

### Moving, shields and storms

Energy also buys these, from the same 3 per volley:

- **Move a vault (2 energy).** Slide one vault by up to 4 squares each way. It has to land on a point a rival could hit, like when hiding. The board only says how many vaults moved, and you can turn that off.
- **Shield (1 energy, one per volley).** Give your shield a slope. A shot parallel to it is absorbed. A shot perpendicular to it is reflected, and the shooter pays up to 2 coins. Anything else gets through, and scans ignore shields. A shot a shield stopped doesn't burn anyone else's hit.

Set **Storms** to announce an event before students plan: every few volleys, or when you pick one on the projector.

| Storm  | What it does                                                         | The algebra                 |
| ------ | -------------------------------------------------------------------- | --------------------------- |
| Mirror | Reflects every line, base and all, across the y-axis                 | Slope m becomes −m          |
| Swap   | Reflects every line across y = x                                     | Slope m becomes 1/m         |
| Drift  | Shifts every vault by the same vector, 1 to 3 squares each direction | Same slope, new y-intercept |

In a drift, a vault that would leave the board or land on a base stays put. The replay always shows the line each student chose and the one that really landed. **Show where a storm bends lines** also shows it while they plan; it's off so that students work it out.

A volley always plays out in this order, which students can read under **What happens after we lock in?** and in **How to play**: vaults move, a drift happens, shields go up, storms bend lines, shots and scans land, coins change hands, and anyone at 0 gets a fresh start.

If you start a storm yourself, it begins at once when nobody has locked in, and otherwise waits for the next volley.

### Tools that build toward systems of equations

Students have these in the side panel, for free and in private:

- **Where do two clues cross?** They pick two lines that each hit a vault. The game writes them as a system, and the student enters the point that solves it. The game checks the point in both equations and never gives the answer. They can also say the lines don't cross at a grid point, and learn whether that's because they're parallel.
- **What if?** They stand at a rival's base, try a slope on their own vault, and see whether it would hit and whether their shield would stop it.
- **Slopes that threaten my vaults** lists those slopes for them. It's off by default, because working them out is good practice.

All the vaults are shown at the end. Two students can share a laptop with a name like "Ava & Ben" (16 characters at most) if you set **Student names** to **Type their own**.

Vaults can only go where at least one rival's line could hit them. Rise and run only go up to 6, so with two players more than half the grid is out of bounds; on a full board it's about 1 point in 50. The game says why when it refuses a spot. Fleet is best with five or more on a board.

## Put it online with Cloudflare

This puts the whole site (visualizations and games) on one address. You do this once; updates are a single command.

1. Make a free account at [cloudflare.com](https://www.cloudflare.com). Check their current free limits against how much you'll play.
2. In a terminal, go to this project's folder and install everything:

   ```bash
   npm install
   ```

3. Connect your account. A browser window opens; press **Allow**.

   ```bash
   npx wrangler login
   ```

4. Publish. The first time, it may ask you to choose a `workers.dev` name.

   ```bash
   npm run deploy
   ```

5. It prints your address, like `https://math-visualizations.your-name.workers.dev`. Open it with `/#/host` on the end and play a round with your phone.
6. **Recommended:** use your own domain, because some schools block all of `workers.dev`. This site uses `numinamath.org`, set under `routes` in `wrangler.jsonc`. To use another domain, add it to your Cloudflare account, change it there, and publish again. If you have no domain, delete the `routes` line.
7. Ask school IT to allow that one domain, over HTTPS (port 443), **including WebSockets**.

To publish changes later, run `npm run deploy` again. Do it outside class: it briefly disconnects open rooms.

## Play without the internet

Your computer can be the server for everyone on the same network:

```bash
npm run build
```

```bash
npm run relay:local
```

It prints the address for you (`http://localhost:8787/#/host`) and the one for students. Always open the `localhost` one yourself. The lobby checks every few seconds and shows only an address that works on your current network. If there isn't one, it says what to fix. macOS or Windows may ask whether to allow incoming connections; allow them.

## Students can't connect

| What you see                                                   | Likely cause                                                                                       | What to do                                                                                                |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| The page itself doesn't open                                   | The domain is blocked                                                                              | Ask IT to allow it. If it's a `workers.dev` address, set up your own domain (step 6 above)                |
| The page opens, but joining says "Can't reach the game server" | WebSockets are blocked, or the site is on a host with no relay, such as GitHub Pages               | Ask IT to allow WebSockets (`wss://`) for the domain. Host games on Cloudflare or your own computer       |
| School-network server: students' pages never load              | Wi-Fi "client isolation" stops computers from reaching each other, or your firewall is blocking it | Check the firewall first. Isolation is common on guest Wi-Fi: use another network, or the Cloudflare site |
| The browser searches the web, or says the page isn't secure    | `http://` was left off                                                                             | Type the whole address, starting with `http://`, or scan the QR code                                      |
| School-network server: still nothing                           | You have several network addresses (VPN, cable and Wi-Fi)                                          | In the lobby, choose another address under "Students can't open it?" Turn off a VPN                       |
| "There's no game with that code"                               | A typo, or the room closed                                                                         | Codes never contain A, E, I, L, O, U or Y                                                                 |
| "Waiting for your teacher…"                                    | The host tab was closed, asleep or offline                                                         | Reopen `#/host` and choose **Go back to it**                                                              |
| "This page is out of date"                                     | The site was updated since the page loaded                                                         | Reload                                                                                                    |

## Add a new game

1. Copy `src/games/_template/` to `src/games/<your-id>/`, and set `id` in `meta.ts` to the folder's name. Choose its `subject`, the same ones activities have. The Play page finds it by itself.
   Draw its moving picture in `thumbnail.tsx` ([how](ADDING_ACTIVITIES.md#thumbnails)); `npm test` fails without one.
2. Write the rules in `index.ts` as pure functions: `init`, `reduce`, `viewForPlayer`, `viewForHost`, `phase`, `isFinished`, `scores`. If pods should be a different size with some options, add `podSize`; to hide options that don't apply, add `hidesOption`. To tell the teacher something in the lobby, such as a problem with what they typed, add `setupNotes`. To gray out a choice and say why, add `problemWith`; to show what each round will have, add `timeline`. If views are big and change little, set `sendsChanges: true` and each student is sent only the parts that changed, with the whole view again after a refresh. With `supportsTeams` in `meta.ts`, the lobby offers teams, and each player arrives with a `teamId`. Use `ctx.now` for time and `ctx.rng` for chance, never `Date.now()` or `Math.random()`.
3. `reduce(state, event, ctx)` gets every event: `action`, `host` (pause, resume, skip, end), `join`, `leave`, `tick`. Return the same `state` object when nothing changed.
4. Check everything from students in `parseAction`. Return null for anything odd.
5. Say what is hidden in `secretOf` (an array if there are several secrets; `sharesSecrets` for teammates), and give bots a random legal move in `botAction`. To let people play it alone, set `solo` in `meta.ts` and write a `soloAction` that plays sensibly at each level.
6. Draw `HostScreen.tsx` (`view`, and `choose` if the teacher can make a choice there: it reaches every board as a `choose` host command) and `PlayerScreen.tsx` (`view`, `me`, `act`, `paused`). Use `components/board` for a coordinate grid (`CameraBoard` and `Minimap` for one too big to show at once, `HalfPlaneLayer` to shade inequalities), `core/math` for exact fractions and lines, `core/math/expr` and `components/ExpressionInput` for typed algebra, and `components/fx` for avatars, sparks, sound and motion. A `FxLab.tsx` in the game's folder opens at `#/games/<your-id>/fx-lab` under `npm run dev`, and is left out of the published site.
7. Test it: `playThrough` (see the template's test) checks that state survives JSON, views are small, nothing leaks, and the game ends. Then play the real thing with bots:

   ```bash
   npm run sim -- your-id --players 30 --rounds 8
   ```

   Any of the game's options can be set this way. A game with a `ruleset` option plays each one in turn unless you add, say, `--ruleset fleet`. Add `--teams 4` to play in teams.

   To check balance too, give the game a `sim.ts` (see Fake Equivalents). The simulator then also plays `--games 20` quick games with no network and prints the report, and `--skill` sets how good the bots are.

Follow [GAME_DESIGN.md](GAME_DESIGN.md). The full contract, with comments, is `src/multiplayer/game.ts`.

## How it works

```
student ──move──▶ relay ──▶ teacher's browser (HostSession runs the game)
student ◀─own view─ relay ◀──┘
```

| File                                                                           | Job                                                                              |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `src/multiplayer/protocol.ts`                                                  | Message format, limits, room codes                                               |
| `src/multiplayer/relayRoom.ts`                                                 | The whole relay, with no I/O. All three relays below are thin shells around it   |
| `relay/worker.ts`, `relay/node.ts`, `src/multiplayer/transport/sameBrowser.ts` | Cloudflare, school network, and tabs of one browser                              |
| `src/multiplayer/transport/`                                                   | `connect`, `send`, `onMessage`, `onPresence`, `close`. Also reconnects by itself |
| `src/multiplayer/hostSession.ts`, `playerSession.ts`                           | Lobby, pods, views, saving. No React                                             |
| `src/app/host/`, `src/app/play/`                                               | The screens                                                                      |

- **Pause** stops the game clock, so games don't need to handle it.
- **Late joiners** go to the smallest board with space. If every board is full they wait until a seat opens or there are enough of them for a new board.
- **Limits:** 8 KB a message, 40 students a room. Students may send about 20 messages a second. The host may send 200, because it sends every student their own view.
- `npm run test:worker` (after `npm run build`) runs the relay and class server tests against the Cloudflare version on your computer.
- For `npm run dev`, also run `npm run relay:local`; the dev server passes game traffic to it.
