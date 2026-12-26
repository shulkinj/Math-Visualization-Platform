# Math Visualization Platform

Interactive, 3Blue1Brown-style math visualizations for the classroom. Each visualization is a swappable module, and you can share any of them with students as a link that works on locked-down school computers.

The full design is in **[SPEC.md](SPEC.md)**.

## Setup

Node is installed at `~/.local/node`. To make `node` and `npm` available in your terminal, add this line to `~/.zprofile`:

```bash
export PATH="$HOME/.local/node/bin:$PATH"
```

Then:

```bash
npm install
npm run dev        # http://localhost:5173
```

## Common tasks

| Command | What it does |
|---|---|
| `npm run dev` | Live-reloading dev server |
| `npm run build` | The site in `dist/`. Visualizations work from any web host, including GitHub Pages |
| `npm run deploy` | Publish everything, games included, to Cloudflare ([first-time setup](docs/MULTIPLAYER.md#put-it-online-with-cloudflare)) |
| `npm run relay:local` | Host games on your school network without the internet (run `npm run build` first) |
| `npm run sim -- slope-snipers --players 30` | Play a whole game with bots |
| `npm run export -- linear-transformation` | One self-contained `exports/linear-transformation.html` for Google Classroom, Drive or email. Works offline |
| `npm test` | Unit tests and folder boundaries |
| `npm run test:worker` | Relay and class server tests on the Cloudflare version, on your computer |
| `npm run test:e2e` | Tests in Google Chrome: guest links, games, sign-in and exports |
| `npm run class:dev` | [Class mode](docs/CLASS_MODE_SETUP.md) on this computer, with a pretend sign-in |
| `npm run deploy:staging` | Publish the private test site |
| `npm run practice:list` | Tell the server about a new [practice file](docs/PRACTICE.md) |
| `npm run lint` | Lint |

## Adding a visualization

1. Copy `src/visualizations/_template/` to `src/visualizations/my-new-thing/`.
2. In `meta.ts`, set `id: "my-new-thing"` (it must match the folder name) and fill in the title and topic.
3. In `index.tsx`, declare `params` and draw with Mafs components inside `<Stage><Scene2D>…</Scene2D></Stage>`.

It shows up in the gallery automatically. Every param gets a control and is saved in share links. That's all it needs for guests. If it has right and wrong answers, plan its [practice modes](docs/PRACTICE.md#adding-an-activity) too, so it can be assigned in class mode.

**Style helpers:** `C` and `ROLE` in `src/theme/colors.ts` (Manim palette: `ROLE.iHat` is green, `ROLE.jHat` is red), `<Tex>` for LaTeX, and `useTween` + `smooth` in `src/core/animation.ts` for Manim-style animation.

## Sharing with students

Open a visualization, set it up, and use **Share with students** in the side panel. You can:
- lock some or all controls,
- give students the options or keep them to yourself (new links leave them out, except where changing them is the activity),
- add a prompt shown above the visualization,
- require an unlock code. This is a classroom convenience, not real security.

Links open in student mode, with no login.

## Classroom games

Open `#/host` to run a live game: students join with a 4-letter code, with no accounts. There are three so far: **Slope Snipers** (lines), **[Fake Equivalents](docs/games/fake-equivalents.md)** (equivalent expressions) and **[Half-Plane Land Grab](docs/games/half-plane-land-grab.md)** (linear inequalities).

Games need a small server to connect everyone. Visualizations don't, and stay fully static.

- [Run, host and troubleshoot games, and add new ones](docs/MULTIPLAYER.md)
- [Game design rules](docs/GAME_DESIGN.md)
- [Privacy](docs/PRIVACY.md)

## Class mode (unfinished)

An optional sign-in for homework. It's off on the published site, and activities, share links and games never need it.

- **Teachers**, at `#/teach`: make a class, print sign-in cards, assign a [practice set](docs/PRACTICE.md) from any of five activities, see who has finished, and download a spreadsheet.
- **Students**, at `#/class`: sign in with the card, do the homework, and get extra practice. Every answer saves by itself, even after a lost connection.
- **Names** stay on the teacher's computer. Online, students are seat numbers.

Mastery tracking and collectibles come next. Use made-up students only for now.

- [Try it or set it up](docs/CLASS_MODE_SETUP.md)
- [The plan](docs/CLASSROOM_PLATFORM_PROMPT.md) and [decisions so far](docs/CLASS_MODE_DECISIONS.md)
- [Before any real student signs in](docs/CLASS_MODE_LAUNCH.md)
