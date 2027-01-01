import { Link } from "react-router";
import { ReportLink } from "./ReportLink";

/** At the bottom of every page that isn't filled by an activity or a game. */
export function SiteFooter() {
  return (
    <footer className="site-footer no-print">
      <Link to="/privacy">Privacy</Link>
      <ReportLink />
    </footer>
  );
}
