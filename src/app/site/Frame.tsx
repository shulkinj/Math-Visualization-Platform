import type { ReactNode } from "react";
import { SiteFooter } from "../../components/SiteFooter";
import { Stars } from "../HomeArt";
import type { SectionName } from "../../components/site/TopBar";
import { TopBar } from "./TopBar";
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
