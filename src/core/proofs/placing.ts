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

/** A card was dropped on a space. The card that was there goes where the new one came from. */
export function dropCard(placing: Placing, card: number, space: number): Placing {
  const from = placing.indexOf(card);
  return placing.map((c, i) => (i === space ? card : i === from ? placing[space] : c));
}

/** A card was dropped outside the proof, so it comes out. */
export const removeCard = (placing: Placing, card: number): Placing => placing.map((c) => (c === card ? null : c));
