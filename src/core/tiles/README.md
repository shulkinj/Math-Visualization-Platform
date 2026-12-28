# core/tiles: the algebra-tiles engine

Pure logic for algebra tiles (no React, no DOM). The UI lives in `src/components/tiles/`.
The first module that uses both is `tile-rectangles`.

## The big idea: x is a symbol, not a number

A tile's side is a `Len`, a linear combination of symbols such as `{ x: 2, "1": 1 }` for 2x + 1.
Positions are `Len`s too, so a tile can sit at "x + 2 from the left" exactly.

The screen still needs a number for x. It draws x at `system.display.x` (5 units for `X_TILES`).
That opens a trap: five 1-tiles line up with an x-tile on screen, but x + 5 isn't 2x.
`analyze` first calls `settle`, which works out exact positions from how the tiles look, then checks the layout as drawn and with x a touch shorter and longer (`nearSizes`):

- A layout counts as a rectangle only if it is one at **every** size.
- If it is a rectangle only as drawn, it is `ambiguous`: it only works because of the number x happens to be drawn at.

`settle` matters because a tile can be dropped at "5 units" before an x-tile slides in beside it. They are flush, so the tile belongs at x.
`TileBoard` settles the tiles after every change, so they also stay together if x is redrawn at another length (`withDisplay`).

For students: "it has to work for any x."

## API (everything from `core/tiles`)

**Types**

| Name           | What it is                                                                             |
| -------------- | -------------------------------------------------------------------------------------- |
| `Sym`, `Basis` | A symbol such as `"x"` or `"1"`, and the order symbols are written in                  |
| `Len`          | `Readonly<Record<Sym, number>>`, a linear length such as `{x: 1, "1": 3}`              |
| `Pos`          | `{x: Len, y: Len}`, a tile's top-left corner                                           |
| `TileKind`     | `{id, w, h, label}`, e.g. `x2` is x by x and `x` is x by 1                             |
| `Tile`         | `{id, kind, pos, rotated, sign}`; `sign: -1` is reserved for negative tiles (see TODO) |
| `Counts`       | Tiles per kind, e.g. `{x2: 1, x: 5, "1": 6}`                                           |
| `TileSystem`   | `{basis, kinds, display, samples}`                                                     |

**Systems:** `X_TILES` (x², x, 1) and `XY_TILES` (adds y², xy, y; y is drawn at 3 and sampled at 2.3, 3, 3.7).
`KINDS` holds the kinds themselves.

**Helpers:** `kindOf`, `sizeOf(system, kind, rotated)`, `tileSize`, `canRotate`, `displaySizes`, `sampleSizes`, `displayValue`, `makeTile`, `newTileId`.

**Lengths: `L` (`import { L } from "core/tiles"`)**

- Arithmetic: `len`, `ZERO`, `lenOf`, `add`, `sub`, `scale`, `evaluate`, `equal`, `isZero`.
- Formatting: `toTex` gives `"2x+1"`; `productTex(w, h)` gives `"(x+2)(x+3)"`, `"2(x+2)"` or `"(x+2)^2"`.
- `pieces` splits 2x+1 into `["x", "x", "1"]`.

**Polynomials: `P`**

- `Poly` maps monomial keys to coefficients, e.g. `{"x*x": 1, x: 5, "": 6}`.
- Arithmetic: `add`, `sub`, `scale`, `equal`, `isZero`.
- Building: `fromLen`, `multiply(Len, Len)`, `kindArea`, `fromTiles`, `fromCounts`.
- Reading: `terms`, and `toTex` (gives `"x^2+5x+6"`).

**Layout**

- `analyze(tiles, system)` returns `{overlaps, bbox, isRectangle, missingArea, ambiguous}`, checked at the drawn size and just either side of it.
  - `overlaps` holds pairs of tile ids that overlap as drawn.
  - `bbox` holds exact `Len`s.
  - `missingArea` is the exact area (a `Poly`) the tiles leave uncovered inside the bbox: bbox area minus tile area.
- `settle(tiles, system)` rewrites positions so tiles that are flush as drawn are flush for every x. Nothing moves on screen.
- `withDisplay(system, {x: 5.4})` is the same system with x drawn at another length.
- `snapPosition(tiles, dragged, pointer, system, thresholdPx, {unitPx, extraAnchors})` turns a pointer position into an exact `Pos`.
  - It snaps an edge of the dragged tile to 0 or to any tile edge.
  - When two snap points land on the same spot on screen (x and 5 units), it picks the one that fits for every x.
  - Too far from every edge, it falls back to whole units.
- `stepPosition(tiles, tile, dir, system)` gives the next snap point for the arrow keys.
- `findFreeSpot(tiles, dragged, system, bounds)` finds the first empty place, in reading order.

**Reading typed examples**

- `parseExample(src)` reads one example a teacher typed.
  - A sum such as `x^2+5x+6` becomes tile counts.
  - A product of two sides such as `(2x+1)(x+3)`, `2(x+1)` or `(x+3)^2` becomes a frame.
  - Anything it can't use comes back with a reason, e.g. negative terms.
- `parseExamples(src)` splits a list on semicolons, commas or new lines.

**Search and puzzles**

- `findRectangles(counts, system, maxCoef = 6)` returns every rectangle `{w, h}` that uses exactly these tiles, most square first.
  - The empty array means it's impossible.
  - It works with any basis, including x and y.
- `TileLevel {counts, answer, note}`, where `answer` is a `Rectangle`, or `null` if the level is impossible.
- `checkLevel` compares a level with the search, so a test can prove each level's answer.
- `countTiles`, `countsEqual`, `remaining(pool, tiles)`, `sameRectangle`.

## UI pieces (`components/tiles`)

- `TileBoard` is the board: SVG, pointer and keyboard dragging, the tray, snapping, overlap warnings, and the optional frame, outline, area model and braces.
- `useTileBoard()` keeps the tiles with undo and redo.
- The smaller parts are exported for custom layouts: `TileView`, `Tray`, `AreaModelOverlay`, `Braces`, and `TILE_COLORS`, `UNIT`, `BOARD`.

## Example: a completing-the-square module in about 20 lines

Give the student x² + 6x and a frame (x+3) × (x+3).
Once the x² and x-tiles are placed, `missingArea` is exactly the 9 that completes the square.

```tsx
import { MotionConfig } from "motion/react";
import { Stage } from "../../components/Stage";
import { Tex } from "../../components/Tex";
import { TileBoard, useTileBoard } from "../../components/tiles";
import { analyze, L, P, X_TILES } from "../../core/tiles";

export function CompleteTheSquare({ b = 6 }: { b?: number }) {
  const board = useTileBoard();
  const half = L.len({ x: 1, "1": b / 2 });
  const a = analyze(board.tiles, X_TILES);
  const done = a.isRectangle && a.bbox && L.equal(a.bbox.w, half) && L.equal(a.bbox.h, half);
  const gap = P.isZero(a.missingArea) ? "?" : P.toTex(a.missingArea);
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <TileBoard
          system={X_TILES}
          tiles={board.tiles}
          onChange={board.set}
          pool={{ x2: 1, x: b, "1": (b / 2) ** 2 }}
          frame={{ w: half, h: half }}
          reveal={!!done}
        />
      </MotionConfig>
      <Tex>{done ? `x^2+${b}x+${(b / 2) ** 2} = (x+${b / 2})^2` : `x^2+${b}x + \\boxed{${gap}}`}</Tex>
    </Stage>
  );
}
```

## TODO

Next to use this engine: a practice set for Tile Rectangles, then The Missing Corner, which completes the square ([roadmap](../../../docs/ROADMAP.md)).

- **Negative tiles.** `Tile.sign` exists, and `TileView` already draws `sign: -1` tiles as hollow and dashed.
  Still needed:
  - `P.fromTiles` / `analyze` must cancel zero pairs (a +x next to a −x).
  - `findRectangles` must allow negative constants, e.g. x² − x − 6 = (x − 3)(x + 2).
  - A red-tile tray.
- **y tiles in the UI.** The engine supports `XY_TILES` and is tested with it, but no module offers y tiles yet.
