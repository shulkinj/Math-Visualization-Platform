import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { MarkWords } from "../../components/site/MarkWords";
import { Thumbnail } from "../../components/thumbnail";
import { getThumbnail } from "../../core/registry";
import type { Mark } from "../../core/nextSteps";
import type { VisualizationMeta } from "../../core/types";
import { useReplay } from "../../components/site/replay";
import { openUnits, rememberOpen, unitButton, type Subject, type Unit } from "./subjects";

interface Props {
  subject: Subject;
  /** Its units that have something in this section. */
  units: readonly Unit[];
  /** The unit just chosen, which opens too. */
  chosen?: Unit;
  linkTo: (m: VisualizationMeta) => string;
  cards: (unit: Unit) => ReactNode;
  /** A signed-in student's own, by activity. */
  marks: ReadonlyMap<string, Mark> | null;
}

/** A subject's units, each a row that opens to show its cards. Opening one never closes another. */
export function Units({ subject, units, chosen, linkTo, cards, marks }: Props) {
  const [open, setOpen] = useState(() => {
    const before = openUnits(subject);
    const now = chosen && !before.includes(chosen.name) ? [...before, chosen.name] : before;
    rememberOpen(subject, now);
    return now;
  });
  const change = (next: readonly string[]) => {
    rememberOpen(subject, next);
    setOpen(next);
  };
  const names = units.map((u) => u.name);
  const allOpen = names.every((n) => open.includes(n));

  return (
    <>
      {units.length > 1 && (
        <button
          className="units-all"
          onClick={() => change(allOpen ? open.filter((n) => !names.includes(n)) : [...new Set([...open, ...names])])}
        >
          {allOpen ? "Close all" : "Open all"}
        </button>
      )}
      {units.map((u) => (
        <UnitRow
          key={u.name}
          unit={u}
          open={open.includes(u.name)}
          onToggle={() => change(open.includes(u.name) ? open.filter((n) => n !== u.name) : [...open, u.name])}
          linkTo={linkTo}
          marks={marks}
        >
          {cards(u)}
        </UnitRow>
      ))}
    </>
  );
}

interface RowProps {
  unit: Unit;
  open: boolean;
  onToggle: () => void;
  linkTo: Props["linkTo"];
  marks: Props["marks"];
  children: ReactNode;
}

/** The W3C's accordion pattern: the button is the only thing in the heading, and the links are outside it. */
function UnitRow({ unit, open, onToggle, linkTo, marks, children }: RowProps) {
  const panel = useId();
  return (
    <div className="unit">
      <div className="unit-row">
        <h2>
          <button id={unitButton(unit)} aria-expanded={open} aria-controls={panel} onClick={onToggle}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M7 4l6 6-6 6" />
            </svg>
            <span className="unit-name">{unit.name}</span>
            <span className="unit-count">
              {unit.items.length}
              <span className="for-readers">{unit.items.length === 1 ? " activity" : " activities"}</span>
            </span>
          </button>
        </h2>
        {!open && (
          <ol className="unit-links" aria-label={`Activities in ${unit.name}`}>
            {unit.items.map((m) => (
              <li key={m.id}>
                <SmallLink to={linkTo(m)} m={m} mark={marks?.get(m.id)} />
              </li>
            ))}
          </ol>
        )}
      </div>
      {/* A closed unit's cards aren't drawn at all. */}
      <div id={panel} className="unit-panel" hidden={!open}>
        {open && children}
      </div>
    </div>
  );
}

/** An activity in a closed unit: its name, with a small picture that moves only under the mouse or the keyboard. */
function SmallLink({ to, m, mark }: { to: string; m: VisualizationMeta; mark?: Mark }) {
  const [plays, replay] = useReplay();
  const picture = getThumbnail(m.id);
  return (
    <Link className="unit-link" to={to} onMouseEnter={replay} onFocus={replay}>
      <span className="unit-picture">{picture && <Thumbnail thumbnail={picture} replay={plays} small />}</span>
      {m.title}
      {mark && <MarkWords mark={mark} />}
    </Link>
  );
}
