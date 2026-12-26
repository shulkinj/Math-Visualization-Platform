/**
 * The relay as a small Node server, for games on the school network without the internet, and for tests.
 * It also serves the built site, so students open one address for everything.
 *
 * Nothing is written to disk, and message contents are never logged.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, sep } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { normalizeRoomCode, type JoinAddresses } from "../src/multiplayer/protocol";
import { RelayRoom, type Conn } from "../src/multiplayer/relayRoom";
import { isSameOrigin } from "./sameOrigin";

export interface NodeRelayOptions {
  port?: number;
  host?: string;
  /** Folder with the built site. */
  staticDir?: string;
  now?: () => number;
}

export interface NodeRelay {
  port: number;
  /** Addresses other computers on this network can open, as of now. */
  readonly origins: string[];
  /** Counts and sizes only, for the simulator's report. */
  stats: { messagesIn: number; bytesIn: number; messagesOut: number; bytesOut: number };
  rooms(): number;
  close(): Promise<void>;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

/** A socket that has said nothing for this long has lost its network. Clients ping every 10 seconds. */
const SILENT_MS = 45_000;

interface Socket extends Conn {
  ws: WebSocket;
  heard: number;
}

interface Room {
  room: RelayRoom;
  sockets: Set<Socket>;
  timer?: ReturnType<typeof setTimeout>;
}

/** VPNs, virtual machines and the like. Students usually can't reach these, so they go last. */
const VIRTUAL = /^(utun|tun|tap|wg|ppp|ipsec|zt|tailscale|docker|br-|bridge|veth|vmnet|vboxnet|vethernet)/i;

/** This computer's addresses on its networks, the likeliest first. */
export const lanAddresses = (interfaces: ReturnType<typeof networkInterfaces> = networkInterfaces()) =>
  Object.entries(interfaces)
    .sort(([a], [b]) => Number(VIRTUAL.test(a)) - Number(VIRTUAL.test(b)))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."))
    .map((a) => a.address);

export async function startNodeRelay(options: NodeRelayOptions = {}): Promise<NodeRelay> {
  const { port = 8787, host, staticDir, now = Date.now } = options;
  const rooms = new Map<string, Room>();
  const stats = { messagesIn: 0, bytesIn: 0, messagesOut: 0, bytesOut: 0 };
  let actual = port;
  // Looked up each time, because a laptop's address changes when it moves to another network.
  const addresses = () => lanAddresses().map((a) => `http://${a}:${actual}`);
  const built = () => !!staticDir && existsSync(join(staticDir, "index.html"));
  let closed = false;

  const roomFor = (code: string): Room => {
    let r = rooms.get(code);
    if (!r) {
      const sockets = new Set<Socket>();
      // Rooms live in memory only, so there is nothing to save.
      r = {
        sockets,
        room: new RelayRoom({
          now,
          connections: () => sockets,
          save: () => {},
          get origins() {
            return addresses();
          },
        }),
      };
      rooms.set(code, r);
    }
    return r;
  };

  /** Set the room's next timer, or forget the room if nobody needs it. */
  const settle = (code: string, r: Room) => {
    clearTimeout(r.timer);
    if (closed) return; // sockets still report closing, which mustn't start a new timer
    if (!r.room.exists && r.sockets.size === 0) return void rooms.delete(code);
    const next = r.room.nextDeadline();
    if (next !== null)
      r.timer = setTimeout(() => (r.room.tick(), settle(code, r)), Math.min(2 ** 31 - 1, Math.max(0, next - now())));
  };

  const http = createServer((req, res) => {
    // The lobby asks every few seconds, so it only shows addresses that work right now.
    if (req.method === "GET" && req.url === "/relay/addresses") {
      res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
      return void res.end(JSON.stringify({ origins: addresses(), built: built() } satisfies JoinAddresses));
    }
    serveFile(req, res, staticDir);
  });
  // Bigger than our own limit, so the room can explain the problem before anyone is cut off.
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  http.on("upgrade", (req, socket, head) => {
    const match = /^\/relay\/([^/?]+)$/.exec(req.url ?? "");
    const code = match && normalizeRoomCode(match[1]);
    if (!code || !isSameOrigin(req.headers.origin, req.headers.host)) {
      socket.end(`HTTP/1.1 ${code ? "403 Forbidden" : "404 Not Found"}\r\nConnection: close\r\n\r\n`);
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const r = roomFor(code);
      const conn: Socket = {
        ws,
        heard: Date.now(),
        state: { since: now() },
        send: (text) => {
          stats.messagesOut++;
          stats.bytesOut += Buffer.byteLength(text);
          ws.send(text, () => {}); // a failed send is followed by a close event
        },
        close: (status, reason) => ws.close(status, reason),
      };
      r.sockets.add(conn);
      ws.on("message", (data, isBinary) => {
        conn.heard = Date.now();
        const bytes = data as Buffer;
        stats.messagesIn++;
        stats.bytesIn += bytes.length;
        r.room.onMessage(conn, isBinary ? "" : bytes.toString("utf8"));
        settle(code, r);
      });
      ws.on("error", () => {}); // also followed by a close event
      ws.on("close", () => {
        r.sockets.delete(conn);
        r.room.onClose(conn);
        settle(code, r);
      });
      settle(code, r);
    });
  });

  const sweep = setInterval(() => {
    const cutoff = Date.now() - SILENT_MS;
    for (const r of rooms.values()) for (const s of r.sockets) if (s.heard < cutoff) s.ws.terminate();
  }, 10_000);
  sweep.unref();

  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(port, host, resolve);
  });
  actual = (http.address() as AddressInfo).port;

  return {
    port: actual,
    get origins() {
      return addresses();
    },
    stats,
    rooms: () => rooms.size,
    close: async () => {
      closed = true;
      clearInterval(sweep);
      for (const r of rooms.values()) {
        clearTimeout(r.timer);
        for (const s of r.sockets) s.ws.terminate();
      }
      wss.close();
      http.closeAllConnections();
      await new Promise((done) => http.close(done));
    },
  };
}

function serveFile(req: IncomingMessage, res: ServerResponse, dir: string | undefined) {
  const fail = (status: number, message: string) => {
    res.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
    res.end(message);
  };
  if (req.method !== "GET" && req.method !== "HEAD") return fail(405, "Not allowed");
  if (!dir || !existsSync(join(dir, "index.html")))
    return fail(503, "The relay is running, but the site hasn't been built yet. Run: npm run build");
  let path: string;
  try {
    path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
  } catch {
    return fail(400, "Bad address");
  }
  const file = normalize(join(dir, path.endsWith("/") ? `${path}index.html` : path));
  if (!file.startsWith(normalize(dir) + sep) || !existsSync(file) || !statSync(file).isFile())
    return fail(404, "Not found");
  res.writeHead(200, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    "cache-control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
  });
  if (req.method === "HEAD") return void res.end();
  createReadStream(file).pipe(res);
}
