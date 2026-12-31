# Math Visualization Platform

Interactive math for the classroom: activities to explore, practice that checks itself, and live games. It runs in a browser on locked-down school computers, and never needs an account.

**Live at [numinamath.org](https://numinamath.org).** Where it's going: **[the roadmap](docs/ROADMAP.md)**.

## What's here

| Part                                            | What it is                                                                                                                                                                                                                             | Status                                             |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **Learn** (`#/`)                                | 17 visual activities, from fractions to derivatives. Share any of them as a link, or as one file that works offline                                                                                                                    | Live                                               |
| **[Practice](docs/PRACTICE.md)** (`#/practice`) | Fresh problems with checked answers, for twelve activities so far. Anyone can do them, and a guest's work isn't sent or saved                                                                                                          | Live                                               |
| **[Play](docs/MULTIPLAYER.md)** (`#/play`)      | Slope Snipers, [Fake Equivalents](docs/games/fake-equivalents.md), [Half-Plane Land Grab](docs/games/half-plane-land-grab.md) and [Life Wars](docs/games/life-wars.md). Students join with a 4-letter code, or play alone against bots | Live                                               |
| **[Class mode](docs/CLASS_MODE_SETUP.md)**      | Optional sign-in for homework, saved results and spreadsheets. Names stay on the teacher's computer                                                                                                                                    | On a private test site, with made-up students only |

## Where it's going

1. **Signed in everywhere:** students see their homework, and teachers can assign, from any of the three sections.
2. **All of high school math:** every Michigan standard, starting with Algebra 1, then Geometry and Algebra 2.
3. **Mastery:** students see what they know and what to work on next. Teachers see who needs help.

Guest use stays free of logins, for good.

## Run it

You need [Node](https://nodejs.org). If your terminal can't find `npm` and Node is in `~/.local/node`, add this line to `~/.zshrc` and open a new window:

```bash
export PATH="$HOME/.local/node/bin:$PATH"
```

Then:

```bash
npm install
```

```bash
npm run dev
```

Open `http://localhost:5173`.

| Command                                      | What it does                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| `npm run build`                              | Make the site, in `dist/`                                                           |
| `npm run relay:local`                        | Host games from this computer. Build first                                          |
| `npm run class:dev`                          | Try [class mode](docs/CLASS_MODE_SETUP.md#try-it-on-your-computer) on this computer |
| `npm run export -- solving-equations`        | One activity as a single file, in `exports/`                                        |
| `npm run sim -- slope-snipers --players 30`  | Play a whole game with bots                                                         |
| `npm test` and `npm run lint`                | Quick checks                                                                        |
| `npm run test:e2e` and `npm run test:worker` | Slower checks, in Chrome and on the Cloudflare version                              |
| `npm run deploy`                             | Publish to numinamath.org                                                           |
| `npm run deploy:staging`                     | Publish to the private test site                                                    |

## Share with students

Open an activity, set it up, and choose **Share with students**. You can lock controls, hide the options, add a prompt, or ask for an unlock code. The code is a classroom convenience, not real security.

For a game, open **Play**, choose one, and pick **With your class**. Students type the code in the same place.

## Add to it

| To add          | Read                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------- |
| An activity     | [Adding an activity](docs/ADDING_ACTIVITIES.md)                                                   |
| A practice set  | [Practice sets](docs/PRACTICE.md#make-an-activity-assignable)                                     |
| A number puzzle | [Number puzzles](docs/PUZZLES.md)                                                                 |
| A game          | [Add a new game](docs/MULTIPLAYER.md#add-a-new-game), and the [design rules](docs/GAME_DESIGN.md) |

## All the docs

- **Plans:** [roadmap](docs/ROADMAP.md) · [class mode plan](docs/CLASSROOM_PLATFORM_PROMPT.md) · [decisions](docs/CLASS_MODE_DECISIONS.md) · [before real students sign in](docs/CLASS_MODE_LAUNCH.md)
- **How it works:** [code spec](SPEC.md) · [games](docs/MULTIPLAYER.md) · [class mode setup](docs/CLASS_MODE_SETUP.md)
- **Shared code:** [number lines](src/core/numberline/README.md) · [dot patterns](src/core/patterns/README.md) · [algebra tiles](src/core/tiles/README.md)
- **For families and IT:** [privacy](docs/PRIVACY.md)
