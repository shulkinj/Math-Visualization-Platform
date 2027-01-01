# Math Visualization Platform — Code Spec

_How the code is built, and the rules it keeps. What's next is in the [roadmap](docs/ROADMAP.md)._

## 1. Goals

1. **Build custom interactive math visualizations** quickly, for a teacher and their students.
2. **Modular:** each visualization is a self-contained module you can add, remove or swap without touching the rest of the app.
3. **Shareable by link** that opens on locked-down school computers (Chromebooks, managed Windows/Mac). That means no installs, no plugins, no student accounts and no third-party CDNs. Signing in is only ever an optional extra (section 12).
4. **A look of its own:** a night sky of cut paper where the math is what shines, with LaTeX type for math and smooth eased animations (section 7).

### Non-goals for guest use
Guest use means everything except class mode (section 12), and it is permanent.
- Accounts, a gradebook or LMS integration.
- A server or database for visualizations. They are a fully static site. Classroom games (section 11) use a small message relay, and class mode (section 12) has a server of its own.
- Video rendering. Use Manim for that; this project is for live, interactive work.

## 2. Constraints from school networks

| Constraint | Design response |
|---|---|
| Web filters block unknown domains or CDNs | Everything is bundled and self-hosted, fonts included (KaTeX ships Computer Modern). No Google Fonts, analytics or external scripts. |
| No installs, no extensions | Plain static HTML/JS that runs in Chrome, Edge, Safari or Firefox. |
| Guests never log in | Links carry everything they need. No cookies, no tracking, which also keeps the site FERPA/COPPA-friendly. |
| Some machines have weak GPUs or WebGL disabled | 2D visualizations render as SVG, with no WebGL needed. 3D modules check for WebGL and show a fallback message. |
| Whole site might be blocked | **Standalone export:** any visualization builds to one self-contained `.html` file that can be posted to Google Classroom/Drive, Canvas or email and opened offline (works over `file://`). |

**Hosting recommendation:** Cloudflare Workers with static assets on a custom domain, which serves visualizations and games from one address. GitHub Pages also works, for visualizations only. Ask school IT to allowlist that one domain once. Hash-based routing (`/#/v/...`) means no server rewrite rules are needed and the same build works from `file://`.

## 3. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Build | **Vite** + **TypeScript** | Fast dev server, static output, easy single-file export |
| UI | **React 19** | Component model fits "visualization = module" |
| 2D math rendering | **Mafs** | Interactive SVG plotting (draggable points, plots, transforms), themeable with CSS variables |
| 3D rendering | **three**, through the project's own engine ([docs/ENGINE3D.md](docs/ENGINE3D.md)) | Up to four live scenes on one canvas, with a 2D fallback. Loaded only when a 3D scene appears |
| Math typesetting | **KaTeX** | Fast LaTeX with bundled Computer Modern fonts |
| Animation | **motion** (`animate`, springs, easings) | 3b1b-style eased transitions (`smooth` ≈ Manim's `rate_functions.smooth`) |
| Expression parsing | **mathjs** | Lets teachers type `f(x) = sin(x)/x` as a parameter. Lazy-loaded |
| Share-state encoding | **lz-string** | Compact, URL-safe compressed state |
| Routing | **react-router** (HashRouter) | Works on static hosts and `file://` |
| App state | **zustand** | Small store for viewer/editor state |
| Standalone export | **vite-plugin-singlefile** | Inlines JS/CSS/fonts into one HTML |
| Tests / lint | **Vitest**, **oxlint**, Prettier | |

## 4. Repository layout

```
.
├── SPEC.md
├── index.html                    # app entry
├── vite.config.ts                # main site build
├── vite.standalone.config.ts     # single-file export build
├── scripts/
│   └── export-standalone.mjs     # `npm run export -- <viz-id>`
├── public/
└── src/
    ├── main.tsx                  # bootstraps router
    ├── app/                      # pages
    │   ├── App.tsx               # routes
    │   ├── site/                 # the bar and the layout that Learn, Practice and Play share
    │   ├── Gallery.tsx           # Learn and Practice: subjects, then units that fold (site/MathPage.tsx)
    │   ├── practice/             # one practice set, for guests
    │   ├── PrivacyPage.tsx       # docs/PRIVACY.md in short
    │   ├── report/               # the page for reporting a bug
    │   └── Viewer.tsx            # renders one viz + controls + share
    ├── core/                     # framework code; visualizations depend on this, never the reverse
    │   ├── types.ts              # VisualizationModule, param schema types
    │   ├── defineVisualization.ts
    │   ├── registry.ts           # auto-discovers src/visualizations/*/{meta.ts,index.tsx,thumbnail.tsx}
    │   ├── topics.ts             # topics, subtopics and activities in teaching order, and opening questions
    │   ├── params.ts             # defaults, validation, coercion
    │   ├── share.ts              # encode/decode share links (+ unlock code)
    │   ├── expression.ts         # mathjs wrapper for teacher-typed functions
    │   ├── animation.ts          # Manim easing curves, useTween hook
    │   └── share.test.ts
    ├── components/               # shared UI
    │   ├── Controls.tsx          # auto-generated from a param schema
    │   ├── SharePanel.tsx
    │   ├── Tex.tsx               # KaTeX wrapper
    │   ├── why/                  # WhyButton and useWhy: say why something can't be done, so nothing is met with silence
    │   └── Stage.tsx             # letterboxed 16:9 frame + Scene2D (Mafs with our defaults)
    ├── theme/
    │   ├── colors.ts             # the palette as TS constants
    │   ├── theme.css             # CSS variables, Mafs overrides, fonts
    │   └── moonrise.css          # the look itself: home page, cards, right and wrong answers
    └── visualizations/           # ONE FOLDER PER VISUALIZATION
        ├── _template/            # copy this to start a new one (ignored by registry)
        │   ├── meta.ts           # title, topic, subtopic, tags (loaded eagerly for the gallery)
        │   ├── thumbnail.tsx     # small moving picture for the gallery (loaded eagerly)
        │   └── index.tsx         # params + component (lazy-loaded when opened)
        └── <id>/                 # 11 so far
```

Also in `src/`: `games/` and `multiplayer/` (section 11), and `classroom/` (section 12). Beside it: `relay/` for games, `server/` for class mode, `e2e/` for browser tests, and `docs/`.

## 5. The visualization module contract

Every folder in `src/visualizations/<id>/` has three files. `meta.ts` is small and loaded eagerly so the gallery can list everything without downloading every module:

```ts
// meta.ts
export default defineMeta({
  id: "linear-transformation",       // must equal folder name; used in URLs
  title: "Linear Transformations",
  description: "See a 2×2 matrix as a transformation of the plane.",
  topic: "Linear Algebra",           // topic and subtopic come from core/topics.ts
  subtopic: "Matrices & transformations",
  tags: ["matrix", "vectors"],
  renderer: "2d",                     // "2d" | "3d"
});
```

`index.tsx` holds the params and component, and is lazy-loaded when the visualization is opened:

```ts
// index.tsx
export default defineVisualization({
  meta,                                // imported from ./meta
  params: {
    a: { type: "number", label: "a", default: 1, min: -3, max: 3, step: 0.1 },
    showGrid: { type: "boolean", label: "Show grid", default: true },
    f: { type: "expression", label: "f(x)", default: "sin(x)" },
    mode: { type: "select", label: "Mode", default: "basis", options: ["basis", "vector"] },
    p: { type: "point", label: "Point", default: [1, 2] },
  },
  Component: ({ params, setParam, mode }) => { /* render */ },
});
```

`thumbnail.tsx` draws the activity's picture for its card, as a function of time:

```tsx
// thumbnail.tsx
export default defineThumbnail({
  seconds: 4,                          // 5 at most
  draw: (t) => <circle cx={20 + 120 * t} cy={45} r={4} />,  // t from 0 to 1, in a 160 × 90 SVG
});
```

It is **required**, and `src/app/gallery.test.tsx` checks every one. What makes a good one: [Adding an activity](docs/ADDING_ACTIVITIES.md#thumbnails).

Rules:
- **Params are the only state that is shared.** Whatever is in `params` gets serialized into the share link, and nothing else does. Transient state such as animation progress stays inside the component.
- The **Controls panel is generated** from the schema, so modules don't build their own sliders unless they want to. `point` params are meant to be dragged on the canvas, through `setParam`.
- Modules import only from `core/`, `components/`, `theme/` and npm packages, **never from other visualizations**. This keeps them swappable.
- Modules are **lazy-loaded**, so a heavy 3D module doesn't slow down a 2D one.
- `id` is a stable URL contract. Don't rename a module after sharing it.
- **Practice is optional.** A module may add `practice.ts` and accept a `practice` prop, so it can be given as a checked set (section 12). Without that prop it must behave exactly as it does for guests.

### Param types (v1)
`number` (slider) · `boolean` (toggle) · `select` · `color` (limited to the theme palette) · `point` ([x, y], draggable) · `expression` (mathjs string, validated, with a fallback on parse error) · `text`.

## 6. Routing and sharing

| Route | Purpose |
|---|---|
| `#/` | Learn: a card for each subject (topic), with a button for each of its units (subtopics), and search |
| `#/?subject=algebra&unit=inequalities` | Inside a subject, with that unit open. `unit` can be left out. The same works on `#/practice` |
| `#/practice` | Practice: the same pages, only of activities with a `practice.ts` |
| `#/practice/:id` | One activity's practice sets. `?mode=…&level=…` starts from those choices. A signed-in student's are saved, and `&start=1` opens the set at once at the problem they reached. A guest gets the page for choosing |
| `#/play` | Play: the code box, then every game, with kinds of games for filters. [More below](#11-multiplayer-games) |
| `#/privacy` | What is and isn't kept, for families |
| `#/report` | Report a bug: where it is, and a comment. Only where there's a database: `docs/BUG_REPORTS.md` |
| `#/v/:id` | Viewer with default params, in teacher mode (all controls visible) |
| `#/v/:id?s=<state>` | Viewer with shared params |

**The bar** (site name, Learn, Practice, Play, then My work or My classes for someone signed in, and signing in or out where class mode is on) is in the same place on every section, activity and practice set. On a phone the sections move to the bottom, and activities leave the bar out for room: "← Learn" leads back, and sign-in is under Options. Pages opened from a share link have no bar.

**Learn and Practice share which units are open**, kept while the page is open. Each section opens on its first page, with an empty search. "← Learn", "← Practice" and the Back button return to the same place, with the same search. What a student opens or searches for is never put in the address, saved or sent. How these pages work: `docs/SUBJECT_PAGES.md`.

**Share state** `s` = `lz-string.compressToEncodedURIComponent(JSON.stringify(payload))`, where:

```ts
type SharePayload = {
  v: 1;                        // payload version
  p: Record<string, unknown>;  // param values (only those that differ from defaults)
  lock?: string[];             // param keys students cannot change ("*" = all)
  hide?: boolean;              // students get no Options button
  code?: string;               // salted SHA-256 hash of an unlock code (optional)
  t?: string;                  // custom title / prompt shown to students
};
```

**Student mode** is any link that contains `s`. Locked params render read-only or hidden.

**Unlock code (optional):** the teacher sets a short class code in the Share panel. The link stores only its hash, and students type the code to open the visualization. **This is a classroom convenience, not security.** The content is a static site, and anyone who has the link and reads the source can bypass it. Never put sensitive data in a visualization.

**Standalone export:** `npm run export -- <id>` writes `exports/<id>.html`, one file (about 2–3 MB, mostly inlined fonts) that opens to that visualization. The build narrows the registry glob to that one id, so other modules aren't bundled. To open a shared state, append `#/v/<id>?s=...`.

## 7. Visual style

The design is called Moonrise. It should make students feel smart and welcome: playful, but never childish, and never like a tech company's website.

- **Background:** night purple, `#12101E`. Stage is 16:9 and letterboxed.
- **Palette** (`theme/colors.ts` and `theme/theme.css`): cyan `#7BDFF2`, peach `#FFAE96`, green `#86DF9C`, lilac `#C8A2F8`, buttercream `#FCE38A`, red `#FF6480`, text `#EAE6F5`. The constants keep Manim's names (`BLUE_C`, `GOLD_D`), with _A–E_ shades of each.
- **Every color has one job:** peach is what to press next, cyan is the math and what's chosen, green is right (always with a tick or a word), red is not yet, buttercream is a hint or something worth noticing. Green and red are only for the student's answer: in Spot the mistake, the bad step is flagged in buttercream, never green.
- **Conventions:** î = cyan, ĵ = peach, generic vectors buttercream, tangents peach, grid lines faint, axes in the text color. Use `ROLE`, not a color by name.
- **Type:** KaTeX for all math, Young Serif for titles, Figtree for everything else.
- **Glow:** only on what's under the mouse or reached with the keyboard. Moments in a game are the exception.
- **Home page:** arched cards on layers of paper, with one slow math animation behind the title (`app/sky/`). It pauses, and stays still with reduced motion. The cat links to the animation's Wikipedia page.
- **Symbol:** Hippocrates' moon, whose crescent has exactly the area of its triangle. In color, in the top left corner, it is the way home (`components/HomeLink.tsx`), and it is the tab's icon. The files are in `docs/brand/`: `mark.svg` for a dark background, `mark-night.svg` for white.
- **Strokes:** about 4px for primary objects and 1–2px for grids, with round caps. Arrow tips are filled triangles.
- **Motion:** default easing `smooth` (Manim's smoothstep-like curve), with ~1s transitions. Animate between states instead of jumping when params change in "play" mode.
- **Chrome:** minimal. Controls sit in a collapsible dark side panel so the canvas dominates the screen, which suits projectors.

## 8. Build and scripts

| Script | Does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and build the static site into `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm run export -- <id>` | Single-file HTML for one visualization, written to `exports/` |
| `npm test` | Folder boundaries and Vitest |
| `npm run lint` | oxlint |
| `npm run format` | Prettier |

The rest are in the [README](README.md#run-it).

## 9. Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md).

## 10. What must always hold
- `npm run build` succeeds with no type errors.
- Adding a folder in `src/visualizations/` makes it appear in the Gallery without editing any other file but `core/topics.ts`, which gives its place in the teaching order.
- A share link reproduces the exact params, and locked params can't be changed in student mode.
- An exported `.html` opens from the desktop with no network connection.
- No network requests to any origin other than the site's own.

## 11. Multiplayer games

A teacher hosts a game from their browser and students join with a room code. Guide: `docs/MULTIPLAYER.md`. Design rules: `docs/GAME_DESIGN.md`. For families and IT: `docs/PRIVACY.md`.

**The constraints above still hold for visualizations:** static, no server, exportable to one file. Games need the relay, so they are not part of `npm run export`, and a test checks that an export contains no multiplayer code.

### Decisions
- **The game runs in the teacher's browser.** Students send intents; the host checks them, advances the state and sends each student only their own view.
- **The relay is dumb.** It forwards messages by room code over WebSocket (wss, port 443), stamps each with the sender's id, and tracks who is connected. One implementation (`src/multiplayer/relayRoom.ts`) runs in three shells: a Cloudflare Worker with one Durable Object per room, a Node server for the school network, and a hub in the host's tab for `?transport=local`.
- **One address.** The Worker and the Node server both serve the built site too, so IT allows a single domain.
- **Transport is an interface**, so games and screens never know which is in use.
- **Games are pure and deterministic**: seeded random numbers, injected time, state that survives JSON.
- **Pods:** a class is split into boards of up to `maxPlayersPerPod`, each its own copy of the game.

### Privacy model
- Nicknames only, made-up by default, or one a teacher approved in class mode. No accounts, analytics, chat or third-party requests.
- The relay stores hashes of the host key and seat tokens, seat ids and connection times. It never stores or logs names or messages. Rooms are deleted when closed, 10 minutes after the host leaves, or after 4 hours.
- Hidden information is never sent to the wrong player, and the host never sends its full state through the relay.
- Text written by students is filtered, then held until the teacher approves it.

### Routes
| Route | Purpose |
|---|---|
| `#/game/:gameId` | A game's one page, with a switch for On your own or With your class. Then its room: lobby, projector |
| `#/play` | The Play page: join with a code, or choose a game |
| `#/play/:code` | Student |
| `#/host/:gameId`, `#/solo/:gameId` | Older links. The same page, with the switch set |
| `#/host` | Choose the next game while a room is open |

### Folder boundaries (checked by `npm test`)
| Folder | May import |
|---|---|
| `core/`, `components/`, `theme/` | each other |
| `classroom/` | `core/`, `components/`, `theme/` |
| `server/` | `core/`, and `practice.ts` in a visualization. Nothing that runs only on Cloudflare or only on Node |
| `visualizations/<id>/` | `core/`, `components/`, `theme/` |
| `games/<id>/` | `core/`, `components/`, `theme/`, `multiplayer/` |
| `multiplayer/`, `relay/` | anything except `visualizations/`, `games/`, `classroom/` and `server/`. Only `relay/worker.ts` may import `server/index.ts` |

If a game needs something inside a visualization, move it to `core/` or `components/` and have both use it. Exact fractions, polynomials, lines and seeded random numbers live in `core/math/`; the coordinate board is `components/board/`.

## 12. Class mode

Optional sign-in for assignments, saved results and mastery. The plan and its phases: `docs/CLASSROOM_PLATFORM_PROMPT.md`. Choices made: `docs/CLASS_MODE_DECISIONS.md`. **Built so far:** Phases 0 to 2.1: sign-in for teachers and students, homework, automatic saving, spreadsheets, and the same site for everyone, signed in or not. It's off on the live site.

### Guest use is protected
Tests check that:
- links made on 2026-12-25 open with the same settings (`src/core/frozenLinks.test.ts`);
- with nobody signed in, no page calls `/api` or `/auth`, loads class mode's code, sets a cookie or contacts another site. Activities, shared links and games don't when someone is, either (`e2e/guest.spec.ts`, `e2e/signedIn.spec.ts`);
- a guest's practice set sends and stores nothing, and says so from start to finish (`e2e/sections.spec.ts`);
- standalone files contain none of it, and open offline;
- activities added later open for guests too: the tests find them by themselves.

**When a student is signed in,** Learn and Practice ask one question, `GET /api/class/home`, once and again after work is saved. It never names the page, and a test checks that. `core/signedIn.ts` reads who is signed in from a cookie, `classroom/student/mine.ts` keeps the answer for every page, and `core/nextSteps.ts` works out the next step and the marks in the browser.

### Parts
| Part | Role |
|---|---|
| `src/classroom/` | The pages, loaded only at `#/teach` and `#/class` |
| `src/core/classApi.ts` | The types both sides share |
| `server/` | Answers `/api/*` and `/auth/*` with standard `Request` and `Response` |
| `server/routes.ts` | Every route, each saying who may use it. Anything else is refused |
| `server/db/` | The only SQL. Class data needs a signed-in user and is limited to their tenant |
| `server/migrations/` | The tables. Never edit one that has been used; add another |
| `relay/worker.ts` | Runs it on Cloudflare, with a D1 database |
| `scripts/pretend-access.mjs` | Stands in for Cloudflare's sign-in on this computer |
| `src/core/homework.ts` | What work comes to: done, late, points, extra credit. The server, the table and the spreadsheet all use it |
| `server/work.ts` | Makes sets, and checks and saves answers |
| `src/classroom/student/outbox.ts` | Keeps each answer in the browser until the server has it |
| `src/classroom/roster/` | Students' names. Nothing in it may send anything |
| `src/classroom/sheets/` | Spreadsheets, made in the teacher's browser |
| `scripts/class-restore.mjs` | Restores the database without bringing deleted students back |

### Homework
- **The browser checks an answer at once, so students can work offline. The server checks it again, and its verdict is kept.** If they differ, the page loads the set again.
- Each answer has a random key, and each set a version that every save must match. A resend or a second device can't count twice.
- A set's problems are stored when it's made, so old work can be read after an activity changes. Totals are stored too, so the results table doesn't read every answer.
- The browser says how long ago an answer was given, so work done offline isn't late. A student could lie about this, so the teacher sees "sent later" when an answer arrived over 10 minutes after.
- `src/core/practice/pace.ts` counts surprisingly fast first answers, and `paceFlag` turns that into a flag only the teacher gets.
- Mode, level and number of problems can't change for students who have started.
- A request with any field the server doesn't expect is refused. No field is for a name. The one thing a student may make up is a nickname, which is checked for length, characters and rude words, and which nobody else sees until the teacher approves it.
- **An approved nickname reaches a game without the sign-in.** Each has a random pass (`core/nicknamePass.ts`). The class pages leave the student's own in the student's browser and all of a teacher's in the teacher's, and the host compares them. Games still never contact the class server.
- `scripts/trial.test.ts` has 30 made-up students work over a bad connection, then compares the spreadsheet with what they did.

### Practice sets
Guide: `docs/PRACTICE.md`.
- An activity's `practice.ts` makes problems from a seed and checks answers. It is plain code, so the browser and the server run the same file.
- **The checker decides correctness, from the student's response.** The page never sends a score. `SetPlayer` is given the checker, and the server checks homework again.
- `src/core/practice/` holds the types, the skill catalogue and a set's progress. `src/components/practice/` holds the player, which homework and guests share.
- `server/practiceList.ts` is written by `npm run practice:list`, because the Worker's bundle can't find files by itself.
- An activity can offer **modes**: different ways to work on the same levels, given separately. Solving Equations and Solving Inequalities have four: Explore, Spot the mistake, Avoid the mistake, Shortest path.
- Both share `core/solving/` and `components/solving/`. The wrong steps live in `core/solving/slips.ts`, apart from `core/algebra`, which only ever makes correct moves. Every wrong step is checked to change the answer, so none is accidentally right.
- `skills.ts` links each skill to Michigan standards (`standardsFor`), or says why it has none (`noStandard`). The teacher confirms every code.
- Number puzzles share `core/puzzles/` and `components/puzzles/`. Their rules: `docs/PUZZLES.md`.

### Security
- Teachers sign in through Cloudflare Access. The server checks its signed token and its own list of teachers.
- Sessions are random 256-bit tokens in a `__Host-` cookie, stored hashed. Teachers' end after 30 minutes idle, students' after 60, and both after 8 hours.
- A card's code has 12 characters (59 bits), stored only as a hash made with the secret `CARD_KEY`. Replacing a card ends its sessions.
- Sign-in and saving are limited per minute, by address and by seat. Addresses aren't kept.
- Requests that change something need this site's `Origin` and a custom header.
- `server/headers.ts` holds the security headers for the whole site. The build copies them to `dist/_headers`. A 3D module that loads workers or textures may need the policy widened.

### Routes
| Route | Purpose |
|---|---|
| `#/teach`, `#/teach/class/:id`, `#/teach/assign` | Teacher |
| `#/class`, `#/class/a/:assignment` | Student. A card's QR code opens `#/class?card=…`, and the code is removed from the address at once |
| `#/dev/practice` | Trying practice sets. Development only |
| `/auth/teacher` | Where Cloudflare Access hands over to us |
| `/api/health`, `/api/session`, `/api/sign-out`, `/api/teach/*`, `/api/class/*` | The server |
