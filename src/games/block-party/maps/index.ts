/** The map library. Add one here, and the tests check it. */
import type { BoardMap } from "../board";
import { FOUR } from "./four";
import { TWO } from "./two";

export const MAPS: readonly BoardMap[] = [...TWO, ...FOUR];
export const mapsFor = (slots: 2 | 4): readonly BoardMap[] => (slots === 2 ? TWO : FOUR);
