import type { ReactNode } from "react";
import { Link } from "react-router";
import { HomeLink } from "../HomeLink";
import { useSignedIn } from "./useSignedIn";
import "./site.css";

export type SectionName = "learn" | "practice" | "play";
interface Section {
  label: string;
  to: string;
  icon: ReactNode;
}

/** The three sections, in this order everywhere. */
const SECTIONS: (Section & { name: SectionName })[] = [
  { name: "learn", label: "Learn", to: "/", icon: <path d="M3 17h14M4 15C7 15 7 4 10 4s3 11 6 11" /> },
  { name: "practice", label: "Practice", to: "/practice", icon: <path d="M3 17l1-4L14 3l3 3L7 16zM12 5l3 3" /> },
  {
    name: "play",
    label: "Play",
    to: "/play",
    icon: <path d="M4 4h12v12H4zM7.500 7.500h.01M12.500 7.500h.01M10 10h.01M7.500 12.500h.01M12.500 12.500h.01" />,
  },
];
/** The fourth, for whoever is signed in. */
const OWN: Record<"student" | "teacher", Section> = {
  student: { label: "My work", to: "/class", icon: <path d="M4 3h12v14H4zM7 7h6M7 10.500h6M7 14h3" /> },
  teacher: {
    label: "My classes",
    to: "/teach",
    icon: (
      <path d="M7 9a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5M2 16c0-6 10-6 10 0M13 9a2 2 0 1 0 0-4M14 11.500c3 0 4 2 4 4.500" />
    ),
  },
};

/**
 * The same bar, in the same place, on every section and activity. On a phone the sections move to the bottom.
 * `children` go on the right: the ways to sign in, or who is signed in.
 */
export function TopBar({ section, children }: { section: SectionName | "own" | null; children?: ReactNode }) {
  const who = useSignedIn();
  const all = [...SECTIONS, ...(who ? [{ ...OWN[who], name: "own" as const }] : [])];
  return (
    <header className="site-bar no-print">
      <HomeLink />
      <nav className="site-nav" aria-label="Sections">
        {all.map(({ name, label, to, icon }) => (
          <Link key={name} to={to} aria-current={name === section ? "page" : undefined}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {icon}
            </svg>
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </header>
  );
}

/** Both ways to sign in. */
export function SignInLinks() {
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
