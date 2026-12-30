import type { ReactNode } from "react";
import { Link } from "react-router";
import { SiteFooter } from "../../components/SiteFooter";
import { Thumbnail } from "../../components/thumbnail";
import type { ThumbnailDef } from "../../core/types";
import { Stars } from "../HomeArt";
import { useReplay } from "./replay";
import { TopBar, type SectionName } from "./TopBar";
import "../gallery.css";

/** What's around every list: the bar, the night sky and the links at the bottom. `under` stays below the bar. */
export function Frame({ section, under, children }: { section: SectionName; under?: ReactNode; children: ReactNode }) {
  return (
    <div className="site-page">
      <TopBar section={section} />
      {under}
      <main className="gallery home" data-section={section}>
        <Stars />
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

export function SearchBox({
  things,
  value,
  onChange,
}: {
  things: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      type="search"
      aria-label={`Search ${things}`}
      placeholder={`Search ${things}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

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
}

/** `heading` is one level below the heading that the card is under. */
export function CardLink({ card, heading: Title = "h4" }: { card: Card; heading?: "h3" | "h4" }) {
  const { to, title, text, thumbnail, facts, action } = card;
  const [plays, replay] = useReplay();
  return (
    <Link className="activity" to={to} onMouseEnter={replay} onFocus={replay}>
      <div className="activity-picture">{thumbnail && <Thumbnail thumbnail={thumbnail} replay={plays} />}</div>
      <div className="activity-words">
        <Title className="activity-title">{title}</Title>
        <p>{text}</p>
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
