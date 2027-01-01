/**
 * The whole site on Cloudflare, from one address, so school IT has a single domain to allow: the built pages,
 * the relay (one Durable Object per room), and class mode's server from `server/`.
 *
 * Rooms hibernate: Cloudflare can drop one from memory while nobody is talking and keep its sockets open.
 * So everything needed to carry on is either on the socket (who it is) or in storage (the room record:
 * hashes, seats and times). Message contents are never stored or logged.
 */
import { DurableObject } from "cloudflare:workers";
import {
  accessProvider,
  cardProvider,
  d1Driver,
  deleteExpired,
  handleRequest,
  withSecurityHeaders,
  type ServerSetup,
} from "../server";
import { normalizeRoomCode } from "../src/multiplayer/protocol";
import { RelayRoom, type Conn, type ConnState, type RoomRecord } from "../src/multiplayer/relayRoom";
import { isSameOrigin } from "./sameOrigin";

interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<Room>;
  // For class mode. A site without all of these still has everything else. See docs/CLASS_MODE_SETUP.md.
  CLASS_DB?: D1Database;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  /** Separated by commas. */
  TEACHER_EMAILS?: string;
  /** At least 32 random characters. Class cards stop working if it changes. */
  CARD_KEY?: string;
  SIGN_IN_LIMIT?: RateLimit;
  WORK_LIMIT?: RateLimit;
  REPORT_LIMIT?: RateLimit;
}

/** Kept between requests, along with the public keys it has fetched. */
let classSetup: ServerSetup | undefined;

function setupFor(env: Env): ServerSetup {
  const { CLASS_DB, ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUD: audience, TEACHER_EMAILS, CARD_KEY } = env;
  const limits = { "sign-in": env.SIGN_IN_LIMIT, work: env.WORK_LIMIT, report: env.REPORT_LIMIT };
  classSetup ??= {
    db: CLASS_DB ? d1Driver(CLASS_DB) : null,
    provider:
      teamDomain && audience && TEACHER_EMAILS
        ? accessProvider({ teamDomain, audience, allowedEmails: TEACHER_EMAILS.split(",") })
        : null,
    cards: CARD_KEY ? cardProvider(CARD_KEY) : null,
    limits: { allow: async (what, key) => (await limits[what]?.limit({ key }))?.success ?? true },
    addressOf: (request) => request.headers.get("CF-Connecting-IP") ?? "",
  };
  return classSetup;
}

export default {
  async fetch(request, env): Promise<Response> {
    const response = await route(request, env);
    return response.webSocket ? response : withSecurityHeaders(response);
  },
  /** Once a day, where there's a class database: deletes classes whose year ended 60 days ago, and old bug reports. */
  async scheduled(event, env) {
    if (env.CLASS_DB) await deleteExpired(d1Driver(env.CLASS_DB), event.scheduledTime);
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (/^\/(api|auth)\//.test(url.pathname)) return handleRequest(request, setupFor(env));
  // Pages live after a "#", which is easy to leave out when typing an address.
  if (/^\/(teach|class|host|play|solo|v)(\/[\w-]+)?\/?$/.test(url.pathname))
    return new Response(null, { status: 302, headers: { Location: `/#${url.pathname}${url.search}` } });
  const match = /^\/relay\/([^/]+)$/.exec(url.pathname);
  if (!match) return env.ASSETS.fetch(request);
  const code = normalizeRoomCode(match[1]);
  if (!code) return new Response("Not found", { status: 404 });
  if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
  if (!isSameOrigin(request.headers.get("Origin"), url.host)) return new Response("Forbidden", { status: 403 });
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
}

const RECORD = "room";

export class Room extends DurableObject<Env> {
  private room!: RelayRoom;
  private readonly conns = new Map<WebSocket, Conn>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by Cloudflare without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
    void ctx.blockConcurrencyWhile(async () => {
      for (const ws of ctx.getWebSockets()) this.track(ws);
      const record = (await ctx.storage.get<RoomRecord>(RECORD)) ?? null;
      this.room = new RelayRoom(
        {
          now: () => Date.now(),
          connections: () => this.conns.values(),
          save: (r) => void (r ? ctx.storage.put(RECORD, r) : ctx.storage.delete(RECORD)),
        },
        record,
      );
    });
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    this.track(server, { since: Date.now() });
    await this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    this.room.onMessage(this.track(ws), typeof message === "string" ? message : "");
    await this.schedule();
  }

  async webSocketClose(ws: WebSocket) {
    await this.gone(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.gone(ws);
  }

  async alarm() {
    this.room.tick();
    await this.schedule();
  }

  private async gone(ws: WebSocket) {
    const conn = this.track(ws);
    this.conns.delete(ws);
    this.room.onClose(conn);
    await this.schedule();
  }

  /** The room's view of a socket. Its state lives on the socket itself, so it survives hibernation. */
  private track(ws: WebSocket, fresh?: ConnState): Conn {
    let conn = this.conns.get(ws);
    if (!conn) {
      if (fresh) ws.serializeAttachment(fresh);
      let state = (ws.deserializeAttachment() as ConnState | null) ?? { since: Date.now() };
      conn = {
        get state() {
          return state;
        },
        set state(next) {
          state = next;
          ws.serializeAttachment(next);
        },
        send: (text) => {
          try {
            ws.send(text);
          } catch {
            // Already closing. Its close event comes next.
          }
        },
        close: (code, reason) => {
          this.conns.delete(ws);
          try {
            ws.close(code, reason);
          } catch {
            // already closed
          }
        },
      };
      this.conns.set(ws, conn);
    }
    return conn;
  }

  /** Wake up for the room's next deadline. */
  private async schedule() {
    const next = this.room.nextDeadline();
    const current = await this.ctx.storage.getAlarm();
    if (next === null) {
      if (current !== null) await this.ctx.storage.deleteAlarm();
    } else if (current !== next) await this.ctx.storage.setAlarm(next);
  }
}
