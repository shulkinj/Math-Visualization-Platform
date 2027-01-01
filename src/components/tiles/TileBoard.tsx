import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  analyze,
  canRotate,
  displaySizes,
  findFreeSpot,
  kindOf,
  L,
  makeTile,
  remaining,
  settle,
  sizeOf,
  snapPosition,
  stepPosition,
  type Counts,
  type Direction,
  type Len,
  type Pos,
  type Tile,
  type TileSystem,
} from "../../core/tiles";
import { MANIM } from "../../theme/colors";
import { useWhy } from "../why";
import { AreaModelOverlay } from "./AreaModelOverlay";
import { BOARD, trayLayout, UNIT } from "./boardLayout";
import { Braces } from "./Braces";
import { tallBoard, trayRow, ZOOM_STEP } from "./tallBoard";
import { TileView } from "./TileView";
import { Tray } from "./Tray";
import "./tiles.css";

export interface TileBoardProps {
  system: TileSystem;
  tiles: readonly Tile[];
  /** Called with the new tiles after every change. Pair with useTileBoard().set for undo. */
  onChange: (tiles: Tile[]) => void;
  /** Tiles to offer in the tray: counts per kind, or "unlimited". Leave out for no tray. */
  pool?: Counts | "unlimited";
  /** A dashed target rectangle at the origin. Its far sides become snap anchors. */
  frame?: { w: Len; h: Len } | null;
  /** A hint: a dashed rectangle at the origin, cut into its pieces. */
  outline?: { w: Len; h: Len } | null;
  readOnly?: boolean;
  /** Label each tile's sides (x, 1, …). */
  showDimensions?: boolean;
  /** Draw the area model (partial products) over the frame, or over the tiles when they make a rectangle. */
  showAreaModel?: boolean;
  /** Kind ids or tile ids to make glow. */
  highlight?: readonly string[];
  /** When the tiles make a rectangle, slide in braces labelled with its sides. */
  reveal?: boolean;
  /** Label the frame's sides with braces (e.g. the two factors in a multiplication). */
  labelFrame?: boolean;
  /** Colours for the width and height braces, from `reveal` or `labelFrame`. */
  sideColors?: { w: string; h: string };
  /** Lay the board out for an upright phone, with the tray along the bottom and zoom buttons. */
  tall?: boolean;
  /** When `tall`: how much room this puzzle needs to be comfortable, in unit squares. */
  roomFor?: { w: number; h: number };
  /** Called when tiles are drawn at a new size, so arrows drawn over the board can follow. */
  onRescale?: (scale: number) => void;
  ariaLabel?: string;
}

interface Drag {
  pointerId: number;
  /** Set when moving a tile already on the board; unset for a new one from the tray. */
  id?: string;
  kind: string;
  rotated: boolean;
  /** Pointer offset from the tile's top-left, in user units. */
  grab: { x: number; y: number };
  start: { x: number; y: number };
  /** The tile's top-left now, in user units. */
  at: { x: number; y: number };
  moved: boolean;
  /** Other selected tiles that move along with this one. */
  group: string[];
  /** Where the whole group reaches, relative to this tile's top-left at the start: keeps it on the board. */
  ext: { l: number; t: number; r: number; b: number };
  /** This tile's top-left when the drag began. */
  from: { x: number; y: number };
}

/** The parts of a pointer event the board uses: React's and the browser's both fit. */
interface Ptr {
  pointerId: number;
  clientX: number;
  clientY: number;
  shiftKey: boolean;
}

/** A drag-to-select rectangle, in user units. */
interface Marquee {
  pointerId: number;
  start: { x: number; y: number };
  at: { x: number; y: number };
  /** Shift held: add to the selection instead of replacing it. */
  additive: boolean;
}

const ARROWS: Record<string, Direction> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
const toUnits = (r: { x: number; y: number; w: number; h: number }) => ({
  x: r.x * UNIT,
  y: r.y * UNIT,
  w: r.w * UNIT,
  h: r.h * UNIT,
});
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));
const middle = (r: DOMRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const boxOf = (m: Marquee) => ({
  x: Math.min(m.start.x, m.at.x),
  y: Math.min(m.start.y, m.at.y),
  w: Math.abs(m.at.x - m.start.x),
  h: Math.abs(m.at.y - m.start.y),
});

/**
 * An SVG board for algebra tiles, with a tray. Tiles are dragged with pointer
 * events (mouse, touch and pen alike) and snap to exact symbolic positions.
 * Drag across empty board space to select several tiles (Shift adds to the
 * selection, as does Shift-clicking a tile); dragging any selected tile moves
 * them all together.
 * Keyboard: Tab to a tile, arrows move it (or the whole selection) to the next
 * snap point, R rotates, Delete sends it (or the selection) back to the tray,
 * Enter selects it, Shift+Enter adds it to the selection, Ctrl/⌘+A selects all.
 */
export function TileBoard({
  system,
  tiles,
  onChange: emit,
  pool,
  frame,
  outline,
  readOnly = false,
  showDimensions = false,
  showAreaModel = false,
  highlight,
  reveal = false,
  labelFrame = false,
  sideColors,
  tall = false,
  roomFor,
  onRescale,
  ariaLabel = "Tile board",
}: TileBoardProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [seen, setSeen] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<Marquee | null>(null);
  const marqueeRef = useRef<Marquee | null>(null);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      const { width: w, height: h } = svg.getBoundingClientRect();
      setSeen((b) => (b.w === w && b.h === h ? b : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);

  // Tiles that end up flush are recorded as flush for every x, however they got there.
  const onChange = (next: Tile[]) => emit(settle(next, system));

  // When x is redrawn at another length, tiles jump to their new places: sliding there would open gaps on the way.
  const [resized, setResized] = useState<{ system: TileSystem; tiles: readonly Tile[] | null }>({
    system,
    tiles: null,
  });
  if (resized.system !== system) setResized({ system, tiles });
  const instant = resized.tiles === tiles;

  const sizes = displaySizes(system);
  const px = (l: Len) => L.evaluate(l, sizes) * UNIT;
  const sizePx = (kind: string, rotated: boolean) => {
    const s = sizeOf(system, kind, rotated);
    return { w: px(s.w), h: px(s.h), lw: s.w, lh: s.h };
  };
  const analysis = useMemo(() => analyze(tiles, system), [tiles, system]);

  // ---- Where things are ----
  const inUse = { w: frame ? px(frame.w) / UNIT : 0, h: frame ? px(frame.h) / UNIT : 0 };
  if (outline) {
    inUse.w = Math.max(inUse.w, px(outline.w) / UNIT);
    inUse.h = Math.max(inUse.h, px(outline.h) / UNIT);
  }
  for (const t of tiles) {
    const s = sizePx(t.kind, t.rotated);
    inUse.w = Math.max(inUse.w, (px(t.pos.x) + s.w) / UNIT);
    inUse.h = Math.max(inUse.h, (px(t.pos.y) + s.h) / UNIT);
  }
  const upright = tall && seen.w > 0 && seen.h > 0 ? tallBoard(seen, inUse, roomFor ?? inUse, zoom) : null;
  const area = upright?.build ?? BOARD.build;
  const VB = toUnits({ x: 0, y: 0, ...(upright?.size ?? BOARD) });
  const BUILD = toUnits(area);
  const TRAY = toUnits(upright?.tray ?? BOARD.tray);
  const pxPerUser = Math.min(seen.w / VB.w, seen.h / VB.h) || 1;
  /** Text at least this many pixels high, in user units. */
  const readable = (size: number, pixels: number) => (upright ? Math.max(size, pixels / pxPerUser) : size);
  const countFont = readable(18, 15);
  useEffect(() => onRescale?.(pxPerUser), [onRescale, pxPerUser]);
  const { say, note } = useWhy();
  const overlapIds = new Set(analysis.overlaps.flat());
  const glow = new Set(highlight ?? []);
  const left =
    pool === undefined
      ? null
      : pool === "unlimited"
        ? Object.fromEntries(system.kinds.map((k) => [k.id, Infinity]))
        : remaining(pool, tiles);
  const tray = upright ? trayRow(system, upright.tray, countFont * 2.6) : trayLayout(system, TRAY);
  const extraAnchors = frame ? { x: [frame.w], y: [frame.h] } : undefined;
  const hitPad = (w: number, h: number) => Math.max(0, (44 / pxPerUser - Math.min(w, h)) / 2);
  // Drop ids of tiles that are gone (undo, clear, a new puzzle).
  const sel = selected.filter((id) => tiles.some((t) => t.id === id));
  const isSel = (id: string) => sel.includes(id);
  const selectedTiles = tiles.filter((t) => isSel(t.id));
  const rectPx = (t: Tile) => {
    const s = sizePx(t.kind, t.rotated);
    return { x: BUILD.x + px(t.pos.x), y: BUILD.y + px(t.pos.y), w: s.w, h: s.h };
  };

  const toUser = (e: { clientX: number; clientY: number }) => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  /** Where the dragged tile's top-left may go so the whole group stays on the board. */
  const clampAt = (d: Drag) => ({
    x: clamp(d.at.x, BUILD.x - d.ext.l, BUILD.x + BUILD.w - d.ext.r),
    y: clamp(d.at.y, BUILD.y - d.ext.t, BUILD.y + BUILD.h - d.ext.b),
  });
  const snapFor = (d: Drag): Pos => {
    const { x, y } = clampAt(d);
    // Moving tiles snap only to tiles that stay put.
    const others = d.group.length ? tiles.filter((t) => !d.group.includes(t.id)) : tiles;
    return snapPosition(
      others,
      { id: d.id, kind: d.kind, rotated: d.rotated },
      { x: x - BUILD.x, y: y - BUILD.y },
      system,
      Math.max(8, 16 / pxPerUser),
      { unitPx: UNIT, extraAnchors },
    );
  };
  const overTray = (p: { x: number; y: number }) =>
    pool !== undefined && (upright ? p.y >= TRAY.y : p.x >= TRAY.x - 0.4 * UNIT);

  const addFree = (kind: string) => {
    // When an upright board is full, the tile goes past its edge and the board zooms out to show it.
    for (const { w, h } of upright ? [area, { w: Math.max(area.w, BOARD.build.w), h: area.h * 2 }] : [area])
      for (const rotated of [false, true]) {
        const pos = findFreeSpot(tiles, { kind, rotated }, system, { w, h });
        if (pos) {
          const t = makeTile(kind, pos, rotated);
          onChange([...tiles, t]);
          return;
        }
      }
    const box = svgRef.current?.getBoundingClientRect();
    if (box) say("The board is full. Move or remove some tiles to make room.", middle(box));
  };
  const update = (id: string, f: (t: Tile) => Tile) => onChange(tiles.map((t) => (t.id === id ? f(t) : t)));
  /** Moves a tile to `pos`, and every tile in `group` by the same amount. */
  const moveGroup = (lead: Tile, pos: Pos, group: string[]) => {
    const dx = L.sub(pos.x, lead.pos.x);
    const dy = L.sub(pos.y, lead.pos.y);
    onChange(
      tiles.map((t) =>
        t.id === lead.id
          ? { ...t, pos }
          : group.includes(t.id)
            ? { ...t, pos: { x: L.add(t.pos.x, dx), y: L.add(t.pos.y, dy) } }
            : t,
      ),
    );
  };
  const remove = (ids: string[]) => {
    onChange(tiles.filter((t) => !ids.includes(t.id)));
    setSelected((s) => s.filter((id) => !ids.includes(id)));
  };
  const rotate = (id: string) => update(id, (t) => ({ ...t, rotated: !t.rotated }));

  // ---- Pointer dragging (works the same for mouse, touch and pen) ----
  // Moves and the release are heard on the whole window, not on the tile. The
  // dragged tile is moved to the end of the SVG so it draws on top, and moving an
  // element cancels its pointer capture: a release outside the tile was then
  // missed and the tile stayed stuck to the drag.
  const live = useRef<{ move: (e: Ptr) => void; up: (e: Ptr) => void; cancel: () => void } | null>(null);
  const untrack = useRef<(() => void) | null>(null);
  const track = () => {
    if (untrack.current) return;
    const idle = () => !dragRef.current && !marqueeRef.current;
    const move = (e: globalThis.PointerEvent) => live.current?.move(e);
    const up = (e: globalThis.PointerEvent) => {
      live.current?.up(e);
      if (idle()) stop();
    };
    const cancel = () => {
      live.current?.cancel();
      stop();
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      untrack.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    untrack.current = stop;
  };
  useEffect(() => () => untrack.current?.(), []);

  const begin = (e: PointerEvent<SVGGElement>, d: Drag) => {
    if (readOnly || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or already-released pointers can't be captured; the drag still works without capture.
    }
    dragRef.current = d;
    setDrag(d);
    track();
  };
  const onTileDown = (t: Tile, e: PointerEvent<SVGGElement>) => {
    const p = toUser(e);
    const { x, y, w, h } = rectPx(t);
    const grab = { x: p.x - x, y: p.y - y };
    // Grabbing a tile in a multi-selection moves the whole selection.
    const group = isSel(t.id) && sel.length > 1 ? sel.filter((id) => id !== t.id) : [];
    const ext = { l: 0, t: 0, r: w, b: h };
    for (const g of tiles.filter((u) => group.includes(u.id))) {
      const r = rectPx(g);
      ext.l = Math.min(ext.l, r.x - x);
      ext.t = Math.min(ext.t, r.y - y);
      ext.r = Math.max(ext.r, r.x + r.w - x);
      ext.b = Math.max(ext.b, r.y + r.h - y);
    }
    begin(e, {
      group,
      ext,
      from: { x, y },
      pointerId: e.pointerId,
      id: t.id,
      kind: t.kind,
      rotated: t.rotated,
      grab,
      start: p,
      at: { x, y },
      moved: false,
    });
  };
  const onTrayDown = (kind: string, e: PointerEvent<SVGGElement>) => {
    const it = tray.find((i) => i.kind === kind)!;
    const p = toUser(e);
    const grab = { x: (p.x - it.x) / it.scale, y: (p.y - it.y) / it.scale };
    const { w, h } = sizePx(kind, false);
    begin(e, {
      group: [],
      ext: { l: 0, t: 0, r: w, b: h },
      from: { x: p.x - grab.x, y: p.y - grab.y },
      pointerId: e.pointerId,
      kind,
      rotated: false,
      grab,
      start: p,
      at: { x: p.x - grab.x, y: p.y - grab.y },
      moved: false,
    });
  };
  const onMove = (e: Ptr) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const p = toUser(e);
    const moved = d.moved || Math.hypot(p.x - d.start.x, p.y - d.start.y) * pxPerUser > 5;
    const next = { ...d, at: { x: p.x - d.grab.x, y: p.y - d.grab.y }, moved };
    dragRef.current = next;
    setDrag(next);
  };
  const onUp = (e: Ptr) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    dragRef.current = null;
    setDrag(null);
    const p = toUser(e);
    if (!d.moved) {
      if (!d.id) addFree(d.kind);
      else if (e.shiftKey) toggleSelect(d.id);
      else setSelected((s) => (s.length === 1 && s[0] === d.id ? [] : [d.id!]));
      return;
    }
    if (overTray(p)) {
      if (d.id) remove([d.id, ...d.group]);
      return;
    }
    const pos = snapFor(d);
    const lead = d.id ? tiles.find((t) => t.id === d.id) : undefined;
    if (lead) moveGroup(lead, pos, d.group);
    else onChange([...tiles, makeTile(d.kind, pos, d.rotated)]);
  };
  const toggleSelect = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  // ---- Drag on empty board space to select several tiles ----
  const onBackgroundDown = (e: PointerEvent<SVGRectElement>) => {
    if (readOnly || (e.pointerType === "mouse" && e.button !== 0)) {
      setSelected([]);
      return;
    }
    const p = toUser(e);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // See begin().
    }
    const m = { pointerId: e.pointerId, start: p, at: p, additive: e.shiftKey };
    marqueeRef.current = m;
    setMarquee(m);
    track();
  };
  const onBackgroundMove = (e: Ptr) => {
    const m = marqueeRef.current;
    if (!m || e.pointerId !== m.pointerId) return;
    const next = { ...m, at: toUser(e) };
    marqueeRef.current = next;
    setMarquee(next);
  };
  const onBackgroundUp = (e: Ptr) => {
    const m = marqueeRef.current;
    if (!m || e.pointerId !== m.pointerId) return;
    marqueeRef.current = null;
    setMarquee(null);
    const box = boxOf(m);
    if (box.w * pxPerUser < 5 && box.h * pxPerUser < 5) {
      if (!m.additive) setSelected([]); // a tap on empty space clears the selection
      return;
    }
    const hit = tiles
      .filter((t) => {
        const r = rectPx(t);
        return r.x < box.x + box.w && r.x + r.w > box.x && r.y < box.y + box.h && r.y + r.h > box.y;
      })
      .map((t) => t.id);
    setSelected((s) => (m.additive ? [...new Set([...s, ...hit])] : hit));
  };
  const onBackgroundCancel = () => {
    marqueeRef.current = null;
    setMarquee(null);
  };
  const onCancel = () => {
    dragRef.current = null;
    setDrag(null);
  };
  // The window listeners always reach this render's handlers, which see the current tiles.
  useLayoutEffect(() => {
    live.current = {
      move: (e) => {
        onMove(e);
        onBackgroundMove(e);
      },
      up: (e) => {
        onUp(e);
        onBackgroundUp(e);
      },
      cancel: () => {
        onCancel();
        onBackgroundCancel();
      },
    };
  });

  // ---- Keyboard ----
  const onTileKey = (t: Tile, e: KeyboardEvent<SVGGElement>) => {
    if (readOnly) return;
    const dir = ARROWS[e.key];
    // Keys act on the whole selection when the focused tile is part of it.
    const group = isSel(t.id) ? sel.filter((id) => id !== t.id) : [];
    if (dir) {
      e.preventDefault();
      const others = tiles.filter((u) => !group.includes(u.id));
      const pos = stepPosition(others, t, dir, system, extraAnchors);
      const dx = px(pos.x) - px(t.pos.x);
      const dy = px(pos.y) - px(t.pos.y);
      const fits = [t, ...tiles.filter((u) => group.includes(u.id))].every((u) => {
        const r = rectPx(u);
        return (
          r.x + dx >= BUILD.x - 1e-6 &&
          r.y + dy >= BUILD.y - 1e-6 &&
          r.x + dx + r.w <= BUILD.x + BUILD.w + 1e-6 &&
          r.y + dy + r.h <= BUILD.y + BUILD.h + 1e-6
        );
      });
      if (fits) moveGroup(t, pos, group);
    } else if ((e.key === "a" || e.key === "A") && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      setSelected(tiles.map((u) => u.id));
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      if (canRotate(system, t.kind)) rotate(t.id);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove([t.id, ...group]);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (e.shiftKey) toggleSelect(t.id);
      else setSelected((s) => (s.length === 1 && s[0] === t.id ? [] : [t.id]));
    } else if (e.key === "Escape") setSelected([]);
  };

  // ---- Drawing ----
  const dims = (t: { kind: string; rotated: boolean }) => {
    if (!showDimensions) return null;
    const s = sizeOf(system, t.kind, t.rotated);
    return { w: L.toTex(s.w), h: L.toTex(s.h) };
  };
  const draggingId = drag?.moved ? drag.id : undefined;
  const moving = new Set(draggingId ? [draggingId, ...drag!.group] : []);
  const ordered = moving.size
    ? [...tiles.filter((t) => !moving.has(t.id)), ...tiles.filter((t) => moving.has(t.id))]
    : tiles;
  const shift = drag?.moved ? { x: clampAt(drag).x - drag.from.x, y: clampAt(drag).y - drag.from.y } : { x: 0, y: 0 };
  const preview =
    drag?.moved && !overTray({ x: drag.at.x + drag.grab.x, y: drag.at.y + drag.grab.y }) ? snapFor(drag) : null;
  const rect = analysis.isRectangle && analysis.bbox ? analysis.bbox : null;
  const box = marquee ? boxOf(marquee) : null;
  const describe = (t: Tile) =>
    `${kindOf(system, t.kind).label.replace("^2", " squared")} tile${t.rotated ? ", turned" : ""}. Arrows move, R rotates, Delete removes.`;

  const drawing = (
    <svg
      ref={svgRef}
      className="tb-svg"
      viewBox={`0 0 ${VB.w} ${VB.h}`}
      preserveAspectRatio="xMidYMid meet"
      role="application"
      aria-label={ariaLabel}
    >
      <rect x={0} y={0} width={VB.w} height={VB.h} fill="transparent" onPointerDown={onBackgroundDown} />
      {/* Origin: every tile position is measured from this corner */}
      <path
        d={`M${BUILD.x - 10},${BUILD.y + 30} L${BUILD.x - 10},${BUILD.y - 10} L${BUILD.x + 30},${BUILD.y - 10}`}
        fill="none"
        stroke={MANIM.GREY_D}
        strokeWidth={2}
        pointerEvents="none"
      />
      {pool !== undefined && (
        <line
          {...(upright
            ? { x1: 0, y1: BUILD.y + BUILD.h + 0.4 * UNIT, x2: VB.w, y2: BUILD.y + BUILD.h + 0.4 * UNIT }
            : { x1: TRAY.x - 0.6 * UNIT, y1: TRAY.y - 10, x2: TRAY.x - 0.6 * UNIT, y2: VB.h - 20 })}
          stroke="var(--border)"
          strokeWidth={2}
        />
      )}

      {frame && <rect className="tb-frame" x={BUILD.x} y={BUILD.y} width={px(frame.w)} height={px(frame.h)} />}
      {outline && (
        <AreaModelOverlay system={system} w={outline.w} h={outline.h} x={BUILD.x} y={BUILD.y} variant="outline" />
      )}

      {ordered.map((t) => {
        const s = sizePx(t.kind, t.rotated);
        const dragging = moving.has(t.id);
        const x = BUILD.x + px(t.pos.x) + (dragging ? shift.x : 0);
        const y = BUILD.y + px(t.pos.y) + (dragging ? shift.y : 0);
        return (
          <TileView
            key={t.id}
            kind={t.kind}
            label={kindOf(system, t.kind).label}
            sign={t.sign}
            x={x}
            y={y}
            w={s.w}
            h={s.h}
            dims={dims(t)}
            selected={isSel(t.id)}
            highlighted={glow.has(t.id) || glow.has(t.kind)}
            warn={overlapIds.has(t.id)}
            dragging={dragging}
            instant={instant}
            hitPad={hitPad(s.w, s.h)}
            roomyLabel={!!upright}
            tabIndex={readOnly ? undefined : 0}
            ariaLabel={describe(t)}
            onPointerDown={(e) => onTileDown(t, e)}
            onKeyDown={(e) => onTileKey(t, e)}
          />
        );
      })}

      {/* Where the rest of a moving group will land */}
      {preview &&
        drag?.id &&
        tiles
          .filter((t) => drag.group.includes(t.id))
          .map((t) => {
            const lead = tiles.find((u) => u.id === drag.id)!;
            const dx = px(preview.x) - px(lead.pos.x);
            const dy = px(preview.y) - px(lead.pos.y);
            const r = rectPx(t);
            return (
              <TileView
                key={`ghost-${t.id}`}
                kind={t.kind}
                label=""
                ghost
                instant
                x={r.x + dx}
                y={r.y + dy}
                w={r.w}
                h={r.h}
              />
            );
          })}
      {preview && drag && (
        <TileView
          kind={drag.kind}
          label=""
          ghost
          instant
          x={BUILD.x + px(preview.x)}
          y={BUILD.y + px(preview.y)}
          {...sizePx(drag.kind, drag.rotated)}
        />
      )}

      {showAreaModel && (frame || rect) && (
        <AreaModelOverlay
          system={system}
          w={(frame ?? rect)!.w}
          h={(frame ?? rect)!.h}
          x={BUILD.x + (rect && !frame ? px(rect.x) : 0)}
          y={BUILD.y + (rect && !frame ? px(rect.y) : 0)}
          font={readable(15, 13)}
        />
      )}
      {reveal && rect && (
        <Braces
          x={BUILD.x + px(rect.x)}
          y={BUILD.y + px(rect.y)}
          w={px(rect.w)}
          h={px(rect.h)}
          wTex={L.toTex(rect.w, system.basis)}
          hTex={L.toTex(rect.h, system.basis)}
          wColor={sideColors?.w}
          hColor={sideColors?.h}
          font={readable(24, 18)}
        />
      )}
      {labelFrame && frame && !(reveal && rect) && (
        <Braces
          x={BUILD.x}
          y={BUILD.y}
          w={px(frame.w)}
          h={px(frame.h)}
          wTex={L.toTex(frame.w, system.basis)}
          hTex={L.toTex(frame.h, system.basis)}
          wColor={sideColors?.w}
          hColor={sideColors?.h}
          font={readable(24, 18)}
        />
      )}

      {left && (
        <Tray
          system={system}
          layout={tray}
          countFont={countFont}
          minHit={upright ? 44 / pxPerUser : undefined}
          remaining={left}
          highlight={glow}
          readOnly={readOnly}
          onPointerDown={onTrayDown}
          onActivate={addFree}
          onEmpty={(kind, at) =>
            say(`Every ${kindOf(system, kind).label.replace("^2", "²")} tile is on the board already.`, at)
          }
        />
      )}

      {/* A new tile from the tray, following the pointer */}
      {drag?.moved && !drag.id && (
        <TileView
          kind={drag.kind}
          label={kindOf(system, drag.kind).label}
          x={drag.at.x}
          y={drag.at.y}
          {...sizePx(drag.kind, drag.rotated)}
          dragging
        />
      )}

      {box && <rect className="tb-marquee" x={box.x} y={box.y} width={box.w} height={box.h} />}

      {/* Rotate and remove buttons for the selection: the touch-friendly route to R and Delete */}
      {selectedTiles.length > 0 && !readOnly && !drag && !marquee && (
        <SelectionActions
          x={Math.max(...selectedTiles.map((t) => rectPx(t).x + rectPx(t).w))}
          y={Math.min(...selectedTiles.map((t) => rectPx(t).y))}
          count={selectedTiles.length}
          size={readable(17, 20)}
          canRotate={selectedTiles.length === 1 && canRotate(system, selectedTiles[0].kind)}
          onRotate={() => rotate(selectedTiles[0].id)}
          onRemove={() => remove(selectedTiles.map((t) => t.id))}
        />
      )}
    </svg>
  );
  // The drawing comes first either way, so that turning a phone doesn't make a new one.
  if (!upright)
    return (
      <>
        {drawing}
        {note}
      </>
    );
  return (
    <>
      {drawing}
      <div className="tb-zoom" role="group" aria-label="Zoom">
        <button
          aria-label="Zoom in"
          disabled={!upright.canZoomIn}
          onClick={() => setZoom(Math.min(8, zoom * ZOOM_STEP))}
        >
          +
        </button>
        <button
          aria-label="Zoom out"
          disabled={!upright.canZoomOut}
          onClick={() => setZoom(Math.max(1 / 8, zoom / ZOOM_STEP))}
        >
          −
        </button>
      </div>
      {note}
    </>
  );
}

function SelectionActions(props: {
  x: number;
  y: number;
  count: number;
  /** Radius of each button. */
  size: number;
  canRotate: boolean;
  onRotate: () => void;
  onRemove: () => void;
}) {
  const k = props.size / 17;
  // Never past the top of the board, where a big button would be cut off.
  const y = Math.max(props.y, props.size + 2);
  const btn = (cx: number, label: string, icon: React.ReactNode, on: () => void) => (
    <g
      className="tb-action"
      role="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.stopPropagation();
        on();
      }}
    >
      <circle cx={cx} cy={y} r={props.size} />
      <g transform={`translate(${cx} ${y}) scale(${k})`}>{icon}</g>
    </g>
  );
  // Drawn as shapes, not font glyphs, so they look the same on every machine.
  const cross = <path className="tb-icon" d="M-6,-6 L6,6 M6,-6 L-6,6" />;
  const turn = (
    <>
      <path className="tb-icon" d="M7,-3 A7.5,7.5 0 1 0 6,4.5" />
      <path className="tb-icon-head" d="M3.5,-8 L8.5,-2.5 L1.5,-1.5 Z" />
    </>
  );
  return (
    <g>
      {btn(
        props.x,
        props.count > 1 ? `Send ${props.count} tiles back to the tray` : "Send back to the tray",
        cross,
        props.onRemove,
      )}
      {props.canRotate && btn(props.x - 42 * k, "Rotate", turn, props.onRotate)}
    </g>
  );
}
