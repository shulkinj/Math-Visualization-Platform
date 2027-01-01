import { CLASS_HEADER, type ClassError } from "../../core/classApi";
import type { BugReport } from "../../core/reports";

/** Sends a report. Says what went wrong, or null if it was saved. */
export async function sendReport(report: BugReport): Promise<string | null> {
  let reply: Response;
  try {
    reply = await fetch("/api/report", {
      method: "POST",
      // The private test site needs its cookie to let anything through. The server never looks at who is signed in.
      credentials: "same-origin",
      cache: "no-store",
      headers: { [CLASS_HEADER]: "1", "Content-Type": "application/json" },
      body: JSON.stringify(report),
    });
  } catch {
    return "The site can't be reached. Check your internet connection, then try again.";
  }
  // A copy of the site without a server answers with a page of its own.
  if (!reply.headers.get("content-type")?.startsWith("application/json")) return NOT_HERE;
  if (reply.ok) return null;
  const { error } = (await reply.json().catch(() => ({ error: "server" }))) as ClassError;
  if (error === "not-set-up") return NOT_HERE;
  if (error === "slow-down") return "There have been a lot of reports just now. Wait a minute, then try again.";
  if (error === "enough-today") return "There have been a lot of reports today. Try again tomorrow.";
  return "Something went wrong. Wait a moment, then try again.";
}
const NOT_HERE = "This copy of the site can't take reports.";
