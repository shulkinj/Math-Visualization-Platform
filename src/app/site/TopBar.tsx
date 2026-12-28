import type { ReactNode } from "react";
import { Link } from "react-router";
import { CLASS_MODE } from "../common";
import "./site.css";

export type SectionName = "learn" | "practice" | "play";

/** The three sections, in this order everywhere. */
const SECTIONS: { name: SectionName; label: string; to: string; icon: ReactNode }[] = [
  { name: "learn", label: "Learn", to: "/", icon: <path d="M3 17h14M4 15C7 15 7 4 10 4s3 11 6 11" /> },
  { name: "practice", label: "Practice", to: "/practice", icon: <path d="M3 17l1-4L14 3l3 3L7 16zM12 5l3 3" /> },
  {
    name: "play",
    label: "Play",
    to: "/play",
    icon: <path d="M4 4h12v12H4zM7.500 7.500h.01M12.500 7.500h.01M10 10h.01M7.500 12.500h.01M12.500 12.500h.01" />,
  },
];

/** The same bar, in the same place, on every section and activity. On a phone the sections move to the bottom. */
export function TopBar({ section }: { section: SectionName | null }) {
  return (
    <header className="site-bar">
      <Link to="/" className="site-name">
        Math Visualizations
      </Link>
      <nav className="site-nav" aria-label="Sections">
        {SECTIONS.map(({ name, label, to, icon }) => (
          <Link key={name} to={to} aria-current={name === section ? "page" : undefined}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {icon}
            </svg>
            {label}
          </Link>
        ))}
      </nav>
      <SignInLinks />
    </header>
  );
}

/** Both ways to sign in, only where class mode is on. */
export function SignInLinks() {
  if (!CLASS_MODE) return null;
  return (
    <div className="site-sign-in">
      {(["Student", "Teacher"] as const).map((who) => (
        <Link key={who} to={who === "Student" ? "/class" : "/teach"} aria-label={`${who} sign-in`}>
          {who}
          <span> sign-in</span>
        </Link>
      ))}
    </div>
  );
}
