/**
 * Sent with every page and reply on Cloudflare. The Worker adds them to its own replies; the build writes them
 * to `dist/_headers` for files Cloudflare serves by itself (see vite.config.ts).
 *
 * - Styles need 'unsafe-inline' because KaTeX and the animations position things with style attributes.
 * - `data:` images and fonts are the page's icon and small files the build puts inside the CSS.
 * - 'self' covers the relay's WebSocket, which is on the same address.
 */
export const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
  "Strict-Transport-Security": "max-age=31536000",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

/** Cloudflare's `_headers` file, for every path. */
export const headersFile = () =>
  `/*\n${Object.entries(SECURITY_HEADERS)
    .map(([name, value]) => `  ${name}: ${value}\n`)
    .join("")}`;

export function withSecurityHeaders(response: Response): Response {
  const out = new Response(response.body, response); // a copy, because fetched replies can't be changed
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(name, value);
  return out;
}
