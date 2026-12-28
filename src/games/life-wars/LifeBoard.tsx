import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Badge, colorOf } from "../../components/fx";
import { WILD, ZONE, type Board } from "../../core/life";
import { C, MANIM } from "../../theme/colors";
import { cornerOf, EMPTY, type Grid } from "./layout";
import { paintCell } from "./look";

/** How long a cell takes to appear or go. */
const CHANGE_MS = 170;

/** The part of the board to show: all of it, or a square of this many cells around a point. */
export type Look = { x: number; y: number; size: number } | null;

export interface Zones extends Grid {
  places: readonly number[];
  /** Name and group of each seat. */
  roster: readonly (readonly [name: string, group: number, ...rest: unknown[]])[];
  /** The seat whose zone stands out. */
  mine?: number;
}

interface Props {
  frames: readonly Board[];
  generation: number;
  /** The group of each cell number, or null for a wild cell. */
  groupOf: (cell: number) => number | null;
  zones?: Zones;
  look?: Look;
  /** One zone run alone, whose top left cell is here. */
  alone?: { x: number; y: number };
  patterns: boolean;
  calm: boolean;
  label: string;
}

/** What fits in a space: how big a cell is, and which cells show. */
interface Fit {
  cell: number;
  left: number;
  top: number;
  x: number;
  y: number;
  cols: number;
  rows: number;
}

function fit(width: number, height: number, { w, h }: Pick<Board, "w" | "h">, look: Look): Fit {
  const cell = look ? Math.min(width, height) / look.size : Math.min(width / w, height / h);
  const cols = look ? Math.min(w, width / cell) : w;
  const rows = look ? Math.min(h, height / cell) : h;
  return {
    cell,
    cols,
    rows,
    left: (width - cols * cell) / 2,
    top: (height - rows * cell) / 2,
    x: look ? look.x - cols / 2 : 0,
    y: look ? look.y - rows / 2 : 0,
  };
}

const wrap = (n: number, size: number) => ((n % size) + size) % size;

function paint(g: CanvasRenderingContext2D, f: Fit, p: Props, before: Board | null, part: number) {
  const { frames, generation, groupOf, zones, alone, patterns } = p;
  const { w, h, cells } = frames[Math.min(generation, frames.length - 1)];
  const { cell, cols, rows } = f;
  g.save();
  g.beginPath();
  g.rect(0, 0, cols * cell, rows * cell);
  g.fillStyle = "#17132c";
  g.fill();
  g.clip();

  const outline = (x: number, y: number, color: string, strong: boolean) => {
    g.beginPath();
    g.roundRect((x - f.x) * cell, (y - f.y) * cell, ZONE * cell, ZONE * cell, Math.min(8, cell * 0.7));
    g.fillStyle = strong ? "#2c2653" : "#201b3b";
    g.fill();
    g.strokeStyle = color;
    g.globalAlpha = strong ? 1 : 0.55;
    g.lineWidth = strong ? 2.5 : 1.2;
    g.stroke();
    g.globalAlpha = 1;
  };
  zones?.places.forEach((seat, place) => {
    if (seat === EMPTY) return;
    const { x, y } = cornerOf(zones, place);
    // The board wraps around, so a zone near one edge can show again past the other.
    for (const dx of [-w, 0, w])
      for (const dy of [-h, 0, h])
        if (x + dx + ZONE > f.x && x + dx < f.x + cols && y + dy + ZONE > f.y && y + dy < f.y + rows)
          outline(x + dx, y + dy, colorOf(zones.roster[seat][1]), seat === zones.mine);
  });
  if (alone) outline(alone.x, alone.y, C.WHITE, true);

  if (cell >= 11) {
    g.strokeStyle = MANIM.GREY_E;
    g.lineWidth = 1;
    g.globalAlpha = 0.7;
    g.beginPath();
    for (let x = Math.ceil(f.x); x <= f.x + cols; x++) {
      g.moveTo((x - f.x) * cell, 0);
      g.lineTo((x - f.x) * cell, rows * cell);
    }
    for (let y = Math.ceil(f.y); y <= f.y + rows; y++) {
      g.moveTo(0, (y - f.y) * cell);
      g.lineTo(cols * cell, (y - f.y) * cell);
    }
    g.stroke();
    g.globalAlpha = 1;
  }

  const gap = Math.max(0.5, cell * 0.06);
  const full = cell - 2 * gap;
  const nameOf = (v: number) => (v === WILD ? null : groupOf(v));
  for (let y = Math.floor(f.y); y < f.y + rows; y++)
    for (let x = Math.floor(f.x); x < f.x + cols; x++) {
      const i = wrap(y, h) * w + wrap(x, w);
      const now = cells[i];
      const was = before ? before.cells[i] : now;
      if (!now && !was) continue;
      const size = now && was ? full : full * (now ? part : 1 - part);
      if (size <= 0.3) continue;
      const edge = (cell - size) / 2;
      paintCell(g, nameOf(now || was), patterns, (x - f.x) * cell + edge, (y - f.y) * cell + edge, size);
    }
  g.restore();
}

/** The board at one generation. Cells grow and shrink as it moves on by one, and it jumps anywhere else. */
export function LifeBoard(props: Props) {
  const { frames, generation, zones, look = null, calm, label } = props;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const shown = useRef<{ frames: readonly Board[]; generation: number } | null>(null);
  const board = frames[0];
  const f = size && fit(size.width, size.height, board, look);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!el || !g || !f) return;
    const sharp = Math.min(2, window.devicePixelRatio || 1);
    const [width, height] = [f.cols * f.cell, f.rows * f.cell].map((n) => Math.max(1, Math.round(n * sharp)));
    if (el.width !== width || el.height !== height) [el.width, el.height] = [width, height];
    const draw = (before: Board | null, part: number) => {
      g.setTransform(sharp, 0, 0, sharp, 0, 0);
      g.clearRect(0, 0, el.width, el.height);
      paint(g, f, props, before, part);
    };
    const last = shown.current;
    shown.current = { frames, generation };
    if (calm || last?.frames !== frames || generation !== last.generation + 1) return draw(null, 1);
    const from = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const part = Math.min(1, Math.max(0, (now - from) / CHANGE_MS));
      draw(part < 1 ? frames[last.generation] : null, part);
      if (part < 1) frame = requestAnimationFrame(tick);
    };
    tick(from);
    return () => cancelAnimationFrame(frame);
  });

  return (
    <div className="lw-board" ref={box}>
      {f && zones && <Names zones={zones} f={f} board={board} />}
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        style={f ? { left: f.left, top: f.top, width: f.cols * f.cell, height: f.rows * f.cell } : undefined}
      />
    </div>
  );
}

/** Below this many pixels there's only room for a player's shape. */
const NAME_FITS = 58;

/** Whose zone is whose, in the gap below each one. */
function Names({ zones, f, board: { w, h } }: { zones: Zones; f: Fit; board: Board }) {
  const wide = ZONE * f.cell;
  return zones.places.flatMap((seat, place) => {
    if (seat === EMPTY) return [];
    const corner = cornerOf(zones, place);
    const [name, group] = zones.roster[seat];
    return [-w, 0, w].flatMap((dx) =>
      [-h, 0, h].flatMap((dy) => {
        const [x, y] = [corner.x + dx - f.x, corner.y + dy + ZONE - f.y];
        if (x < 0 || y < 0 || x + ZONE > f.cols + 0.01 || y + 1.6 > f.rows) return [];
        const style: CSSProperties = {
          left: f.left + x * f.cell,
          top: f.top + y * f.cell,
          width: wide,
          fontSize: Math.max(11, Math.min(17, f.cell * 1.35)),
        };
        return [
          <span key={`${place} ${dx} ${dy}`} className="lw-name" data-mine={seat === zones.mine || undefined} style={style}>
            <Badge seat={seat} group={group} />
            {wide >= NAME_FITS && <span>{seat === zones.mine ? "You" : name}</span>}
          </span>,
        ];
      }),
    );
  });
} // prettier-ignore
