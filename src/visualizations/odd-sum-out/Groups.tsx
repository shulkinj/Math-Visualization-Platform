import { Group } from "./Group";
import { isTimes, LAST, lastGroup, type Draft, type Sums } from "./logic";
import { S } from "./strings";

/** The whole puzzle: four groups, and the last one that their answers make. */
export function Groups({
  puzzle,
  facts,
  marks,
  onNumber,
  onSlot,
  disabled = false,
}: {
  puzzle: Sums;
  facts: readonly Draft[];
  marks: readonly ("right" | "wrong" | null)[];
  onNumber: (group: number, place: number) => void;
  onSlot: (group: number, slot: number) => void;
  /** All of it, or only the first four. */
  disabled?: boolean | "first four";
}) {
  return (
    <div className="os-board">
      {[...puzzle.groups, lastGroup(puzzle, facts)].map((numbers, g) => (
        <Group
          key={g}
          g={g}
          title={S.group(g)}
          numbers={numbers}
          draft={facts[g]}
          times={isTimes(puzzle, g)}
          mark={marks[g]}
          disabled={disabled === true || (disabled === "first four" && g < LAST)}
          onNumber={(place) => onNumber(g, place)}
          onSlot={(slot) => onSlot(g, slot)}
        />
      ))}
    </div>
  );
}
