import { Link } from "react-router";

/** At the bottom of every page that isn't filled by an activity or a game. */
export function SiteFooter() {
  return (
    <footer className="site-footer no-print">
      <Link to="/privacy">Privacy</Link>
    </footer>
  );
}
