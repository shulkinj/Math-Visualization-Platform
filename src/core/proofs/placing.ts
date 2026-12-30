/** Which card is in each space of a proof, from the first. Null for an empty one. */
export type Placing = readonly (number | null)[];

export const emptyPlacing = (spaces: number): Placing => Array.from({ length: spaces }, () => null);
export const isFull = (placing: Placing): placing is readonly number[] => !placing.includes(null);

/**
 * A card was clicked. A placed one comes out and leaves its space empty, and any other goes into the first empty space.
 * So two cards can change places by clicking both out and then back in the other order.
 */
export function toggleCard(placing: Placing, card: number): Placing {
  const at = placing.indexOf(card);
  const space = at >= 0 ? at : placing.indexOf(null);
  return placing.map((c, i) => (i === space ? (at >= 0 ? null : card) : c));
}

/**
 * A card was dropped on a space. Two cards in the proof change places. A new one pushes the others along, towards the
 * nearest empty space, so nothing already placed is lost.
 */
export function dropCard(placing: Placing, card: number, space: number): Placing {
  const from = placing.indexOf(card);
  if (from < 0 && placing[space] !== null) {
    const empty = placing.flatMap((c, i) => (c === null ? [i] : []));
    // With no room, it takes that card's place.
    if (empty.length === 0) return placing.map((c, i) => (i === space ? card : c));
    const gap = empty.reduce((a, b) => (Math.abs(b - space) < Math.abs(a - space) ? b : a));
    const moved = placing.filter((_, i) => i !== gap);
    return [...moved.slice(0, space), card, ...moved.slice(space)];
  }
  return placing.map((c, i) => (i === space ? card : i === from ? placing[space] : c));
}

/** A card was dropped outside the proof, so it comes out. */
export const removeCard = (placing: Placing, card: number): Placing => placing.map((c) => (c === card ? null : c));
