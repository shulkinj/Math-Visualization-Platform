import { hasEveryWord } from "../../core/topics";
import type { GameMeta } from "../../multiplayer/game";
import { GENRES, type GenreName } from "../../multiplayer/genres";
import { listGames } from "../../multiplayer/registry";
import type { Card } from "../../components/site/CardLink";
import { SectionPage } from "../site/SectionPage";
import type { View } from "../site/view";
import { CodeForm } from "./CodeForm";
import { getGameThumbnail } from "./gameArt";

const isIn = (g: GameMeta, genre: string) => g.genres.includes(genre as GenreName);
const filters = GENRES.filter(({ name }) => listGames().some((g) => isIn(g, name)));

/** The math isn't a filter here, but searching for "algebra" or "linear functions" finds it. */
const find = (search: string) =>
  listGames().filter((g) => hasEveryWord([g.title, g.blurb, ...g.genres, g.subject, g.topic], search));

const card = (g: GameMeta): Card => ({
  to: `/game/${g.id}`,
  title: g.title,
  text: g.blurb,
  thumbnail: getGameThumbnail(g.id),
  facts: [g.topic, `about ${g.estimatedMinutes} min`],
  action: "Play",
});

/** Each game is under its main genre, so it's there once. A filter also finds games that are partly that. */
const bands = ({ filter, search }: View) =>
  filters
    .filter(({ name }) => !filter || name === filter)
    .map(({ name, color }) => ({
      name,
      color,
      groups: [
        {
          cards: find(search)
            .filter((g) => (filter ? isIn(g, name) : g.genres[0] === name))
            .map(card),
        },
      ],
    }))
    .filter((b) => b.groups[0].cards.length > 0);

/** `#/play`: join a game with a code, or choose one. */
export default function PlayPage() {
  return (
    <SectionPage
      title="Play"
      things="games"
      filterBy="Kind of game"
      filters={filters}
      intro={
        <>
          <p className="hint section-intro">
            Good games are full of good questions. Play by yourself or with others, and see what you start to notice. No
            account needed.
          </p>
          <CodeForm heading="h2" className="join-box mp-touch" />
        </>
      }
      find={(search) => find(search).map((g) => g.genres)}
      bands={bands}
    />
  );
}
