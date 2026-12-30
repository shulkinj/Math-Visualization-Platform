import {
  CLASS_HEADER,
  type AssignmentDetails,
  type AssignmentWork,
  type Card,
  type ClassDetail,
  type ClassError,
  type ClassSession,
  type ClassSettings,
  type Deed,
  type DeedsSaved,
  type NewAssignment,
  type NicknameAnswer,
  type OverrideValues,
  type SetWork,
  type SignedOut,
  type StudentHome,
  type StudentSet,
  type WorkPage,
  type Workspace,
} from "../core/classApi";
import { lookAgain } from "../components/site/useSignedIn";

/** "no-server" means this copy of the site has no class mode at all, such as one on GitHub Pages. */
export type Problem = ClassError["error"] | "no-server" | "offline";
export type Reply<T> = { ok: true; data: T } | { ok: false; problem: Problem };

async function ask<T>(path: string, init?: RequestInit): Promise<Reply<T>> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, credentials: "same-origin", cache: "no-store" });
  } catch {
    return { ok: false, problem: "offline" };
  }
  lookAgain(); // the reply may have changed how long the sign-in lasts
  // A site without the server answers with its own page, such as "not found".
  if (!response.headers.get("content-type")?.startsWith("application/json")) return { ok: false, problem: "no-server" };
  try {
    const body = (await response.json()) as T | ClassError;
    return response.ok ? { ok: true, data: body as T } : { ok: false, problem: (body as ClassError).error };
  } catch {
    return { ok: false, problem: "server" };
  }
}
const send = <T = unknown>(path: string, body: unknown = {}) =>
  ask<T>(path, {
    method: "POST",
    headers: { [CLASS_HEADER]: "1", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const getSession = () => ask<ClassSession>("/api/session");
export const signOut = () => send<SignedOut>("/api/sign-out");

// ---------- Students ----------
export const signInWithCard = (code: string) => send("/api/class/sign-in", { code });
export const getHome = () => ask<StudentHome>("/api/class/home");
export const openSet = (assignment: string, kind: StudentSet["kind"]) =>
  send<StudentSet>(`/api/class/assignments/${assignment}/set`, { kind });
/** The student's own practice. Carries on with a set like it that isn't finished, if there is one. */
export const openPractice = (way: { activity: string; mode: string | null; level: number }) =>
  send<StudentSet>("/api/class/practice", way);
export const sendDeeds = (set: string, deeds: Deed[]) => send<DeedsSaved>(`/api/class/sets/${set}/deeds`, { deeds });

/** Asks the teacher for this nickname. Null takes the asking back. */
export const askForNickname = (nickname: string | null) => send("/api/class/nickname", { nickname });

// ---------- Teachers. Nothing here takes a student's real name. ----------
export const getWorkspace = () => ask<Workspace>("/api/teach/workspace");
export const addClass = (settings: ClassSettings) => send<{ id: string }>("/api/teach/classes", settings);
export const getClass = (id: string) => ask<ClassDetail>(`/api/teach/classes/${id}`);
export const editClass = (id: string, settings: ClassSettings) => send(`/api/teach/classes/${id}`, settings);
export const addSeats = (id: string, count: number) =>
  send<{ cards: Card[] }>(`/api/teach/classes/${id}/seats`, { count });
export const replaceCards = (id: string, seats: string[]) =>
  send<{ cards: Card[] }>(`/api/teach/classes/${id}/cards`, { seats });
export const orderSeats = (id: string, seats: string[]) => send(`/api/teach/classes/${id}/order`, { seats });
export const decideNicknames = (id: string, answers: NicknameAnswer[]) =>
  send(`/api/teach/classes/${id}/nicknames`, { answers });
export const deleteSeats = (id: string, seats: string[]) => send(`/api/teach/classes/${id}/delete-seats`, { seats });
export const deleteClass = (id: string) => send(`/api/teach/classes/${id}/delete`);
export const deleteEverything = () => send("/api/teach/delete-everything");
export const exportWork = (id: string, assignments: string[], after: string | null) =>
  send<WorkPage>(`/api/teach/classes/${id}/export`, { assignments, after });
export const assign = (assignment: NewAssignment) => send("/api/teach/assignments", assignment);
export type AssignmentEdit = AssignmentDetails & AssignmentWork & Pick<NewAssignment, "targets">;
export const editAssignment = (id: string, edit: AssignmentEdit) => send(`/api/teach/assignments/${id}`, edit);
export const deleteAssignment = (id: string) => send(`/api/teach/assignments/${id}/delete`);
export const getWork = (assignment: string, seat: string) =>
  ask<SetWork[]>(`/api/teach/assignments/${assignment}/seats/${seat}`);
export const saveOverride = (assignment: string, seat: string, values: OverrideValues & { restart: boolean }) =>
  send(`/api/teach/assignments/${assignment}/seats/${seat}`, values);
