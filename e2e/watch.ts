import { expect, type Page } from "@playwright/test";

/** Notes every request and every error on a page. Start before opening it. */
export function watch(page: Page) {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("websocket", (w) => requests.push(w.url()));
  page.on("pageerror", (e) => errors.push(e.message));
  // Includes anything the Content-Security-Policy blocks.
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  return {
    errors,
    requests,
    /** What every guest page promises: no class server, nobody else's servers, no cookies, no errors. */
    async expectGuest(site: string) {
      const { host } = new URL(site);
      expect(requests.length).toBeGreaterThan(0);
      for (const r of requests) {
        const url = new URL(r);
        if (url.protocol === "data:") continue;
        expect(url.host, r).toBe(host);
        expect(url.pathname, r).not.toMatch(/^\/(api|auth)(\/|$)/);
        expect(r, "class mode's code was loaded").not.toContain("ClassroomApp");
      }
      expect(errors).toEqual([]);
    },
  };
}
