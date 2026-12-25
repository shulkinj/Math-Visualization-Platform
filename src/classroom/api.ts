import { CLASS_HEADER, type ClassError, type ClassSession, type SignedOut, type Workspace } from "../core/classApi";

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
  // A site without the server answers with its own page, such as "not found".
  if (!response.headers.get("content-type")?.startsWith("application/json")) return { ok: false, problem: "no-server" };
  try {
    const body = (await response.json()) as T | ClassError;
    return response.ok ? { ok: true, data: body as T } : { ok: false, problem: (body as ClassError).error };
  } catch {
    return { ok: false, problem: "server" };
  }
}

export const getSession = () => ask<ClassSession>("/api/session");
export const getWorkspace = () => ask<Workspace>("/api/teach/workspace");
export const signOut = () => ask<SignedOut>("/api/sign-out", { method: "POST", headers: { [CLASS_HEADER]: "1" } });
