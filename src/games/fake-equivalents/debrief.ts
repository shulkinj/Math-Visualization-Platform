/** Looking back over the whole game, for the projector and the teacher's download. */
import { present, type FakeRecord, type RoundRecord, type State } from "./state";

export interface MuseumPiece {
  label: string;
  why: string;
  /** The mistake as an expression, and what it was meant to equal. */
  text: string;
  prompt: string;
  count: number;
}

export interface Debrief {
  topFake: { text: string; prompt: string; names: string[]; votes: number } | null;
  /** The disguise most people took for the imposter. */
  topDisguise: { text: string; prompt: string; names: string[]; votes: number } | null;
  mostFooled: { names: string[]; times: number } | null;
  museum: MuseumPiece[];
  /** The hardest prompt first. */
  prompts: { expression: string; answer: string; found: number; votes: number }[];
  questions: string[];
  history: RoundRecord[];
}

/** Rounds nobody voted in go last: they say nothing about how hard the prompt was. */
const rate = (p: { found: number; votes: number }) => (p.votes ? p.found / p.votes : 2);
const at = (x: number) => `x = ${x < 0 ? `−${-x}` : x}`;
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export function debriefOf(s: State): Debrief {
  const { history } = s;
  const all = history.flatMap((r) => r.fakes.map((f) => ({ ...f, r })));
  const best = all.reduce<(typeof all)[number] | null>((a, b) => (b.votes > (a?.votes ?? 0) ? b : a), null);

  const times = Math.max(0, ...present(s).map((p) => p.wasFooled));
  const mostFooled = times
    ? { names: present(s).flatMap((p) => (p.wasFooled === times ? [p.name] : [])), times }
    : null;

  const museum = new Map<string, MuseumPiece>();
  for (const { mistake, names, r } of all) {
    if (!mistake) continue;
    const key = `${r.round}:${mistake.expr}`;
    const piece = museum.get(key) ?? {
      label: mistake.label,
      why: mistake.why,
      text: mistake.expr,
      prompt: r.expression,
      count: 0,
    };
    piece.count += names.length;
    museum.set(key, piece);
  }
  const pieces = [...museum.values()].sort((a, b) => b.count - a.count);
  const disguises = history.flatMap((r) =>
    (r.truths?.cards ?? []).flatMap(({ text, names, votes }) =>
      names.length && votes ? [{ text, names, votes, prompt: r.expression }] : [],
    ),
  );
  const prompts = history
    .filter((r) => !r.truths)
    .map(({ expression, answer, found, votes }) => ({ expression, answer, found, votes }))
    .sort((a, b) => rate(a) - rate(b));

  return {
    topFake: best && { text: best.text, prompt: best.r.expression, names: best.names, votes: best.votes },
    topDisguise: disguises.reduce<Debrief["topDisguise"]>((a, b) => (b.votes > (a?.votes ?? 0) ? b : a), null),
    mostFooled,
    museum: pieces,
    prompts,
    questions: questions(history, best && { ...best, prompt: best.r.expression }, pieces, prompts),
    history,
  };
}

/** Questions about what really happened in this game, to put up one at a time. */
function questions(
  history: RoundRecord[],
  best: (FakeRecord & { prompt: string }) | null,
  museum: MuseumPiece[],
  prompts: Debrief["prompts"],
): string[] {
  const out: string[] = [];
  if (best) out.push(`“${best.text}” fooled ${people(best.votes)}. Why does it look equal to ${best.prompt}?`);

  const twins = history.flatMap((r) =>
    r.fakes.flatMap((a, i) =>
      r.fakes.slice(i + 1).flatMap((b) => {
        const x = a.text === b.text ? undefined : a.agree.find((n) => b.agree.includes(n));
        return x === undefined ? [] : [{ a: a.text, b: b.text, x, prompt: r.expression }];
      }),
    ),
  )[0];
  const sneaky = history
    .flatMap((r) => r.fakes.map((f) => ({ ...f, r })))
    .sort((a, b) => b.agree.length - a.agree.length)[0];
  if (twins)
    out.push(
      `“${twins.a}” and “${twins.b}” are both fake, but both match ${twins.prompt} at ${at(twins.x)}. What does that tell you about testing one number?`,
    );
  else if (sneaky?.agree.length)
    out.push(
      `“${sneaky.text}” matches ${sneaky.r.expression} at ${sneaky.agree.map(at).join(" and ")}, but it's a fake. How many numbers would you have to test to be sure?`,
    );

  const lie = history.findLast((r) => r.truths)?.truths?.lies[0];
  if (lie) out.push(`“${lie.was}” was true, but “${lie.text}” isn't. How could you tell without testing a number?`);

  const hard = prompts[0];
  if (hard && hard.votes && hard.found < hard.votes)
    out.push(
      `Only ${hard.found} of ${hard.votes} votes for ${hard.expression} went to the truth, ${hard.answer}. What made it hard to spot?`,
    );
  if (museum[0]) out.push(`“${museum[0].label}” is in our museum. How would you explain it to someone who does it?`);
  out.push("What's the quickest way to prove that a fake is fake?");
  return out;
}

// ---------- Downloads ----------

/** Quoted, with a guard against cells that a spreadsheet would run as a formula. */
const cell = (v: string | number) => {
  const text = String(v);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export function toCsv(history: RoundRecord[]): string {
  const rows: (string | number)[][] = [
    ["Round", "Expression", "Answer", "Votes", "Votes for the truth", "Fake", "Written by", "Fooled", "Mistake"],
  ];
  for (const r of history) {
    const start = [r.round, r.expression, r.answer, r.votes, r.found];
    for (const f of r.fakes) rows.push([...start, f.text, f.names.join(" + "), f.votes, f.mistake?.label ?? ""]);
    for (const h of r.house) rows.push([...start, h.text, "(the game)", h.votes, ""]);
    for (const c of r.truths?.cards ?? [])
      rows.push([...start, c.text, c.names.join(" + ") || "(the game)", c.votes, "True: accused by mistake"]);
    for (const l of r.truths?.lies ?? []) rows.push([...start, l.text, "(the game)", "", `The imposter: ${l.say}`]);
    if (!r.fakes.length && !r.house.length && !r.truths) rows.push([...start, "", "", 0, ""]);
  }
  // The mark at the start tells Excel it's UTF-8.
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
