import type { Problem } from "./api";

/** What went wrong, for a whole page. */
export const PROBLEMS: Record<Problem, [title: string, detail: string]> = {
  "no-server": [
    "Class mode isn't available here",
    "This copy of the site has no class server. The activities all still work.",
  ],
  "not-set-up": ["Class mode isn't set up on this site yet", "The activities and games all still work."],
  offline: ["Can't reach the site", "Check your internet connection, then try again."],
  server: ["Something went wrong", "Wait a moment, then try again."],
  "slow-down": ["Too many requests", "Wait a minute, then try again."],
  "signed-out": ["You're signed out", "Sign in again to carry on."],
  "not-allowed": ["You can't open this", "You're signed in, but this isn't yours to open."],
  "not-found": ["That isn't here", "It may have been deleted."],
  "bad-request": ["Something went wrong", "Reload the page and try again."],
  "wrong-code": ["That code doesn't match a card", "Check each letter and number."],
  closed: ["This homework has closed", "Ask your teacher if you still need to do it."],
  started: ["Students have already started", "The mode, level and number of problems can't change now."],
  "bad-nickname": ["That nickname won't work", "Try a different one."],
  "enough-today": [
    "That's a lot of practice for one day",
    "You can start more sets tomorrow, or finish one you've begun.",
  ],
  "nickname-taken": ["Someone in the class already has that nickname", "Each one can be used once in a class."],
};
/** The same, in one line beside a button. */
export const problemLine = (p: Problem) => PROBLEMS[p].join(". ").replace(/\.\./g, ".");

const day = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
const dayAndTime = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const hour = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
export const showHour = (at: number) => hour.format(at);
export const showDay = (at: number) => day.format(at);
export const showTime = (at: number) => dayAndTime.format(at);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
