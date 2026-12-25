import type { OpenWire } from "./types";

/** Connects through a relay server. `base` is like "wss://games.example.org". */
export const webSocketWire =
  (base: string): OpenWire =>
  (code, events) => {
    const ws = new WebSocket(`${base}/relay/${code}`);
    let done = false;
    const down = () => {
      if (done) return;
      done = true;
      events.down();
    };
    ws.onopen = () => events.open();
    ws.onmessage = (e) => events.text(String(e.data));
    ws.onclose = down;
    ws.onerror = down;
    return {
      send: (text) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(text);
      },
      close: () => {
        done = true;
        ws.close();
      },
    };
  };

/** The relay on the page's own address, so there is only one domain for school IT to allow. */
export const sameOriginRelay = () => location.origin.replace(/^http/, "ws");
