import { Tex } from "../components/Tex";
import { getThumbnail, listVisualizations } from "../core/registry";
import { groupByTopic, matchesSearch } from "../core/topics";
import type { VisualizationMeta } from "../core/types";
import { SectionPage, type Card } from "./site/SectionPage";
import type { View } from "./site/view";

/** A section that lists activities by topic and subtopic (core/topics.ts). Learn and Practice are both this. */
function activityList(
  all: VisualizationMeta[],
  card: (m: VisualizationMeta) => Omit<Card, "title" | "text" | "thumbnail">,
) {
  const find = (search: string) => all.filter((m) => matchesSearch(m, search));
  return {
    find,
    bands: ({ topic, search }: View) =>
      groupByTopic(find(search))
        .filter((t) => !topic || t.name === topic)
        .map((t) => ({
          name: t.name,
          color: t.name,
          groups: t.subtopics.map(({ name, items }) => ({
            name,
            cards: items.map((m) => ({
              title: m.title,
              text: m.description,
              thumbnail: getThumbnail(m.id),
              ...card(m),
            })),
          })),
        })),
  };
}

const learn = activityList(listVisualizations(), (m) => ({ to: `/v/${m.id}` }));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const practice = activityList(
  listVisualizations().filter((m) => m.practice),
  ({ id, practice: { levels, ways = 1 } = { levels: 1 } }) => ({
    to: `/practice/${id}`,
    facts: [plural(levels, "level"), ...(ways > 1 ? [`${ways} ways to practice`] : [])],
    action: "Start",
  }),
);

/** `#/`: every activity. The page the site opens on. */
export function LearnPage() {
  return (
    <SectionPage
      section="learn"
      title="Learn"
      things="activities"
      intro={
        <p className="hint section-intro">
          Open one to explore it, then use <em>Share with students</em> to make a link. <Tex>{"e^{i\\pi} + 1 = 0"}</Tex>
        </p>
      }
      {...learn}
    />
  );
}

/** `#/practice`: every activity with a practice set, for anyone. */
export function PracticePage() {
  return (
    <SectionPage
      section="practice"
      title="Practice"
      things="practice sets"
      intro={
        <p className="hint section-intro">
          Pick a set and choose a level. Each answer is checked as you go. You don't need an account, and nothing is
          saved.
        </p>
      }
      {...practice}
    />
  );
}
