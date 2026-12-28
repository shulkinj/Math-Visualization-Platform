# The 3D engine

Draws up to four independent 3D scenes on one page, for games and visualizations. A game describes what's there and what happens as plain data. The engine does the drawing.

- [Try it](#try-it)
- [Layers](#layers)
- [A first scene](#a-first-scene)
- [Coordinates](#coordinates)
- [Scenes](#scenes)
- [Timelines: from game events to animation](#timelines-from-game-events-to-animation)
- [Cameras and arrow buttons](#cameras-and-arrow-buttons)
- [Several viewports](#several-viewports)
- [Quality and the performance budget](#quality-and-the-performance-budget)
- [The 2D fallback](#the-2d-fallback)
- [Accessibility](#accessibility)
- [Test it](#test-it)

## Try it

Run `npm run dev` and open `#/engine3d-lab`. The lab isn't in the published site. To get it as one file that opens from disk:

```bash
npm run export -- engine3d-lab
```

## Layers

| Folder                          | What's there                                                                     | May use                                     |
| ------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------- |
| `src/core/engine3d/`            | Math, timelines, cameras, layouts and quality rules, as plain data and functions | Only itself, `core/easing` and `core/math/` |
| `src/components/stage3d/`       | The React components, the loop and the 2D fallback                               | The folder above, React and the theme       |
| `src/components/stage3d/three/` | Everything that touches three.js                                                 | three.js                                    |

`npm test` checks these rules (`scripts/check-boundaries.mjs`), and `tsconfig.engine3d.json` compiles the first folder without the DOM's types. Game rules can import `core/engine3d`, but never three.js. three.js is behind a dynamic `import()`, so it downloads only when a stage first appears.

## A first scene

```tsx
import { useState } from "react";
import { FLOORS, Stage3D } from "../../components/stage3d";
import { rollAndSettle, rollBox, solidFrom, standingBox, type TilesEntity, type Timeline } from "../../core/engine3d";

const floor: TilesEntity = {
  id: "floor",
  kind: "tiles",
  kinds: FLOORS,
  tiles: [0, 1, 2, 3].map((x) => ({ x, y: 0, kind: x === 3 ? "goal" : "plain" })),
};

export function Example() {
  const [box, setBox] = useState(() => standingBox({ x: 0, y: 0 }));
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const roll = () => {
    setTimeline(rollAndSettle("block", box, "east")); // how it gets there
    setBox(rollBox(box, "east")); // where it ends
  };
  return (
    <div style={{ height: 400 }}>
      <Stage3D label="A block on four tiles" scene={[floor, solidFrom("block", box)]} timeline={timeline} />
      <button onClick={roll}>Roll east</button>
    </div>
  );
}
```

A stage fills its parent, so give the parent a height.

## Coordinates

Games count cells `x` to the east and `y` to the north. In the world, Y is up and the board lies in the XZ plane:

```
game (x, y)  →  world (x, 0, -y)
```

Cell centers are at whole numbers, each cell reaches 0.5 each way, and the top of the floor is at height 0. A 1×1×2 block standing on (0, 0) has its center at (0, 1, 0). Use `cellToWorld`, `worldToCell` and `directionToWorld` rather than doing this by hand.

`rollAboutEdge(box, pivotEdge, axis, angle)` is the exact math, in radians. `hingeToward(box, direction)` finds the edge, `rollBox` gives the resting place with rounding errors cleared, and `cellsUnder` says which cells it covers.

## Scenes

A scene is a list of entities. Each has an `id`, a `kind`, and optionally a `transform`, a `material` and `visible`.

| Kind     | What it is                                                                                                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tiles`  | A floor. `tiles` says which cells have one, and `kinds` says how each kind looks: color, `height`, `top`, `width`, glowing `edge`. A cell with no tile is a hole. The engine doesn't know what a kind means |
| `solid`  | A box of any `size`, centered on its position. `shape` can also be `sphere`, `cylinder`, `cone` or `prism`                                                                                                  |
| `mesh`   | Any solid with flat faces, from its `vertices` and `faces`, such as a dodecahedron                                                                                                                          |
| `path`   | A glowing line through `points`, with an arrowhead if `arrow` is true: a laser, a move that's coming, or an edge of a graph                                                                                 |
| `beacon` | A glowing ring and a beam of light, for goals                                                                                                                                                               |
| `label`  | Words, or LaTeX with `tex: true`, floating over a place                                                                                                                                                     |

A few things work on more than one kind:

- **`mark`** in a material draws a sign on tiles and boxes, so nothing has to be told apart by color: `star`, `hatch`, `cracks`, `chevrons` and others in `MARKS`. `markColor` colors it. On a tile, `facing` turns it and `flow` slides it along, for conveyor belts.
- **`opacity`** below 1 makes a ghost, such as where a block would land.
- **`attachTo`** keeps something with another entity as it moves and fades, such as a name over a block or a flag it carries.
- **`pickable: true`** lets a solid be clicked. See [Cameras and arrow buttons](#cameras-and-arrow-buttons).

Pass a new list whenever something changes, and treat old ones as fixed. The engine works out what's different.

To add a kind: add its type to `scene.ts`, draw it in `three/`, and draw something simple in `Stage2DFallback.ts`.

## Timelines: from game events to animation

A timeline is data: tracks that move entities, cues, named beats and effects. The scene holds how things **end up**. The timeline shows how they got there. So when a timeline is over, or skipped, or someone joins late, the picture is already right.

Turn each of your game's events into a timeline, then join them:

```ts
function animate(events: GameEvent[]): Timeline {
  return sequence(
    ...events.map((e) => {
      switch (e.type) {
        case "roll":
          return rollAndSettle(e.block, e.from, e.direction);
        case "blocked":
          return bump(e.block, e.from, e.direction, e.seed);
        case "fell":
          return fall(e.block, e.from, e.direction);
        case "docked":
          return dock(e.block, e.from, { beacon: "goal", label: "score", seed: e.seed });
      }
    }),
  );
}
```

- **Join** with `sequence`, `parallel`, `delay`, `wait` and `stretch`. Name a part with `beat`.
- **Make your own** with `keys(entity, channel, keyframes)`. Channels are `position`, `quaternion`, `scale`, `opacity` and `emissive`, and for paths `progress` and `tail`: how far along each end has got, from 0 to 1. For one tile, use `tileId("floor", cell)` as the entity. Its position is the middle of its top.
- **Ready-made:** `roll`, `rollAndSettle`, `bump`, `slide`, `fall`, `dock`, `appear` and `hop` for solids, and `reveal` and `pulse` for paths. They're in `moves.ts`.
- **Before its first track**, an entity waits where that track starts. If two tracks change the same thing, the one that started later wins.
- **Cues** (`cue("bump")`) call `onCue` as they're passed. Use them for sounds, never for rules or scores: they stop while the tab is hidden, and skipping is silent.
- **Effects** (`burst` and `shake`) depend only on a seed and the time, so they pause, seek and replay exactly.

A timeline plays from the start whenever the `timeline` prop is a different object, so keep it in state or a memo. To control it, use the stage's `ref`: `ref.current.playback(viewportId)` has `play`, `pause`, `seek`, `setRate` and `skipToEnd`.

## Cameras and arrow buttons

By default the camera is orthographic, tilted, looks north, and fits the whole floor. Angles are in degrees. To get closer to a turned board with empty corners, pass `fit` one box for each tile.

```ts
{ projection: "perspective", yaw: 90, pitch: 42, zoom: 1.5, margin: 0.1 }
{ zoom: 2, follow: { entity: "block", damping: 4 } }
{ orbit: { yaw: 60, pitch: 30 } } // drag to look around, this far each way
{ orbit: { yaw: Infinity, pitch: Infinity, under: true } } // all the way around, and from below
```

Changing the camera eases to the new one over `transition` seconds.

For on-screen arrows, `screenDirToWorld("up", yaw)` says which way on the board an arrow points. Take `yaw` from `ref.current.view(viewportId)`, which includes any dragging.

`onPick(viewportId, cell)` gives the cell under a click. It can be a cell with no tile. `onPickEntity(viewportId, entityId)` gives the solid under a click, or the closest within a fingertip, out of those marked `pickable`. When there is one, `onPick` isn't called. Always offer buttons or keys as well.

## Several viewports

```tsx
<MultiStage3D
  viewports={pods.map((p) => ({ id: p.id, scene: p.scene, timeline: p.timeline, overlay: <PodName pod={p} /> }))}
  layout={focused ? { focus: focused } : "grid"}
  onCue={(podId, name) => play(name)}
/>
```

One canvas and one WebGL context draw them all. They share shapes, materials and batches, but nothing else: a new scene or timeline for one never disturbs another. One panel fills the space, two sit side by side, three make a row on a very wide screen and a triangle otherwise, and four make a square.

- `minimized: true` draws a viewport about 5 times a second, for small previews.
- `hidden: true` takes it off the screen, but it keeps its place and its cues.
- A viewport in which nothing moves isn't drawn at all. A beacon's shimmer counts as moving.

## Quality and the performance budget

`quality` is `auto` by default. It watches frame times over the whole canvas and gives up one thing at a time: particles, then real shadows, then resolution, then smooth edges. It goes back up only after several good seconds, and waits longer each time that fails, so it doesn't flip back and forth. The rules are in `quality.ts`. Smooth edges can't be changed on a live canvas, so that step makes a new one. The shaders for real shadows are made on the side, because waiting for them once froze a game for 0.4 seconds.

Targets: 60 frames a second on a typical laptop, and at least 30 with the processor slowed 4 times.

| Budget                   | Limit                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------- |
| Draw calls               | About 7 for each viewport with a floor, solids and a beacon. Real shadows add 1        |
| Tiles, solids, particles | One draw call each, however many there are                                             |
| The 3D code              | 143 kB gzipped for three.js and its drawing code, downloaded only when a stage appears |

Measured on 2026-12-28 on an Apple M1 Pro, in Chrome without a window, at 1366×768 with 2 pixels per pixel, from the exported file. Each is 5 seconds of `requestAnimationFrame` times after 3 seconds of settling, with Chrome's own CPU throttling:

| Scene                              | Processor  | Frames per second | 95% of frames within | Our time per frame |
| ---------------------------------- | ---------- | ----------------- | -------------------- | ------------------ |
| 300 tiles, 12 blocks               | full speed | 60.0              | 16.7 ms              | 0.4 ms             |
| 300 tiles, 12 blocks               | 4× slower  | 59.8              | 16.8 ms              | 1.3 ms             |
| 4 boards of 144 tiles and 4 blocks | full speed | 60.0              | 16.7 ms              | 0.9 ms             |
| 4 boards of 144 tiles and 4 blocks | 4× slower  | 59.8              | 16.8 ms              | 2.0 ms             |

The planned games, measured the same way later that day, for 3 seconds each:

| Scene                                                  | Processor  | 3D       | 2D fallback |
| ------------------------------------------------------ | ---------- | -------- | ----------- |
| Block Party: 4 pods of 8 blocks on 17×17 boards        | 4× slower  | 60.0     | 60.0        |
| Block Party                                            | 6× slower  | 59.3     | 60.0        |
| The other three, and a 60-turn replay                  | 6× slower  | 60.0     | 60.0        |
| Block Party with no graphics card at 1 pixel per pixel | full speed | not used | 60.1        |

**Throttling slows the processor, not the graphics card.** This says nothing about a computer with weak graphics, such as an old Chromebook. Try the lab's **Four boards** and **Load test** on one before relying on it in class.

## The 2D fallback

If there's no WebGL, or only a software version, or 3D stays below about 12 frames a second at the lowest quality, or drawing in 3D fails, the stage draws the same scenes with simple shapes. A scene with a floor is seen from straight above, and one without from where the camera is. Timelines, cues, labels and clicks still work. Particles, shimmer and tilted cameras don't.

If the graphics driver stops, the 2D drawing takes over at once and the game goes on. 3D comes back when the driver does. After 4 seconds it stays 2D.

`onRenderer(kind, why)` says which is in use. Set `renderer="2d"` to see it, or use the lab's **2D fallback** box. `renderer="webgl"` insists on 3D even with software graphics.

## Accessibility

- `label` names the picture. Each viewport also has a description for screen readers. By default it lists what's in the scene. Say something better with `useStageDescription(scene, describe)` and the viewport's `description`.
- `calm` turns off shakes, particles and shimmer, and makes moves 0.15 times as long. It's always on for anyone whose device asks for reduced motion. Every cue still fires.
- Don't tell things apart by color alone. Use a label, a height or a shape too.

## What the planned games need

The lab's **Planned games** tab has a stand-in for each 3D game on the to-do list, as heavy as it would ever be. They have no rules. Start from `src/app/engine3d/planned.ts` when building one.

| Game                      | What the engine has for it                                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Block Party               | Four pods, each with 8 blocks on a 17×17 board. Emblems, names, ghosts, arrows, cracked and hatched tiles, switches, replays with a scrubber |
| Sealed Programs           | Conveyors that move, `slide`, gaps                                                                                                           |
| Mirror Maze               | Beams that grow and bounce, thin turned mirrors, a see-through prism, clicks on a mirror                                                     |
| Cops and Robber on solids | Any polyhedron, a camera that goes all the way around, clicks on corners, `hop`                                                              |

**Not there:** more than four viewports, curved surfaces other than balls, cylinders and cones, pictures as textures, fog, and solids with see-through parts that cut through each other.

## Test it

- `npm test` covers the plain half, random and oversized input (`stress.test.ts`), the folder rules, and that other exports contain no 3D code.
- `npm run test:e2e` drives the lab in Chrome: every roll, clicks, cues, every planned game, losing WebGL without a white screen, the fallback, freeing memory, and the exported file with no network.
