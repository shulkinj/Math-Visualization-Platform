import { pick, shuffle } from "../core/math";
import { sameName, tidyName, type NameResult } from "../core/nickname";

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

/** Decide whether a student may use a name. `taken` holds the other names in the room. */
export function checkName(raw: unknown, mode: NameMode, taken: Iterable<string>): NameResult {
  const tidy = tidyName(raw);
  if (mode === "generated" && typeof raw === "string" && !(tidy.ok && isGenerated(tidy.name)))
    return { ok: false, why: "Pick one of the names on the list." };
  if (!tidy.ok) return tidy;
  for (const t of taken) if (sameName(t, tidy.name)) return { ok: false, why: "Someone already has that name." };
  return tidy;
}
