/** What a bug report holds, for the page that sends one and the server that saves it. There's no field for who sent it. */
export type ReportSection = "learn" | "practice" | "play" | "other";

export interface BugReport {
  section: ReportSection;
  /** The activity's or game's id. Null for something else in that section, and always for "other". */
  item: string | null;
  comment: string;
}

export const MOST_COMMENT = 2000;
/** Reports are deleted after this long. */
export const KEEP_REPORT_DAYS = 365;
