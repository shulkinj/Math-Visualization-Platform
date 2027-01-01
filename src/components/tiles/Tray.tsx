import type { KeyboardEvent, PointerEvent } from "react";
import type { TileSystem } from "../../core/tiles";
import type { TrayItemLayout } from "./boardLayout";
import { TileView } from "./TileView";
import "./tiles.css";

export interface TrayProps {
  system: TileSystem;
  layout: TrayItemLayout[];
  /** Tiles left per kind; Infinity for an unlimited supply. */
  remaining: Readonly<Record<string, number>>;
  highlight?: ReadonlySet<string>;
  readOnly?: boolean;
  /** Size of the counts, in SVG user units. */
  countFont: number;
  /** Make each tile at least this easy to grab, in user units. */
  minHit?: number;
  onPointerDown: (kind: string, e: PointerEvent<SVGGElement>) => void;
  /** Optional: TileBoard follows the rest of a drag on the window instead. */
  onPointerMove?: (e: PointerEvent<SVGGElement>) => void;
  onPointerUp?: (e: PointerEvent<SVGGElement>) => void;
  onPointerCancel?: (e: PointerEvent<SVGGElement>) => void;
  /** Click, Enter or Space: add one tile of this kind to the board. */
  onActivate: (kind: string) => void;
  /** A tile was pressed, and there are none of it left. */
  onEmpty?: (kind: string, at: Element) => void;
}

/** The pool: one tile per kind with how many are left. Click to add one, or drag it onto the board. */
export function Tray({ system, layout, remaining, highlight, readOnly, countFont, minHit, ...h }: TrayProps) {
  return (
    <g aria-label="Tile tray">
      {layout.map((it) => {
        const kind = system.kinds.find((k) => k.id === it.kind)!;
        const left = remaining[it.kind] ?? 0;
        const empty = left <= 0 || readOnly;
        const onKey = (e: KeyboardEvent<SVGGElement>) => {
          if (readOnly || (e.key !== "Enter" && e.key !== " ")) return;
          e.preventDefault();
          if (empty) h.onEmpty?.(it.kind, e.currentTarget);
          else h.onActivate(it.kind);
        };
        return (
          <g
            key={it.kind}
            className={`tb-tray-item${empty ? " empty" : ""}`}
            role="button"
            tabIndex={empty ? -1 : 0}
            aria-label={`Add a ${kind.label.replace("^2", " squared")} tile (${left === Infinity ? "unlimited" : `${left} left`})`}
            aria-disabled={empty}
            onPointerDown={(e) => {
              if (!empty) h.onPointerDown(it.kind, e);
              else if (!readOnly) h.onEmpty?.(it.kind, e.currentTarget);
            }}
            onPointerMove={h.onPointerMove}
            onPointerUp={h.onPointerUp}
            onPointerCancel={h.onPointerCancel}
            onKeyDown={onKey}
          >
            <TileView
              kind={it.kind}
              label={kind.label}
              x={it.x}
              y={it.y}
              w={it.w}
              h={it.h}
              instant
              highlighted={highlight?.has(it.kind)}
              roomyLabel={minHit !== undefined}
              hitPad={
                minHit !== undefined
                  ? Math.max(0, (minHit - Math.min(it.w, it.h)) / 2)
                  : Math.max(0, (44 - Math.min(it.w, it.h)) / 2) * 0.6
              }
            />
            <text
              className="tb-count"
              x={it.x + it.w + countFont * 0.5}
              y={it.y + it.h / 2}
              dominantBaseline="middle"
              fontSize={countFont}
            >
              {left === Infinity ? "∞" : `× ${left}`}
            </text>
          </g>
        );
      })}
    </g>
  );
}
