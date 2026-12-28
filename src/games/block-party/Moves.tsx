import { type DragEvent, useLayoutEffect, useRef, useState } from "react";
import { flyFrom, useFx } from "../../components/fx";
import { SIGNS } from "./PodStage";
import type { Choice } from "./rules";
import { lookOf } from "./scene";
import type { HostRow, HostView, PodResult } from "./views";

const ARROW = { up: "▲", down: "▼", same: "" };

/** How each pod's last round came out. */
export function Results({ results }: { results: PodResult[] }) {
  return (
    <div className="bp-row">
      {results.map((p) => (
        <section key={p.id} data-old={p.id}>
          <h3>{p.championship ? "🏆 Championship" : `${p.name}: last round`}</h3>
          {p.rows.map((r) => (
            <div key={r.player}>
              {r.place}. {r.name} <strong>{r.points}</strong>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

/**
 * Between rounds: last round's results on top, and everyone flying from their old pod to their new one. The teacher
 * can drag a name to another pod, or onto another name to swap them. Clicking one and then the other does the same.
 */
export function Moves({ v, send }: { v: HostView; send: (c: Choice) => void }) {
  const { calm } = useFx();
  const root = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (calm || !root.current) return;
    const flights = [...root.current.querySelectorAll<HTMLElement>("[data-from]")].flatMap((el, i) => {
      const from = root.current!.querySelector(`[data-old="${el.dataset.from}"]`);
      return from ? [flyFrom(el, from.getBoundingClientRect(), { delay: 900 + i * 60, duration: 900, lift: 30 })] : [];
    });
    return () => flights.forEach((f) => f.cancel());
  }, [calm]);

  const move = (player: string, to: number, swap?: string) => {
    setHeld(null);
    if (player !== swap) send({ do: "move", player, to, ...(swap && { swap }) });
  };
  const target = (to: number, swap?: string) => ({
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const player = e.dataTransfer.getData("text/plain");
      if (player) move(player, to, swap);
    },
  });
  const chip = (r: HostRow) => (
    <button
      key={r.id}
      className="bp-who"
      data-from={r.before ?? undefined}
      aria-pressed={held === r.id}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)}
      {...target(r.pod ?? 0, r.id)}
      onClick={() => (held && held !== r.id ? move(held, r.pod ?? 0, r.id) : setHeld(held ? null : r.id))}
    >
      {r.slot !== null && <span style={{ color: lookOf(r.slot).edge }}>{SIGNS[r.slot]}</span>} {r.name}{" "}
      {r.moved && <span className={`bp-${r.moved}`}>{ARROW[r.moved]}</span>}
    </button>
  );
  const bench = v.board.filter((r) => r.pod === null);
  return (
    <div className="bp-moves" ref={root}>
      {v.results && <Results results={v.results} />}
      <div className="bp-row">
        {v.pods.map(({ info }) => (
          <section key={info.id} className="bp-new" {...target(info.id)}>
            <h3>
              {info.championship ? "🏆 Championship" : info.name}
              {held && v.board.find((r) => r.id === held)?.pod !== info.id && (
                <button onClick={() => move(held, info.id)}>Move here</button>
              )}
            </h3>
            {v.board.filter((r) => r.pod === info.id).map(chip)}
          </section>
        ))}
        {(bench.length > 0 || held) && (
          <section className="bp-new" {...target(0)}>
            <h3>
              Watching
              {held && v.board.find((r) => r.id === held)?.pod !== null && (
                <button onClick={() => move(held, 0)}>Move here</button>
              )}
            </h3>
            {bench.map(chip)}
          </section>
        )}
      </div>
      <p className="hint">Drag a name to another pod, or onto another name to swap.</p>
    </div>
  );
}
