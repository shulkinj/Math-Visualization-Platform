import type { VisualizationMeta } from "../core/types";
import type { Card } from "../components/site/CardLink";
import { MathPage } from "./site/MathPage";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const learnCard = (m: VisualizationMeta): Partial<Card> & { to: string } => ({ to: `/v/${m.id}` });
const practiceCard = ({ id, practice: { levels, ways = 1 } = { levels: 1 } }: VisualizationMeta) => ({
  to: `/practice/${id}`,
  facts: [plural(levels, "level"), ...(ways > 1 ? [`${ways} ways to practice`] : [])],
  action: "Start",
});

/** `#/`: every activity. The page the site opens on. */
export function LearnPage() {
  return (
    <MathPage
      section="learn"
      title="Learn"
      things="activities"
      intro={{
        anyone: "Every idea here is something to play with. Move it, wonder about it, and see what you discover.",
      }}
      card={learnCard}
    />
  );
}

/** `#/practice`: every activity with a practice set, for anyone. */
export function PracticePage() {
  return (
    <MathPage
      section="practice"
      title="Practice"
      things="practice sets"
      intro={{
        anyone:
          "Sharpen your skills by working things out your own way. Wrong turns are welcome: each answer is checked as you go. No account needed, and nothing is saved.",
        saved:
          "Sharpen your skills by working things out your own way. Wrong turns are welcome: each answer is checked and saved as you go. Your teacher can see this.",
      }}
      card={practiceCard}
    />
  );
}
