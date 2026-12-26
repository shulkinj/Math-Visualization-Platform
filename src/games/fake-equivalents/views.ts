/**
 * Who sees what. Everything a screen gets is built here, and only from what that screen may know now:
 * - while writing, a player's own words and nobody else's, and the projector only says who has finished;
 * - while voting, each card's words and whether it's yours or a teammate's. Not which is real, which is the
 *   game's own, who wrote it, how many votes it has, or what mistake it shows;
 * - in the reveal, only the beats so far.
 * A constraint card, a match-point target and a bet are their owner's alone. The projector gets only how many cards and
 * targets there are. Bets come out in the reveal's last beat.
 */
import { evaluate, mustParse, qText } from "../../core/math/expr";
import { HINTS, type Category } from "./bank";
import type { CardId } from "./challenges";
import { debriefOf, type Debrief } from "./debrief";
import { buildRevealBeats, lastBeat, type Beat, type Who } from "./reveal";
import { activeIn, type MechanicId } from "./schedule";
import { stakesAhead } from "./settle";
import {
  doneVoting,
  doneWriting,
  flagFor,
  inRound,
  isDouble,
  isTruths,
  missedBy,
  planOf,
  playerOf,
  podOf,
  present,
  promptOf,
  type Phase,
  type Player,
  type Pod,
  type State,
} from "./state";

export interface CardView {
  text: string;
}

export interface TestResult {
  x: number;
  prompt: string;
  cards: string[];
}

export interface ScoreRow extends Who {
  score: number;
  gain: number;
  place: number;
  /** Their place before this round. */
  was: number;
  /** Rounds in a row with someone fooled, once it's worth a flame. */
  flame: number;
  team?: string;
  bot?: true;
}

export interface TeamRow {
  team: string;
  score: number;
  gain: number;
}

export interface TopFake {
  text: string;
  names: string[];
  votes: number;
}

interface Common {
  phase: Phase;
  round: number;
  rounds: number;
  double: boolean;
  calm: boolean;
  prompt: { text: string; variable: string };
  /** The longest this phase can last, for drawing the time left. */
  limitMs: number;
  /** Players who have finished this phase, out of how many. */
  done: [number, number];
  /** Two Truths and a Lie: write something true, then find the one that isn't. */
  truths?: true;
  /** The twists that are on this round. */
  twists?: MechanicId[];
  /** The twist being explained, and which of how many. */
  intro?: { id: MechanicId; n: number; of: number };
}

/** Before a last round played for chips. */
export interface Stakes {
  top: ScoreRow[];
  /** The most one player could gain in it. */
  most: number;
  /** Chips the whole class could bet. */
  chips: number;
}

export interface ProofCard {
  text: string;
  real: boolean;
}

export interface PlayerView extends Common {
  me: Who & { score: number; team?: string };
  /** False for someone who arrived during this round. */
  playing: boolean;
  write?: {
    triesLeft: number;
    rejected: { n: number; text: string } | null;
    fake: string | null;
    agree: number[];
    done: boolean;
    locked: boolean;
    hint?: string;
    challenge?: { k: "match"; x0: number; hit: boolean } | { k: "card"; card: CardId; canSwap: boolean };
  };
  /** How many cards are being dealt. */
  dealing?: number;
  vote?: {
    cards: (CardView & { flag?: "yours" | "teammate" })[];
    card: number | null;
    locked: boolean;
    testsLeft: number;
    tests: TestResult[];
    wager?: { chips: number; max: number };
  };
  stakes?: Stakes & { me: ScoreRow | null };
  /** Twists the class already knows and this late arrival doesn't. */
  catchUp?: MechanicId[];
  /** This player's fake, if there was no room for it. */
  omitted?: string;
  reveal?: { cards: CardView[]; beats: Beat[]; myVote: number | null };
  proof?: ProofCard[];
  scores?: { me: ScoreRow | null; top: ScoreRow[]; teams: TeamRow[] };
  end?: { place: number; of: number; found: number; rounds: number; best: { text: string; votes: number } | null };
}

export interface Tile extends Who {
  here: boolean;
  bot?: true;
  team?: string;
  status: "thinking" | "locked" | "out";
  triesLeft: number;
  /** Goes up each time a fake of theirs turns out to be true. */
  rejected: number;
}

export interface HostPod {
  names: Who[];
  dealing: number;
  cards: CardView[];
  /** Locked votes, out of how many voters. Never which card. */
  votes: [number, number];
  beats: Beat[];
}

export interface HostView extends Common {
  tiles: Tile[];
  /** Arrived during this round. */
  nextRound: string[];
  category: Category | null;
  pods?: HostPod[];
  /** More beats to come in at least one pod. */
  moreBeats?: boolean;
  /** How many private challenges are out. Never whose. */
  inPlay?: { cards: number; targets: number };
  stakes?: Stakes;
  proof?: ProofCard[][];
  scores?: { rows: ScoreRow[]; teams: TeamRow[]; topFakes: TopFake[] };
  debrief?: Debrief;
}

const who = ({ seat, name }: Player): Who => ({ seat, name });
const team = (p: Player) => (p.teamId !== undefined ? { team: p.teamId } : {});

const hintFor = (c: Category | null) => (c ? HINTS[c] : "Where would someone in a hurry slip up?");

const REVEALED: Phase[] = ["proof", "scores", "debrief", "over"];

function common(s: State): Common {
  const prompt = promptOf(s);
  const active = inRound(s).filter((p) => p.here);
  const plan = planOf(s);
  const twists = activeIn(plan);
  const finished = s.phase === "write" ? doneWriting : s.phase === "vote" ? doneVoting : () => false;
  return {
    phase: s.phase,
    round: s.round,
    rounds: s.settings.rounds,
    double: isDouble(s),
    calm: s.calm,
    prompt: { text: prompt.expression, variable: prompt.variable },
    limitMs: s.phase === "vote" ? s.settings.voteMs : s.settings.writeMs,
    done: [active.filter((p) => finished(s, p.id)).length, active.length],
    ...(isTruths(s) && { truths: true }),
    ...(twists.length && { twists }),
    ...(s.phase === "intro" && { intro: { id: plan.intros[s.beat], n: s.beat + 1, of: plan.intros.length } }),
  };
}

/** Best first. Equal scores share a place. */
export function scoreRows(s: State): ScoreRow[] {
  const place = (score: (p: Player) => number) => {
    const all = present(s).map(score);
    return (p: Player) => 1 + all.filter((n) => n > score(p)).length;
  };
  const before = (p: Player) => p.score - (s.gains[p.id] ?? 0);
  const [now, was] = [place((p) => p.score), place(before)];
  return present(s)
    .map((p) => ({
      ...who(p),
      ...team(p),
      ...(p.bot && { bot: true as const }),
      score: p.score,
      gain: s.gains[p.id] ?? 0,
      place: now(p),
      was: was(p),
      flame: p.streak >= 3 ? p.streak : 0,
    }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat);
}

/** A team's score is the sum of its players' scores. */
export function teamRows(s: State): TeamRow[] {
  const rows = new Map<string, TeamRow>();
  for (const p of present(s)) {
    if (p.teamId === undefined) continue;
    const row = rows.get(p.teamId) ?? { team: p.teamId, score: 0, gain: 0 };
    row.score += p.score;
    row.gain += s.gains[p.id] ?? 0;
    rows.set(p.teamId, row);
  }
  return [...rows.values()].sort((a, b) => b.score - a.score || a.team.localeCompare(b.team));
}

/** The fakes that fooled the most people this round. Ties share the crown. */
function topFakes(s: State): TopFake[] {
  const last = s.history.at(-1);
  const fakes = last?.truths?.cards.filter((c) => c.names.length) ?? last?.fakes ?? [];
  const most = Math.max(1, ...fakes.map((f) => f.votes));
  return fakes.filter((f) => f.votes === most).map(({ text, names, votes }) => ({ text, names, votes }));
}

const texts = (pod: Pod): CardView[] => pod.cards.map(({ text }) => ({ text }));
const proofOf = (pod: Pod): ProofCard[] =>
  pod.cards.map(({ text, kind }) => ({ text, real: kind === "real" || kind === "true" }));

function stakesOf(s: State): Stakes {
  const { most, chips } = stakesAhead(s, s.round + 1);
  return { top: scoreRows(s).slice(0, 6), most, chips };
}

export function viewForPlayer(s: State, id: string): PlayerView {
  const p = playerOf(s, id)!;
  const entry = s.entries[id];
  const view: PlayerView = { ...common(s), me: { ...who(p), score: p.score, ...team(p) }, playing: !!entry };
  const missed = missedBy(s, p);
  if (missed.length && !["debrief", "over"].includes(s.phase)) view.catchUp = missed;
  if (s.phase === "write" && entry) {
    const { challenge, hit, ...rest } = entry;
    view.write = {
      ...rest,
      done: doneWriting(s, id),
      ...(s.settings.hints && !isTruths(s) && { hint: hintFor(promptOf(s).category) }),
      ...(challenge?.k === "match" && { challenge: { ...challenge, hit: entry.fake !== null && !!hit } }),
      ...(challenge?.k === "card" && { challenge: { ...challenge, canSwap: !p.swapped } }),
    };
  }
  if (s.phase === "stakes") view.stakes = { ...stakesOf(s), me: scoreRows(s).find((r) => r.seat === p.seat) ?? null };
  const pod = podOf(s, id);
  const ballot = s.ballots[id];
  if (pod && ballot) {
    const omitted = pod.omitted.find((o) => o.authors.includes(id));
    if (omitted && ["build", "vote", "reveal"].includes(s.phase)) view.omitted = s.entries[id].fake ?? omitted.text;
    if (s.phase === "build") view.dealing = pod.cards.length;
    if (s.phase === "vote") {
      const read = (text: string) => mustParse(text, view.prompt.variable);
      view.vote = {
        cards: pod.cards.map((c) => {
          const flag = flagFor(s, id, c);
          return { text: c.text, ...(flag && { flag }) };
        }),
        card: ballot.card,
        locked: ballot.locked,
        testsLeft: s.settings.tests - ballot.tests.length,
        tests: ballot.tests.map((x) => ({
          x,
          prompt: qText(evaluate(read(view.prompt.text), x)),
          cards: pod.cards.map((c) => qText(evaluate(read(c.text), x))),
        })),
        ...(ballot.wager !== undefined && { wager: { chips: ballot.wager, max: s.settings.maxWager } }),
      };
    }
    if (s.phase === "reveal")
      view.reveal = {
        cards: texts(pod),
        beats: buildRevealBeats(s, s.pods.indexOf(pod)).slice(0, s.beat + 1),
        myVote: ballot.card,
      };
    if (s.phase === "proof") view.proof = proofOf(pod);
  }
  if (s.phase === "scores") {
    const rows = scoreRows(s);
    view.scores = { me: rows.find((r) => r.seat === p.seat) ?? null, top: rows.slice(0, 5), teams: teamRows(s) };
  }
  if (s.phase === "debrief" || s.phase === "over") {
    const rows = scoreRows(s);
    view.end = {
      place: rows.find((r) => r.seat === p.seat)?.place ?? rows.length,
      of: rows.length,
      found: p.found,
      rounds: s.history.length,
      best: p.best,
    };
  }
  return view;
}

export function viewForHost(s: State): HostView {
  const view: HostView = {
    ...common(s),
    category: promptOf(s).category,
    nextRound: present(s).flatMap((p) => (s.entries[p.id] ? [] : [p.name])),
    tiles: inRound(s).map((p) => {
      const e = s.entries[p.id];
      return {
        ...who(p),
        ...team(p),
        ...(p.bot && { bot: true as const }),
        here: p.here,
        status: e.locked ? "locked" : e.triesLeft === 0 ? "out" : "thinking",
        triesLeft: e.triesLeft,
        rejected: e.rejected?.n ?? 0,
      };
    }),
  };
  const dealt = inRound(s).flatMap((p) => s.entries[p.id].challenge?.k ?? []);
  if (dealt.length && ["write", "build", "vote"].includes(s.phase)) {
    const targets = dealt.filter((k) => k === "match").length;
    view.inPlay = { cards: dealt.length - targets, targets };
  }
  if (s.phase === "stakes") view.stakes = stakesOf(s);
  if (["build", "vote", "reveal"].includes(s.phase)) {
    view.pods = s.pods.map((pod, i) => {
      const voters = pod.players.filter((id) => playerOf(s, id)?.here);
      return {
        names: pod.players.flatMap((id) => playerOf(s, id) ?? []).map(who),
        dealing: pod.cards.length,
        cards: s.phase === "build" ? [] : texts(pod),
        votes: [voters.filter((id) => doneVoting(s, id)).length, voters.length],
        beats: s.phase === "reveal" ? buildRevealBeats(s, i).slice(0, s.beat + 1) : [],
      };
    });
    if (s.phase === "reveal") view.moreBeats = s.beat < lastBeat(s);
  }
  if (REVEALED.includes(s.phase)) {
    if (s.phase === "proof") view.proof = s.pods.map(proofOf);
    view.scores = { rows: scoreRows(s), teams: teamRows(s), topFakes: topFakes(s) };
    if (s.phase === "debrief" || s.phase === "over") view.debrief = debriefOf(s);
  }
  return view;
}
