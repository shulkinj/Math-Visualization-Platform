import { pick, shuffle } from "../core/math";
import { NAME_LENGTH } from "./protocol";
import { isClean } from "./wordFilter";

export type NameMode = "generated" | "custom";

// Kept short, so "Adjective Animal" always fits in 16 characters. Kind or neutral words only.
const ADJECTIVES =
  "Amber Brave Breezy Bright Bold Calm Cheery Clever Cosmic Cozy Crimson Curious Daring Eager Epic Fancy Fearless Gentle Gleaming Golden Happy Honest Jazzy Jolly Kind Lively Lucky Lunar Mellow Merry Mighty Nimble Noble Peppy Plucky Polite Quick Quiet Rapid Royal Silver Snappy Snowy Solar Speedy Starry Sunny Swift Tidy Vivid Witty Zippy"
    .split(" ")
    .filter((w) => w.length <= 8);
const ANIMALS =
  "Badger Bear Beaver Bison Camel Cheetah Cobra Condor Coyote Crane Dolphin Dragon Eagle Falcon Ferret Finch Fox Gazelle Gecko Giraffe Hawk Hedgehog Heron Ibex Iguana Jaguar Kiwi Koala Lemur Leopard Lion Llama Lynx Marmot Meerkat Moose Narwhal Newt Ocelot Octopus Orca Osprey Otter Owl Panda Panther Parrot Penguin Puffin Quail Rabbit Raven Seal Shark Sparrow Stork Swan Tiger Toucan Turtle Walrus Wolf Wombat Yak Zebra"
    .split(" ")
    .filter((w) => w.length <= 7);

export const generateName = (random: () => number): string => `${pick(random, ADJECTIVES)} ${pick(random, ANIMALS)}`;

/** Names for bots, all different, that nobody could take for a person: "Otter Bot". */
export function botNames(random: () => number, count: number): string[] {
  return shuffle(random, ANIMALS)
    .slice(0, count)
    .map((a) => `${a} Bot`);
}

/** Different names to choose from. */
export function nameChoices(random: () => number, count: number): string[] {
  const out = new Set<string>();
  while (out.size < count) out.add(generateName(random));
  return [...out];
}

const isGenerated = (name: string) => {
  const [a, b, ...rest] = name.split(" ");
  return rest.length === 0 && ADJECTIVES.includes(a) && ANIMALS.includes(b);
};

export type NameResult = { ok: true; name: string } | { ok: false; why: string };

/** Decide whether a student may use a name. `taken` holds the other names in the room. */
export function checkName(raw: unknown, mode: NameMode, taken: Iterable<string>): NameResult {
  if (typeof raw !== "string") return { ok: false, why: "Pick a name first." };
  const name = raw.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (mode === "generated" && !isGenerated(name)) return { ok: false, why: "Pick one of the names on the list." };
  if (name.length < NAME_LENGTH.min || name.length > NAME_LENGTH.max)
    return { ok: false, why: `Names are ${NAME_LENGTH.min} to ${NAME_LENGTH.max} characters long.` };
  if (!/^[\p{L}\p{M}\p{N} .'&-]+$/u.test(name)) return { ok: false, why: "Use only letters, numbers, spaces and &." };
  if (!isClean(name)) return { ok: false, why: "Please choose a different name." };
  const same = name.toLowerCase();
  for (const t of taken) if (t.toLowerCase() === same) return { ok: false, why: "Someone already has that name." };
  return { ok: true, name };
}
