import { hasEveryWord, TOPICS, type TopicName } from "../../core/topics";
import type { GameMeta } from "../../multiplayer/game";
import { listGames } from "../../multiplayer/registry";
import { SectionPage, type Card } from "../site/SectionPage";
import type { View } from "../site/view";
import { CodeForm } from "./CodeForm";
import { getGameThumbnail } from "./gameArt";

const minutes = (g: GameMeta) => `about ${g.estimatedMinutes} min`;

/** Both ways to play. A game that does both is in each. */
const GROUPS: {
  name: string;
  color: TopicName;
  has: (g: GameMeta) => boolean;
  card: (g: GameMeta) => Partial<Card> & { to: string };
}[] = [
  {
    name: "With your class",
    color: "Algebra",
    has: () => true,
    card: (g) => ({ to: `/host/${g.id}`, facts: [`${g.minPlayers}+ students`, minutes(g)], action: "Host" }),
  },
  {
    name: "On your own",
    color: "Arithmetic",
    has: (g) => !!g.solo,
    card: (g) => ({ to: `/solo/${g.id}`, facts: ["1 player, with bots", minutes(g)], action: "Play alone" }),
  },
];

const find = (search: string) =>
  listGames()
    .filter((g) => hasEveryWord([g.title, g.blurb, g.subject, g.topic], search))
    .map((g) => ({ ...g, topic: g.subject }));

const bands = ({ topic, search }: View) => {
  const games = find(search).filter((g) => !topic || g.subject === topic);
  return GROUPS.map(({ name, color, has, card }) => ({
    name,
    color,
    groups: TOPICS.map(({ name: subject }) => ({
      name: subject,
      cards: games
        .filter((g) => g.subject === subject && has(g))
        .map((g) => ({ title: g.title, text: g.blurb, thumbnail: getGameThumbnail(g.id), ...card(g) })),
    })).filter((g) => g.cards.length > 0),
  })).filter((b) => b.groups.length > 0);
};

/** `#/play`: join a class's game, or choose one to host or to play alone. */
export default function PlayPage() {
  return (
    <SectionPage
      section="play"
      title="Play"
      things="games"
      intro={
        <>
          <p className="hint section-intro">
            Good games are full of good questions. Play by yourself or with others, and see what you start to notice. No
            account needed.
          </p>
          <CodeForm heading="h2" className="join-box mp-touch" />
        </>
      }
      find={find}
      bands={bands}
    />
  );
}
