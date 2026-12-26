import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Ambient, Avatar, flyFrom, FxStage, play, SoundButton, useFx } from "../../components/fx";
import type { HostScreenProps } from "../../multiplayer/game";
import { DebriefScreen } from "./DebriefScreen";
import { Proof } from "./Proof";
import type { Choice } from "./rules";
import { FakeOfTheRound, Leaderboard, Teams } from "./Scores";
import { NewTwist, StakesBoard } from "./Twists";
import { Ask, Assembling, at, CardFace, Dealing, Double, Expression, questionFor, Reveal, Rings } from "./ui";
import type { HostPod, HostView, Tile } from "./views";
import "./styles.css";

type Props = HostScreenProps<HostView>;

function nextLabel(v: HostView): string {
  switch (v.phase) {
    case "intro":
      return v.intro!.n < v.intro!.of ? "Next twist" : "Got it, play";
    case "stakes":
      return "Start the final";
    case "show":
      return "Start writing";
    case "write":
      return "Stop writing";
    case "build":
      return "Show the cards";
    case "vote":
      return "Stop voting";
    case "reveal":
      return v.moreBeats ? "Next card" : "See the proof";
    case "proof":
      return "Scores";
    case "scores":
      return v.round < v.rounds ? "Next round" : "Look back";
    default:
      return "Finish";
  }
}

/** The projector. It gets only what everyone in the room may know. */
export default function HostScreen({ view, choose, remaining }: Props) {
  const send = (c: Choice) => choose?.(c);
  return (
    <FxStage calm={view.calm} className={`fe fe-host ${view.phase === "stakes" ? "fe-tense" : ""}`}>
      <Ambient tint={view.round} />
      <div className="fe-lights" aria-hidden="true" />
      <header className="fe-top">
        <strong>
          Round {view.round} of {view.rounds}
        </strong>
        <Double view={view} />
        <span className="spacer" />
        <SoundButton />
        {choose && (
          <>
            <button aria-pressed={view.calm} onClick={() => send({ type: "calm", on: !view.calm })}>
              Calm mode
            </button>
            <button className="primary fe-next" onClick={() => send({ type: "next" })}>
              {nextLabel(view)}
            </button>
          </>
        )}
      </header>
      <main key={`${view.round}-${view.phase}`} className={`fe-main fe-in-${view.phase}`}>
        <Phase view={view} remaining={remaining} />
      </main>
    </FxStage>
  );
}

function Phase({ view, remaining }: Pick<Props, "view" | "remaining">) {
  switch (view.phase) {
    case "intro":
      return <NewTwist key={view.intro!.id} intro={view.intro!} />;
    case "stakes":
      return <StakesBoard stakes={view.stakes!} />;
    case "show":
      return (
        <div className="fe-show">
          <Double view={view} />
          <Assembling text={view.prompt.text} />
          <p className="fe-headline">{questionFor(view)}</p>
        </div>
      );
    case "write":
      return <Writing view={view} remaining={remaining} />;
    case "build":
    case "vote":
    case "reveal":
      return <Groups view={view} remaining={remaining} />;
    case "proof":
      return <ProofGroups view={view} />;
    case "scores":
      return (
        <div className="fe-scores">
          <Leaderboard rows={view.scores!.rows} show={11} />
          <aside>
            <FakeOfTheRound fakes={view.scores!.topFakes} truths={view.truths} />
            <Teams teams={view.scores!.teams} />
          </aside>
        </div>
      );
    case "debrief":
    case "over":
      return <DebriefScreen debrief={view.debrief!} scores={view.scores!} />;
  }
}

// ---------- Writing ----------

function Writing({ view, remaining }: Pick<Props, "view" | "remaining">) {
  const { tiles } = view;
  // One ring up to 22 players, then two.
  const outer = tiles.length > 22 ? Math.ceil(tiles.length * 0.58) : tiles.length;
  return (
    <div className={`fe-writing ${tiles.length > 14 ? "fe-crowd" : ""}`}>
      <div className="fe-center">
        <Expression text={view.prompt.text} className="fe-prompt" />
        <p>{questionFor(view)}</p>
        <Rings done={view.done} limitMs={view.limitMs} remaining={remaining} />
        <InPlay view={view} />
        {view.nextRound.length > 0 && <p className="hint">Next round: {view.nextRound.join(", ")}</p>}
      </div>
      {view.inPlay && <i className="fe-deck" aria-hidden="true" />}
      {tiles.map((t, i) => {
        const inner = i >= outer;
        const [n, of, size] = inner ? [i - outer + 0.5, tiles.length - outer, 0.7] : [i, outer, 1];
        const a = (n / of) * 2 * Math.PI - Math.PI / 2;
        return (
          <WriterTile
            key={t.seat}
            tile={t}
            dealt={!!view.inPlay}
            truths={view.truths}
            style={{ left: `${50 + 43.5 * size * Math.cos(a)}%`, top: `${50 + 42 * size * Math.sin(a)}%` }}
          />
        );
      })}
    </div>
  );
}

function WriterTile({
  tile: t,
  dealt,
  truths,
  style,
}: {
  tile: Tile;
  dealt: boolean;
  truths?: true;
  style: CSSProperties;
}) {
  const was = useRef({ status: t.status, rejected: t.rejected });
  useEffect(() => {
    if (t.rejected > was.current.rejected) play("wrong");
    if (t.status === "locked" && was.current.status !== "locked") play("stamp");
    was.current = { status: t.status, rejected: t.rejected };
  }, [t.status, t.rejected]);
  return (
    <div className={`fe-tile fe-${t.status} ${t.here ? "" : "fe-away"}`} style={style}>
      {/* A new key plays the shake again for each fake that turned out true. */}
      <div key={t.rejected} className={t.rejected ? "fe-shake" : ""}>
        <div className="fe-tile-top">
          <Avatar seat={t.seat} />
          {t.status === "thinking" && (
            <span className="fe-pencil" style={at(0, t.seat)} aria-label="thinking">
              ✏️
            </span>
          )}
          {t.status === "locked" && <span className="fe-ink">LOCKED</span>}
          {t.status === "out" && <span className="hint">out of tries</span>}
        </div>
        <div className="fe-tile-name">{t.name}</div>
        <div className="fe-pips" aria-label={`${t.triesLeft} tries left`}>
          {[0, 1, 2].map((i) => (
            <i key={i} className={i < t.triesLeft ? "" : "fe-spent"} />
          ))}
        </div>
        {t.rejected > 0 && <span className="fe-was-true">{truths ? "not equal!" : "that was TRUE!"}</span>}
        {/* The same back for everyone, so nobody can tell a card from a target. */}
        {dealt && <DealtCard seat={t.seat} />}
      </div>
    </div>
  );
}

/** A face-down card that flies here from the deck in the middle. */
function DealtCard({ seat }: { seat: number }) {
  const card = useRef<HTMLElement>(null);
  const { calm } = useFx();
  useLayoutEffect(() => {
    const deck = card.current?.closest(".fe-writing")?.querySelector(".fe-deck")?.getBoundingClientRect();
    if (calm || !deck || !card.current) return;
    const delay = 250 + seat * 70;
    const flight = flyFrom(card.current, deck, { delay, lift: 30 });
    const sound = setTimeout(() => play("whoosh"), delay);
    return () => {
      flight.cancel();
      clearTimeout(sound);
    };
  }, [calm, seat]);
  return <i ref={card} className="fe-dealt" aria-hidden="true" />;
}

const count = (n: number, what: string) => (n ? [`${n} ${what}${n === 1 ? "" : "s"}`] : []);
function InPlay({ view: { inPlay } }: { view: HostView }) {
  if (!inPlay) return null;
  return (
    <p className="fe-in-play">
      {[...count(inPlay.cards, "card"), ...count(inPlay.targets, "secret target")].join(" and ")} in play
    </p>
  );
}

// ---------- Voting groups ----------

/** How long the projector stays on each group while they vote. */
const CYCLE_MS = 9000;
const REPLAY_MS = 4500;

function Tabs({
  count,
  value,
  onPick,
  names,
}: {
  count: number;
  value: number;
  onPick: (i: number) => void;
  names?: string;
}) {
  if (count < 2) return null;
  return (
    <nav className="fe-tabs" aria-label="Voting groups">
      {Array.from({ length: count }, (_, i) => (
        <button key={i} aria-pressed={i === value} onClick={() => onPick(i)}>
          Group {i + 1}
        </button>
      ))}
      {names && <span className="hint">{names}</span>}
    </nav>
  );
}

function Groups({ view, remaining }: Pick<Props, "view" | "remaining">) {
  const pods = view.pods!;
  // Each round starts with a different group.
  const [group, setGroup] = useState((view.round - 1) % pods.length || 0);
  const [picked, setPicked] = useState(false);
  /** After everyone has seen the reveal, the projector can play another group's again. */
  const [replay, setReplay] = useState<number | null>(null);
  const pod: HostPod | undefined = pods[group];
  const voting = view.phase === "vote";
  const count = pods.length;

  useEffect(() => {
    if (!voting || picked || count < 2) return;
    const t = setInterval(() => setGroup((g) => (g + 1) % count), CYCLE_MS);
    return () => clearInterval(t);
  }, [voting, picked, count]);
  const beats = pod?.beats.length ?? 0;
  useEffect(() => {
    if (replay === null || replay >= beats - 1) return;
    const t = setTimeout(() => setReplay(replay + 1), REPLAY_MS);
    return () => clearTimeout(t);
  }, [replay, beats]);

  if (!pod) return <p className="center-message">Nobody is here to vote.</p>;
  const canReplay = view.phase === "reveal" && !view.moreBeats && count > 1;
  const pick = (i: number) => {
    setGroup(i);
    setPicked(true);
    setReplay(canReplay ? 0 : null);
  };
  const following = (group + 1) % count;
  return (
    <div className="fe-group">
      <Tabs count={count} value={group} onPick={pick} names={pod.names.map((n) => n.name).join(", ")} />
      {view.phase === "build" && <Dealing count={pod.dealing} />}
      {voting && (
        <>
          <Ask view={view} />
          <InPlay view={view} />
          <ol className={`fe-cards ${view.truths ? "fe-glitchy" : ""}`} key={group}>
            {pod.cards.map((c, i) => (
              <li key={i} className="fe-card" style={at(0, i)}>
                <CardFace text={c.text} index={i} />
              </li>
            ))}
          </ol>
          <div className="fe-ballots">
            <Rings done={view.done} limitMs={view.limitMs} remaining={remaining} />
            <VotePips votes={pod.votes} />
          </div>
        </>
      )}
      {view.phase === "reveal" && (
        <>
          <Reveal
            key={`${group}-${replay !== null}`}
            cards={pod.cards}
            prompt={view.prompt.text}
            beats={replay === null ? pod.beats : pod.beats.slice(0, replay + 1)}
            truths={view.truths}
          />
          {canReplay && (
            <button className="fe-replay" onClick={() => pick(following)}>
              Play group {following + 1}'s reveal
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** One pip for each locked vote in the group. It never says whose, or for which card. */
function VotePips({ votes: [n, of] }: { votes: [number, number] }) {
  useEffect(() => {
    if (n) play("pop", n - 1);
  }, [n]);
  return (
    <div className="fe-votes" role="img" aria-label={`${n} of ${of} votes are in`}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < n ? "fe-in" : ""} />
      ))}
      <span>
        {n} of {of} votes in
      </span>
    </div>
  );
}

function ProofGroups({ view }: { view: HostView }) {
  const proofs = view.proof!;
  const [group, setGroup] = useState((view.round - 1) % proofs.length || 0);
  if (!proofs[group]) return null;
  return (
    <div className="fe-group">
      <Tabs count={proofs.length} value={group} onPick={setGroup} />
      <Proof key={group} prompt={view.prompt.text} variable={view.prompt.variable} cards={proofs[group]} />
    </div>
  );
}
