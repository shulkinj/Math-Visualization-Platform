export interface Graphics {
  /** Whether three.js can draw here at all. */
  webgl: boolean;
  /** Drawn by the processor, not a graphics card. Works, but is far too slow for 3D. */
  software: boolean;
  device: string;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
let found: Graphics | null = null;

/** What this computer can draw with. Checked once, on a tiny canvas that's thrown away. */
export function detectGraphics(): Graphics {
  if (found) return found;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return (found = { webgl: false, software: false, device: "none" });
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const device = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return (found = { webgl: true, software: SOFTWARE.test(device), device });
  } catch {
    return (found = { webgl: false, software: false, device: "none" });
  }
}
