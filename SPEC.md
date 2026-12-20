# Math Visualization Platform — Code Spec

_Status: v0.1 draft · 2026-12-20_

## 1. Goals

1. **Build custom interactive math visualizations** quickly, for a teacher and their students.
2. **Modular:** each visualization is a self-contained module you can add, remove or swap without touching the rest of the app.
3. **Shareable by link** that opens on locked-down school computers (Chromebooks, managed Windows/Mac). That means no installs, no plugins, no student accounts and no third-party CDNs.
4. **3Blue1Brown look:** dark canvas, Manim colour palette, Computer Modern (LaTeX) type, smooth eased animations.

### Non-goals (v1)
- Student accounts, gradebook or LMS integration.
- A server or database. v1 is a fully static site.
- Video rendering. Use Manim for that; this project is for live, interactive work.

## 2. Constraints from school networks

| Constraint | Design response |
|---|---|
| Web filters block unknown domains or CDNs | Everything is bundled and self-hosted, fonts included (KaTeX ships Computer Modern). No Google Fonts, analytics or external scripts. |
| No installs, no extensions | Plain static HTML/JS that runs in Chrome, Edge, Safari or Firefox. |
| No student logins | Links carry everything they need. No cookies, no tracking, which also keeps the site FERPA/COPPA-friendly. |
| Some machines have weak GPUs or WebGL disabled | 2D visualizations render as SVG, with no WebGL needed. 3D modules check for WebGL and show a fallback message. |
| Whole site might be blocked | **Standalone export:** any visualization builds to one self-contained `.html` file that can be posted to Google Classroom/Drive, Canvas or email and opened offline (works over `file://`). |

**Hosting recommendation:** GitHub Pages or Cloudflare Pages on a custom domain. Ask school IT to allowlist that one domain once. Hash-based routing (`/#/v/...`) means no server rewrite rules are needed and the same build works from `file://`.

## 3. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Build | **Vite** + **TypeScript** | Fast dev server, static output, easy single-file export |
| UI | **React 19** | Component model fits "visualization = module" |
| 2D math rendering | **Mafs** | Interactive SVG plotting (draggable points, plots, transforms), themeable with CSS variables |
| 3D rendering | **three** + **@react-three/fiber** + **@react-three/drei** | For surfaces, 3D vectors and so on. Loaded lazily, only by 3D modules |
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
    │   ├── Gallery.tsx           # teacher home: list of visualizations
    │   └── Viewer.tsx            # renders one viz + controls + share
    ├── core/                     # framework code; visualizations depend on this, never the reverse
    │   ├── types.ts              # VisualizationModule, param schema types
    │   ├── defineVisualization.ts
    │   ├── registry.ts           # auto-discovers src/visualizations/*/{meta.ts,index.tsx}
    │   ├── params.ts             # defaults, validation, coercion
    │   ├── share.ts              # encode/decode share links (+ unlock code)
    │   ├── expression.ts         # mathjs wrapper for teacher-typed functions
    │   ├── animation.ts          # Manim easing curves, useTween hook
    │   └── share.test.ts
    ├── components/               # shared UI
    │   ├── Controls.tsx          # auto-generated from a param schema
    │   ├── SharePanel.tsx
    │   ├── Tex.tsx               # KaTeX wrapper
    │   └── Stage.tsx             # letterboxed 16:9 frame + Scene2D (Mafs with 3b1b defaults)
    ├── theme/
    │   ├── colors.ts             # Manim palette as TS constants
    │   └── theme.css             # CSS variables, Mafs overrides, fonts
    └── visualizations/           # ONE FOLDER PER VISUALIZATION
        ├── _template/            # copy this to start a new one (ignored by registry)
        │   ├── meta.ts           # title, topic, tags (loaded eagerly for the gallery)
        │   └── index.tsx         # params + component (lazy-loaded when opened)
        ├── linear-transformation/
        └── function-explorer/
```

## 5. The visualization module contract

Every folder in `src/visualizations/<id>/` has two files. `meta.ts` is small and loaded eagerly so the gallery can list everything without downloading every module:

```ts
// meta.ts
export default defineMeta({
  id: "linear-transformation",       // must equal folder name; used in URLs
  title: "Linear Transformations",
  description: "See a 2×2 matrix as a transformation of the plane.",
  topic: "Linear Algebra",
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

Rules:
- **Params are the only state that is shared.** Whatever is in `params` gets serialized into the share link, and nothing else does. Transient state such as animation progress stays inside the component.
- The **Controls panel is generated** from the schema, so modules don't build their own sliders unless they want to. `point` params are meant to be dragged on the canvas, through `setParam`.
- Modules import only from `core/`, `components/`, `theme/` and npm packages, **never from other visualizations**. This keeps them swappable.
- Modules are **lazy-loaded**, so a heavy 3D module doesn't slow down a 2D one.
- `id` is a stable URL contract. Don't rename a module after sharing it.

### Param types (v1)
`number` (slider) · `boolean` (toggle) · `select` · `color` (limited to the theme palette) · `point` ([x, y], draggable) · `expression` (mathjs string, validated, with a fallback on parse error) · `text`.

## 6. Routing and sharing

| Route | Purpose |
|---|---|
| `#/` | Gallery: every registered visualization, grouped by topic |
| `#/v/:id` | Viewer with default params, in teacher mode (all controls visible) |
| `#/v/:id?s=<state>` | Viewer with shared params |

**Share state** `s` = `lz-string.compressToEncodedURIComponent(JSON.stringify(payload))`, where:

```ts
type SharePayload = {
  v: 1;                        // payload version
  p: Record<string, unknown>;  // param values (only those that differ from defaults)
  lock?: string[];             // param keys students cannot change ("*" = all)
  hide?: boolean;              // hide the controls panel entirely
  code?: string;               // salted SHA-256 hash of an unlock code (optional)
  t?: string;                  // custom title / prompt shown to students
};
```

**Student mode** is any link that contains `s`. Locked params render read-only or hidden.

**Unlock code (optional):** the teacher sets a short class code in the Share panel. The link stores only its hash, and students type the code to open the visualization. **This is a classroom convenience, not security.** The content is a static site, and anyone who has the link and reads the source can bypass it. Never put sensitive data in a visualization.

**Standalone export:** `npm run export -- <id>` writes `exports/<id>.html`, one file (about 2–3 MB, mostly inlined fonts) that opens to that visualization. The build narrows the registry glob to that one id, so other modules aren't bundled. To open a shared state, append `#/v/<id>?s=...`.

## 7. Visual style (3Blue1Brown / Manim)

- **Background:** `#000000` (Manim default). Stage is 16:9 and letterboxed.
- **Palette** (Manim CE, in `theme/colors.ts`): BLUE `#58C4DD`, TEAL `#5CD0B3`, GREEN `#83C167`, YELLOW `#FFFF00`, GOLD `#F0AC5F`, RED `#FC6255`, MAROON `#C55F73`, PURPLE `#9A72AC`, PINK `#D147BD`, GREY `#888888`, WHITE `#FFFFFF`, plus the _A–E_ shades of each.
- **Conventions:** î = GREEN, ĵ = RED, generic vectors YELLOW, grid lines BLUE_D (`#29ABCA`) at reduced opacity with fainter sub-lines, axes WHITE/GREY.
- **Type:** KaTeX for all math. UI text in KaTeX_Main (Computer Modern), falling back to a serif.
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
| `npm run new -- <id>` | Copy `_template` into a new module _(v0.2)_ |
| `npm test` | Vitest (core: params, share encoding) |
| `npm run lint` | oxlint |
| `npm run format` | Prettier |

## 9. Roadmap

- **v0.1 (this scaffold):** core contract, registry, auto Controls, share links with lock/hide, Manim theme, 2 sample modules, standalone export.
- **v0.2:** unlock-code UI, `npm run new`, QR code in the Share panel (for projecting), presenter mode (full-screen, keyboard stepping through "scenes").
- **v0.3:** 3D module support with a WebGL fallback, a scene/step timeline for narrated walk-throughs, and teacher "presets" saved to `localStorage`.
- **Later (optional server):** short links (`/s/abc123`) and real access control, if ever needed.

## 10. Acceptance criteria for v0.1
- `npm run build` succeeds with no type errors.
- Adding a folder in `src/visualizations/` makes it appear in the Gallery without editing any other file.
- A share link reproduces the exact params, and locked params can't be changed in student mode.
- An exported `.html` opens from the desktop with no network connection.
- No network requests to any origin other than the site's own.
