/**
 * A basic word filter for anything students type. It catches the obvious cases, including "sh1t" and
 * "s h i t". It can't catch everything, which is why the teacher can also rename, kick and hold back text.
 */

/** Blocked anywhere, even inside a longer word. Only strings that don't turn up in ordinary words. */
const ANYWHERE = [
  "fuck",
  "shit",
  "bitch",
  "nigg",
  "faggot",
  "cunt",
  "whore",
  "slut",
  "penis",
  "vagina",
  "porn",
  "dildo",
  "asshole",
  "bastard",
  "wank",
  "hitler",
  "nazi",
  "retard",
  "jizz",
];

/** Blocked only as whole words, because they hide inside ordinary ones ("class", "Dickens", "grape"). */
const WHOLE = [
  "ass",
  "dick",
  "cock",
  "cum",
  "sex",
  "sexy",
  "rape",
  "fag",
  "tit",
  "tits",
  "boob",
  "boobs",
  "piss",
  "crap",
  "kkk",
  "damn",
  "pussy",
  "hoe",
  "anal",
  "poop",
  "kys",
  "stfu",
  "wtf",
];

const LOOKALIKES: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "8": "b",
  "@": "a",
  $: "s",
  "!": "i",
  "|": "i",
};

export function isClean(text: string): boolean {
  const plain = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[0134578@$!|]/g, (c) => LOOKALIKES[c]);
  const words = plain.split(/[^a-z]+/).filter(Boolean);
  // Single letters in a row ("s h i t") are read as one word.
  const spelled = plain.match(/\b[a-z](?:[^a-z]+[a-z]\b)+/g)?.map((s) => s.replace(/[^a-z]/g, "")) ?? [];
  const squeezed = (w: string) => w.replace(/(.)\1{2,}/g, "$1"); // "fuuuck"
  return ![...words, ...spelled].some(
    (w) => WHOLE.includes(w) || ANYWHERE.some((bad) => w.includes(bad) || squeezed(w).includes(bad)),
  );
}
