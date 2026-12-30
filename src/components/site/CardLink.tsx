import { Link } from "react-router";
import type { Mark } from "../../core/nextSteps";
import type { ThumbnailDef } from "../../core/types";
import { Thumbnail } from "../thumbnail";
import { MarkWords } from "./MarkWords";
import { useReplay } from "./replay";
import "./card.css";

export interface Card {
  /** Where it goes. */
  to: string;
  title: string;
  text: string;
  thumbnail?: ThumbnailDef;
  /** Short facts below the sentence, such as "6 levels". */
  facts?: string[];
  /** What the card does, as its button. Learn's cards have none: they just open. */
  action?: string;
  /** A signed-in student's own: "Due Friday", or "Done". */
  mark?: Mark;
}

/** `heading` is one level below the heading that the card is under. */
export function CardLink({ card, heading: Title = "h4" }: { card: Card; heading?: "h3" | "h4" }) {
  const { to, title, text, thumbnail, facts, action, mark } = card;
  const [plays, replay] = useReplay();
  return (
    <Link className="activity" to={to} onMouseEnter={replay} onFocus={replay}>
      <div className="activity-picture">{thumbnail && <Thumbnail thumbnail={thumbnail} replay={plays} />}</div>
      <div className="activity-words">
        <Title className="activity-title">{title}</Title>
        <p>{text}</p>
        {mark && <MarkWords mark={mark} />}
        {(facts || action) && (
          <div className="activity-foot">
            <span>{facts?.join(" · ")}</span>
            {/* The whole card is the link, so this only looks like a button. */}
            {action && <span className="activity-go">{action}</span>}
          </div>
        )}
      </div>
    </Link>
  );
}
