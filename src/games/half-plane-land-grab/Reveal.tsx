import { useState } from "react";
import type { BoardCamera } from "../../components/board";
import { Tex } from "../../components/Tex";
import { useFx } from "../../components/fx";
import { colorOf } from "./look";
import type { PlayedClaim, Resolution } from "./resolve";
import type { LiveShow } from "./useShow";
import type { Common } from "./views";
import { FenceChip, planesTex, plural, SeatTag, Ticking } from "./ui";

/** With more claims than this, their inequalities would cover the map, so only the ones in a contest are shown. */
const FEW = 8;

/** The inequalities, sitting on the fences they made. */
export function ShowChips({ live, camera }: { live: LiveShow; camera: BoardCamera }) {
  const { part, n } = live.beat;
  const spot = part === "contest" ? live.r.contests[live.show.contests[n].contest].claims.slice(0, 2) : null;
  const all = (part === "wash" || part === "flash") && live.claims.length <= FEW ? live.claims.map((_, k) => k) : [];
  return (spot ?? all).map((k, i) => (
    <ClaimChips key={live.claims[k].seat} claim={live.claims[k]} camera={camera} along={spot ? [0.1, 0.9][i] : 0.85} />
  )); // prettier-ignore
}

export function ClaimChips({
  claim,
  camera,
  along = 0.85,
}: {
  claim: PlayedClaim;
  camera: BoardCamera;
  along?: number;
}) {
  return claim.planes.map((h, j) => (
    <FenceChip key={j} camera={camera} h={h} color={colorOf(claim.group)} along={j ? 1 - along : along} near={{ center: claim.anchor, radius: claim.reach }} />
  )); // prettier-ignore
}

/** Two fences, their sizes counting up, and the tighter one winning. */
export function ContestCard({ view, live }: { view: Common; live: LiveShow }) {
  const { calm } = useFx();
  const { part, n, won } = live.beat;
  if (part !== "contest") return null;
  const c = live.r.contests[live.show.contests[n].contest];
  const shown = c.claims.slice(0, 3);
  const more = c.claims.length - shown.length;
  return (
    <section key={n} className={`lg-duel ${won ? "lg-decided" : ""}`} role="status">
      <h2>
        {won
          ? c.winner === null
            ? "Stalemate"
            : "Tighter fence wins"
          : `${plural(c.cells.length, "point")} in dispute`}
      </h2>
      <div className="lg-fighters">
        {shown.map((k) => {
          const claim = live.claims[k];
          const size = live.r.claims[k].cells.length;
          return (
            <div key={claim.seat} className={won ? (k === c.winner ? "lg-winner" : "lg-loser") : ""} style={{ borderColor: colorOf(claim.group) }}>
              <SeatTag view={view} seat={claim.seat} />
              <strong><Ticking to={size} seconds={1.1} delay={250} calm={calm} /></strong>
              <span>{size === 1 ? "point claimed" : "points claimed"}</span>
              <Tex>{planesTex(claim.planes)}</Tex>
            </div>
          );
        })}
      </div>
      {more > 0 && <p className="hint">and {plural(more, "wider fence")}</p>}
      <p className="lg-verdict-line">
        {!won ? "Which fence is tighter?" : c.winner === null ? "Equal fences, so these points stay free." : `${plural(c.cells.length, "point")}, worth ${c.worth}`}
      </p>
    </section>
  );
} // prettier-ignore

const CAPTION: Record<string, string> = {
  draw: "Every fence goes up at once",
  wash: "Each claim spreads over its side",
  flash: "Where claims overlap, the tighter fence wins",
  settle: "The land changes hands",
  boom: "Boom: 2 more on every point won there",
};
export function Caption({ live }: { live: LiveShow }) {
  const { part } = live.beat;
  const nobody = !live.claims.some((_, k) => live.r.claims[k].cells.length);
  const text = nobody ? "Nobody claimed any free land this round" : CAPTION[part];
  return text ? <p key={text} className="lg-caption" role="status">{text}</p> : null;
} // prettier-ignore

export interface Outcome {
  round: number;
  claimed: number;
  won: number;
  worth: number;
  contested: number;
  lost: number;
  flooded: number;
  boom: number;
}
function outcomeOf(r: Resolution, seat: number, round: number): Outcome | null {
  const c = r.claims.find((x) => x.seat === seat);
  if (!c) return null;
  // Points a teammate's tighter claim took still went to the team.
  const lost = c.cells.filter((i) => !r.taken.some((t) => t.cell === i && r.claims[t.by].group === c.group)).length;
  return { round, claimed: c.cells.length, won: c.won.length, worth: c.worth, contested: c.contested.length, lost, flooded: c.flooded, boom: c.boom }; // prettier-ignore
}

/** What the round brought one student, kept from the reveal so it can still be read afterwards. */
export function useOutcome(view: Common & { seat: number }, live: LiveShow | null): Outcome | null {
  const [kept, setKept] = useState<{ r: Resolution; outcome: Outcome | null }>();
  if (live && kept?.r !== live.r) setKept({ r: live.r, outcome: outcomeOf(live.r, view.seat, view.round) });
  return kept?.outcome?.round === view.round ? kept.outcome : null;
}
