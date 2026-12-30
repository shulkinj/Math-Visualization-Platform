import type { ClassError } from "../src/core/classApi";

const STATUS: Record<ClassError["error"], number> = {
  "bad-request": 400,
  "signed-out": 401,
  "not-allowed": 403,
  "not-found": 404,
  "wrong-code": 403,
  closed: 409,
  started: 409,
  "bad-nickname": 400,
  "nickname-taken": 409,
  "slow-down": 429,
  "enough-today": 429,
  server: 500,
  "not-set-up": 503,
};

// Never kept by the browser or anything in between: the next person at this computer mustn't see it.
const PRIVATE = { "Cache-Control": "no-store" };

export const json = <T>(body: T, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...PRIVATE, ...headers },
  });

export const fail = (error: ClassError["error"]) => json<ClassError>({ error }, STATUS[error]);

export const redirect = (to: string, headers: Record<string, string> = {}) =>
  new Response(null, { status: 303, headers: { Location: to, ...PRIVATE, ...headers } });
