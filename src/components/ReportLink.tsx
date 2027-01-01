import { Link, useLocation } from "react-router";
import { REPORTS } from "../core/classMode";

/** Beside every Privacy link. The report page starts with the activity or game you came from already chosen. */
export function ReportLink() {
  const { pathname, state } = useLocation() as { pathname: string; state: { from?: string } | null };
  if (!REPORTS) return null;
  return (
    <Link to="/report" state={{ from: pathname === "/report" ? state?.from : pathname }}>
      Report a bug
    </Link>
  );
}
