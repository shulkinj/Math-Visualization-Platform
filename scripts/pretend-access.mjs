// Stands in for Cloudflare Access on this computer, so teacher sign-in can be tried and tested without an
// account. It sits in front of the local Worker, asks who you want to be, and adds a signed token the way Access
// does. The Worker checks that token exactly as it would a real one: the server has no "test mode" to leave on.
import { createServer, request as httpRequest } from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

export const AUDIENCE = "pretend-access";
export const TEACHER = "teacher@example.com";
export const STRANGER = "someone-else@example.com";
const HEADER = "cf-access-jwt-assertion";

const page = `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>Pretend sign-in</title>
<body style="font:18px system-ui;max-width:32em;margin:15vh auto;padding:0 1em">
<h1>Pretend sign-in</h1><p>On the real site, this is Cloudflare's sign-in page.</p>
<p><a href="/auth/teacher?as=${TEACHER}">Sign in as the teacher</a></p>
<p><a href="/auth/teacher?as=${STRANGER}">Sign in as someone else</a></p>`;

/** Listens on `port` and passes everything on to the Worker at `workerPort`. */
export async function startPretendAccess({ port, workerPort }) {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "local", alg: "RS256", use: "sig" };
  const issuer = `http://127.0.0.1:${port}`;
  const html = (res, body) => res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(body);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, issuer);
    if (url.pathname === "/cdn-cgi/access/certs")
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ keys: [jwk] }));
    if (url.pathname === "/cdn-cgi/access/logout")
      return html(
        res,
        `<!doctype html><link rel="icon" href="data:,"><title>Signed out</title><p>Signed out of the pretend sign-in.</p>`,
      );

    const headers = { ...req.headers };
    delete headers[HEADER];
    if (url.pathname === "/auth/teacher") {
      const email = url.searchParams.get("as");
      if (!email) return html(res, page);
      headers[HEADER] = await new SignJWT({ email })
        .setProtectedHeader({ alg: "RS256", kid: "local" })
        .setIssuer(issuer)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime("1h")
        .sign(privateKey);
    }
    const up = httpRequest(
      { host: "127.0.0.1", port: workerPort, method: req.method, path: req.url, headers },
      (reply) => (res.writeHead(reply.statusCode, reply.headers), reply.pipe(res)),
    );
    up.on("error", () => res.headersSent || res.writeHead(502).end("The local server isn't answering"));
    req.pipe(up);
  });
  // Games' WebSockets, passed straight through.
  server.on("upgrade", (req, socket, head) => {
    const up = httpRequest({ host: "127.0.0.1", port: workerPort, path: req.url, headers: req.headers });
    const drop = () => (up.destroy(), socket.destroy());
    socket.on("error", drop);
    up.on("error", drop);
    up.on("response", drop);
    up.on("upgrade", (reply, upSocket, upHead) => {
      upSocket.on("error", drop);
      const lines = Object.entries(reply.headers).map(([k, v]) => `${k}: ${v}`);
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines.join("\r\n")}\r\n\r\n`);
      if (upHead.length) socket.write(upHead);
      if (head.length) upSocket.write(head);
      upSocket.pipe(socket).pipe(upSocket);
    });
    up.end();
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
  return {
    issuer,
    stop: () => (server.closeAllConnections(), new Promise((done) => server.close(done))),
  };
}
