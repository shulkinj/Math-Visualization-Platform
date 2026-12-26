import { useEffect, useRef, useState } from "react";
import { ExpressionInput } from "../../components/ExpressionInput";
import { Ambient, Avatar, FxStage, play, SoundButton, useFx } from "../../components/fx";
import { parseExpr } from "../../core/math/expr";
import type { PlayerScreenProps } from "../../multiplayer/game";
import { Proof } from "./Proof";
import type { Action } from "./rules";
import { Leaderboard, Teams } from "./Scores";
import { CatchUp, ChallengePanel, HowItWorks, MyStakes, PlayerIntro, Wager } from "./Twists";
import { Ask, Assembling, at, CardFace, Dealing, Double, Expression, questionFor, Reveal, signed } from "./ui";
import type { PlayerView } from "./views";
import "./styles.css";

type Props = PlayerScreenProps<PlayerView, Action>;

const matches = (xs: number[], letter: string) => xs.map((x) => `${letter} = ${signed(x)}`).join(" and ");
const XS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];

export default function PlayerScreen(props: Props) {
  const { view } = props;
  const [caughtUp, setCaughtUp] = useState(false);
  return (
    <FxStage calm={view.calm} className={`fe fe-player ${view.twists ? "fe-twisted" : ""}`}>
      <Ambient tint={view.round} count={12} />
      <header className="fe-top">
        <Avatar seat={view.me.seat} />
        <strong>
          {view.me.score} {view.me.score === 1 ? "point" : "points"}
        </strong>
        {view.me.team && <span className="tag">{view.me.team}</span>}
        <span className="hint">
          Round {view.round} of {view.rounds}
        </span>
        <Double view={view} />
        <span className="spacer" />
        {view.twists && <HowItWorks twists={view.twists} />}
        <SoundButton />
      </header>
      <div key={`${view.round}-${view.phase}`} className={`fe-main fe-in-${view.phase}`}>
        {view.catchUp && !caughtUp ? (
          <CatchUp missed={view.catchUp} onDone={() => setCaughtUp(true)} />
        ) : (
          <Phase {...props} />
        )}
      </div>
    </FxStage>
  );
}

function Phase(props: Props) {
  const { view } = props;
  if (view.stakes) return <MyStakes stakes={view.stakes} />;
  if (view.phase === "scores") return <MyScores view={view} />;
  if (view.end) return <End end={view.end} score={view.me.score} />;
  if (!view.playing)
    return (
      <div className="center-message">
        <h1>You're in!</h1>
        <p className="mp-lead">You'll start writing in the next round. Watch the board until then.</p>
      </div>
    );
  if (view.intro) return <PlayerIntro key={view.intro.id} intro={view.intro} />;
  if (view.phase === "show")
    return (
      <div className="fe-show">
        <Assembling text={view.prompt.text} />
        <p className="fe-headline">{questionFor(view)}</p>
      </div>
    );
  if (view.write) return <Write {...props} write={view.write} />;
  if (view.dealing) return <Dealing count={view.dealing} />;
  if (view.vote) return <Vote {...props} vote={view.vote} />;
  if (view.reveal)
    return (
      <>
        <LeftOut view={view} />
        <Reveal
          cards={view.reveal.cards}
          beats={view.reveal.beats}
          prompt={view.prompt.text}
          me={view.me.seat}
          truths={view.truths}
        />
      </>
    );
  if (view.proof) return <Proof prompt={view.prompt.text} variable={view.prompt.variable} cards={view.proof} />;
  return null;
}

// ---------- Writing ----------

function Write({ view, act, paused, write }: Props & { write: NonNullable<PlayerView["write"]> }) {
  const { round, prompt } = view;
  const [text, setText] = useState("");
  const parsed = parseExpr(text, { variable: prompt.variable });
  const { rejected, fake, triesLeft } = write;

  const seen = useRef({ n: rejected?.n ?? 0, fake, locked: write.locked });
  useEffect(() => {
    const now = { n: rejected?.n ?? 0, fake, locked: write.locked };
    if (now.n > seen.current.n) play("wrong");
    else if (now.locked && !seen.current.locked) play("stamp");
    else if (now.fake !== seen.current.fake) play("pop");
    seen.current = now;
  }, [rejected?.n, fake, write.locked]);

  const submit = () => {
    if (parsed.ok && !paused) act({ type: "submit", round, text });
  };
  const [done, of] = view.done;
  const thing = view.truths ? "disguise" : "fake";
  return (
    <div className="fe-write">
      <section className="fe-side">
        <p className="fe-headline">{questionFor(view)}</p>
        <Expression text={prompt.text} className="fe-prompt" />
        <ChallengePanel view={view} act={act} paused={paused} typed={text} />
        {write.hint && !write.done && <p className="fe-hint">💡 {write.hint}</p>}
        {rejected && !write.locked && (
          <div key={rejected.n} className="fe-rejected" role="alert">
            {view.truths ? (
              <>
                <Expression text={rejected.text} /> is <strong>not equal</strong> to the prompt. Check your
                algebra!{" "}
              </>
            ) : (
              <>
                <Expression text={rejected.text} /> is actually <strong>TRUE</strong>. Lie better!{" "}
              </>
            )}
            {triesLeft > 0 && `${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left.`}
          </div>
        )}
        {fake && (
          <div key={fake} className={`fe-sealed ${write.done ? "fe-locked-in" : ""}`} role="status">
            <span className="hint">Your {thing}</span>
            <Expression text={fake} className="fe-words" />
            {view.truths ? (
              <p>It's equal, and it looks different. Nice disguise!</p>
            ) : write.agree.length > 0 ? (
              <p>
                It matches the truth at {matches(write.agree, prompt.variable)}, and it's still a fake. Matching a few
                numbers proves nothing.
              </p>
            ) : (
              <p>It never matches the truth at a whole number from −5 to 5.</p>
            )}
            {write.done && <span className="fe-seal">LOCKED</span>}
          </div>
        )}
        {fake && !write.done && (
          <button className="primary mp-big fe-lock" disabled={paused} onClick={() => act({ type: "lock", round })}>
            Lock in this {thing}
          </button>
        )}
      </section>
      <section className="fe-side">
        {write.done ? (
          <div className="fe-waiting">
            {!fake && (
              <p className="fe-headline">
                {view.truths
                  ? "Out of tries! None of them were equal this time. You can still vote."
                  : "All your tries were true! You're too honest. You can still vote."}
              </p>
            )}
            <p>
              Waiting for the others: {done} of {of} are done.
            </p>
          </div>
        ) : (
          <ExpressionInput
            value={text}
            onChange={setText}
            onSubmit={submit}
            variable={prompt.variable}
            disabled={paused}
            label={`Your ${thing}`}
          >
            <button className="primary fe-submit" disabled={!parsed.ok || paused} onClick={submit}>
              {fake ? "Use this one instead" : `Check my ${thing}`}
            </button>
          </ExpressionInput>
        )}
      </section>
    </div>
  );
}

// ---------- Voting ----------

function LeftOut({ view }: { view: PlayerView }) {
  if (!view.omitted) return null;
  return (
    <p className="fe-left-out">
      There wasn't room for your {view.truths ? "disguise" : "fake"}, <Expression text={view.omitted} />. It didn't make
      the cut, so it scores nothing this round.
    </p>
  );
}

function Vote({ view, act, paused, vote }: Props & { vote: NonNullable<PlayerView["vote"]> }) {
  const { round, prompt } = view;
  const fx = useFx();
  const locked = vote.locked || paused;
  const [done, of] = view.done;
  return (
    <div className={`fe-vote ${view.truths ? "fe-glitchy" : ""}`}>
      <LeftOut view={view} />
      <Ask view={view} />
      <div className="fe-cards">
        {vote.cards.map((c, i) => {
          const chosen = vote.card === i;
          return (
            <button
              key={i}
              className={`fe-card ${chosen ? "fe-chosen" : ""} ${c.flag ? "fe-mine" : ""}`}
              style={at(0, i)}
              aria-pressed={chosen}
              disabled={locked || !!c.flag}
              onClick={(e) => {
                play("stamp");
                fx.burst(e.currentTarget, { count: 8, speed: 180 });
                act({ type: "vote", round, card: i });
              }}
            >
              <CardFace text={c.text} index={i} />
              {c.flag && <span className="fe-flag">{c.flag === "yours" ? "😉 yours" : "🤝 teammate's"}</span>}
              {chosen && <span className="fe-stamp">MY PICK</span>}
              {vote.tests.map((t) => (
                <span key={t.x} className="fe-value">
                  {prompt.variable} = {signed(t.x)} gives <b>{t.cards[i]}</b>
                </span>
              ))}
            </button>
          );
        })}
      </div>
      <div className="fe-tools">
        {vote.tests.map((t) => (
          <p key={t.x}>
            At {prompt.variable} = {signed(t.x)}, {prompt.text} is <b>{t.prompt}</b>.
          </p>
        ))}
        {vote.testsLeft > 0 && !vote.locked && (
          <div className="fe-tester" role="group" aria-label="Test a number">
            <span>
              Test a number ({vote.testsLeft} left).{" "}
              {view.truths ? "The imposter won't always match." : "One match isn't proof."}
            </span>
            <div>
              {XS.map((x) => (
                <button
                  key={x}
                  disabled={paused || vote.tests.some((t) => t.x === x)}
                  onClick={() => (play("tick"), act({ type: "test", round, x }))}
                >
                  {signed(x)}
                </button>
              ))}
            </div>
          </div>
        )}
        {vote.wager && <Wager view={view} act={act} paused={paused} />}
        {vote.locked ? (
          <p role="status">
            ✓ Vote locked. {done} of {of} are done.
          </p>
        ) : (
          <button
            className="primary mp-big"
            disabled={vote.card === null || paused}
            onClick={() => (play("thud"), act({ type: "lockVote", round }))}
          >
            {vote.card === null ? "Pick a card" : "Lock in my vote"}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- Scores ----------

function MyScores({ view }: { view: PlayerView }) {
  const { me, top, teams } = view.scores!;
  const rows = me && !top.some((r) => r.seat === me.seat) ? [...top, me] : top;
  return (
    <div className="fe-scores">
      <div>
        {me && (
          <p className="fe-headline">
            {me.gain > 0
              ? `+${me.gain} this round!`
              : me.gain < 0
                ? `Your bet cost ${-me.gain}.`
                : "No points this round."}{" "}
            You're in place {me.place}.
          </p>
        )}
        <Leaderboard rows={rows} show={6} me={view.me.seat} />
      </div>
      <Teams teams={teams} />
    </div>
  );
}

function End({ end, score }: { end: NonNullable<PlayerView["end"]>; score: number }) {
  return (
    <div className="center-message">
      <h1>
        Place {end.place} of {end.of}, with {score} {score === 1 ? "point" : "points"}
      </h1>
      <p className="mp-lead">
        You picked the right card {end.found} {end.found === 1 ? "time" : "times"} in {end.rounds}{" "}
        {end.rounds === 1 ? "round" : "rounds"}.
      </p>
      {end.best && (
        <div className="fe-sealed">
          <span className="hint">Your best fake</span>
          <Expression text={end.best.text} className="fe-words" />
          <p>
            It fooled {end.best.votes} {end.best.votes === 1 ? "person" : "people"}.
          </p>
        </div>
      )}
      <p className="hint">Look at the board to talk about the game.</p>
    </div>
  );
}
