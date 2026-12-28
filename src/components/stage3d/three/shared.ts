import * as THREE from "three";
import { MARKS, type Material, middleOf, outward, type Poly, PRISM, type Shape } from "../../../core/engine3d";
import { drawMark, turnOf } from "../marks";

const SIZE = 64;

/** A small picture made from a formula: brightness for each point, with x and y from -1 to 1. */
function paint(brightness: (x: number, y: number) => number): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const b = brightness(((i + 0.5) / SIZE) * 2 - 1, ((j + 0.5) / SIZE) * 2 - 1);
      data.fill(Math.round(255 * Math.min(1, Math.max(0, b))), (j * SIZE + i) * 4, (j * SIZE + i) * 4 + 3);
      data[(j * SIZE + i) * 4 + 3] = 255;
    }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const rise = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const ACROSS = 4;
const CELL = 128;

/** Every mark in one picture, so that boxes with different ones are still one draw call. */
function markAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = ACROSS * CELL;
  // A canvas that big always has a context, except on a computer that's out of memory. Then there are no marks.
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = ctx.strokeStyle = "#FFFFFF";
    MARKS.forEach((mark, i) => {
      drawMark(ctx, mark, ((i % ACROSS) + 0.5) * CELL, (Math.floor(i / ACROSS) + 0.5) * CELL, CELL / 2);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}

/** Each box shows its own color, opacity, glow and glowing edges, so every box in a scene is one draw call. */
function boxMaterial(marks: THREE.IUniform, clock: THREE.IUniform): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, transparent: true });
  material.customProgramCacheKey = () => "engine3d-box";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { marks, markClock: clock });
    const varyings = `varying vec4 vTint; varying vec4 vEdge; varying float vGlow; varying vec3 vPlace; varying vec3 vSize;
      varying vec4 vMark; varying vec3 vMarkColor;`;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nattribute vec4 aTint; attribute vec4 aEdge; attribute float aGlow;
        attribute vec4 aMark; attribute vec3 aMarkColor; ${varyings}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vTint = aTint; vEdge = aEdge; vGlow = aGlow; vMark = aMark; vMarkColor = aMarkColor;
        vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vPlace = position * vSize;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${varyings}\nuniform sampler2D marks; uniform float markClock;`)
      .replace(
        "#include <color_fragment>",
        // aMark is which mark (-1 for none), its quarter turns, how fast it slides, and 1 for only the top.
        `diffuseColor = vTint;
        float marked = 0.0;
        {
          vec3 rim = vSize * 0.5 - abs(vPlace);
          bool level = rim.y <= min(rim.x, rim.z);
          bool sideways = !level && rim.x < rim.z;
          vec2 at = level ? vec2(vPlace.x, -vPlace.z) / min(vSize.x, vSize.z)
            : sideways ? vec2(-vPlace.z * sign(vPlace.x), vPlace.y) / min(vSize.z, vSize.y)
            : vec2(vPlace.x * sign(vPlace.z), vPlace.y) / min(vSize.x, vSize.y);
          at /= vMark.w > 0.5 ? 1.0 : 0.8;
          float a = vMark.y * 1.5707963;
          at = vec2(cos(a) * at.x + sin(a) * at.y, cos(a) * at.y - sin(a) * at.x);
          vec2 uv = vec2(at.x + 0.5, 0.5 - at.y);
          vec2 dx = dFdx(uv) / ${ACROSS}.0, dy = dFdy(uv) / ${ACROSS}.0;
          bool inside = all(lessThan(abs(at), vec2(0.5)));
          if (vMark.x > -0.5 && inside && (vMark.w < 0.5 || (level && vPlace.y > 0.0))) {
            if (vMark.z != 0.0) uv.y = fract(uv.y + vMark.z * markClock);
            float which = floor(vMark.x + 0.5);
            vec2 cell = vec2(mod(which, ${ACROSS}.0), floor(which / ${ACROSS}.0));
            marked = textureGrad(marks, (cell + clamp(uv, 0.02, 0.98)) / ${ACROSS}.0, dx, dy).a;
          }
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vMarkColor, marked);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        // On a face, one distance is 0 and the next smallest is how far the nearest edge is.
        `vec3 gap = vSize * 0.5 - abs(vPlace);
        float edgeGap = gap.x + gap.y + gap.z - max(gap.x, max(gap.y, gap.z)) - min(gap.x, min(gap.y, gap.z));
        float line = 1.0 - smoothstep(0.02, 0.02 + max(fwidth(edgeGap) * 1.5, 0.004), edgeGap);
        totalEmissiveRadiance += vTint.rgb * vGlow + vEdge.rgb * vEdge.a * (line + 0.2 * exp(-9.0 * edgeGap))
          + vMarkColor * marked * 0.3 * vTint.a;`,
      );
  };
  return material;
}

/** The same look for other shapes. How far each point is from an edge comes with the shape. */
function facetMaterial(extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, transparent: true, ...extra });
  material.customProgramCacheKey = () => "engine3d-facet";
  material.onBeforeCompile = (shader) => {
    const varyings = "varying vec4 vTint; varying vec4 vEdge; varying float vGlow; varying float vRim;";
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nattribute vec4 aTint; attribute vec4 aEdge; attribute float aGlow; attribute float aRim; ${varyings}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vTint = aTint; vEdge = aEdge; vGlow = aGlow;
        vRim = aRim * min(length(instanceMatrix[0].xyz), min(length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${varyings}`)
      .replace("#include <color_fragment>", "diffuseColor = vTint;")
      .replace(
        "#include <emissivemap_fragment>",
        `float line = 1.0 - smoothstep(0.02, 0.02 + max(fwidth(vRim) * 1.5, 0.004), vRim);
        totalEmissiveRadiance += vTint.rgb * vGlow + vEdge.rgb * vEdge.a * (line + 0.2 * exp(-9.0 * vRim));`,
      );
  };
  return material;
}

/** Shadows as strong as what throws them: a box that's half faded in lets every other speck of light through. */
function shadowMaterial(): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial();
  material.customProgramCacheKey = () => "engine3d-shadow";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aTint; varying float vSolid;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSolid = aTint.a;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vSolid;")
      .replace(
        "#include <map_fragment>",
        // A fixed 4 by 4 pattern of 16 levels.
        `ivec2 spot = ivec2(gl_FragCoord.xy) & 3;
        int level = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5)[spot.y * 4 + spot.x];
        if (vSolid < (float(level) + 0.5) / 16.0) discard;`,
      );
  };
  return material;
}

/** Flat faces, each a fan of triangles around its middle. `aRim` is the distance to the nearest edge of the face. */
export function polyGeometry(poly: Poly): THREE.BufferGeometry {
  const [position, normal, rim]: number[][] = [[], [], []];
  const middle = middleOf(poly.vertices);
  const [a, b, m, line] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Line3()];
  for (const face of poly.faces) {
    const n = outward(poly, face, middle);
    const center = middleOf(face.map((i) => poly.vertices[i]));
    m.fromArray(center);
    face.forEach((from, i) => {
      a.fromArray(poly.vertices[from]);
      b.fromArray(poly.vertices[face[(i + 1) % face.length]]);
      const away = line.set(a, b).closestPointToPoint(m, false, new THREE.Vector3()).distanceTo(m);
      // Around the face the way that makes it look outward.
      const turned =
        b
          .clone()
          .sub(a)
          .cross(m.clone().sub(a))
          .dot(new THREE.Vector3(...n)) < 0;
      const [first, second] = turned ? [b, a] : [a, b];
      position.push(...first.toArray(), ...second.toArray(), ...center);
      normal.push(...n, ...n, ...n);
      rim.push(0, 0, away);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("aRim", new THREE.Float32BufferAttribute(rim, 1));
  return g;
}

/** Each shape fills a 1×1×1 box. */
function shapeGeometry(shape: Shape): THREE.BufferGeometry {
  if (shape === "box") return new THREE.BoxGeometry(1, 1, 1);
  if (shape === "prism") return polyGeometry(PRISM);
  const g =
    shape === "sphere"
      ? new THREE.SphereGeometry(0.5, 24, 16)
      : new THREE.CylinderGeometry(shape === "cone" ? 0 : 0.5, 0.5, 1, 32, 4);
  const [at, n] = [g.getAttribute("position"), g.getAttribute("normal")];
  const rim = new Float32Array(at.count).map((_, i) => {
    if (shape === "sphere") return 9; // no edges
    if (Math.abs(n.getY(i)) > 0.99) return 0.5 - Math.hypot(at.getX(i), at.getZ(i));
    return shape === "cone" ? 0.5 + at.getY(i) : 0.5 - Math.abs(at.getY(i));
  });
  g.setAttribute("aRim", new THREE.BufferAttribute(rim, 1));
  return g;
}

/** Light added on top of what's behind it. Its brightness is in its color, so it needs no opacity. */
const glowMaterial = (map: THREE.Texture | null, extra: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    ...extra,
  });

function beamGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, 24, 8, true);
  g.translate(0, 0.5, 0);
  const y = g.getAttribute("position");
  const color = new Float32Array(y.count * 3);
  for (let i = 0; i < y.count; i++) color.fill((1 - y.getY(i)) ** 2, i * 3, i * 3 + 3);
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  return g;
}

function flatGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** In drawing order: the floor, shadows on it, solids, then light. */
const ORDER = {
  tiles: 0,
  blob: 1,
  box: 2,
  sphere: 2,
  cylinder: 2,
  cone: 2,
  prism: 2,
  ring: 5,
  beam: 6,
  ribbon: 7,
  halo: 8,
};
/** Things you can see through come after everything you can't, or they would hide it. */
export const CLEAR = 3;
export type BatchKind = keyof typeof ORDER;
const LIGHT: readonly BatchKind[] = ["blob", "ring", "beam", "ribbon", "halo"];

const matrix = new THREE.Matrix4();
const color = new THREE.Color();
const [p, q, s] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];

/** Many copies of one shape, drawn in a single call. */
export class Batch {
  readonly kind: BatchKind;
  readonly mesh: THREE.InstancedMesh;
  readonly capacity: number;
  private readonly tint: THREE.InstancedBufferAttribute | null = null;
  private readonly edge: THREE.InstancedBufferAttribute | null = null;
  private readonly glow: THREE.InstancedBufferAttribute | null = null;
  private readonly mark: THREE.InstancedBufferAttribute | null = null;
  private readonly ink: THREE.InstancedBufferAttribute | null = null;

  constructor(kind: BatchKind, geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    this.kind = kind;
    this.capacity = capacity;
    if (!LIGHT.includes(kind)) {
      const attribute = (name: string, size: number) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
        a.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute(name, a);
        return a;
      };
      this.tint = attribute("aTint", 4);
      this.edge = attribute("aEdge", 4);
      this.glow = attribute("aGlow", 1);
      if (kind === "tiles" || kind === "box") {
        this.mark = attribute("aMark", 4);
        this.ink = attribute("aMarkColor", 3);
      }
    }
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    if (!this.tint) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  put(i: number, at: readonly number[], turned: readonly number[], size: readonly number[]): void {
    matrix.compose(p.fromArray(at), q.fromArray(turned), s.fromArray(size));
    this.mesh.setMatrixAt(i, matrix);
  }

  /** How a box looks. Colors are hex. */
  dress(i: number, fill: string, opacity: number, edge: string, strength: number, glow: number): void {
    color.set(fill);
    this.tint!.setXYZW(i, color.r, color.g, color.b, opacity);
    color.set(edge);
    this.edge!.setXYZW(i, color.r, color.g, color.b, strength * opacity);
    this.glow!.setX(i, glow);
  }

  /** The picture on a box, or only on its top if `top`. */
  stamp(i: number, { mark, markColor = "#FFFFFF", flow = 0, facing }: Material, top: boolean): void {
    this.mark!.setXYZW(i, mark ? MARKS.indexOf(mark) : -1, turnOf({ facing }), flow, top ? 1 : 0);
    if (!mark) return;
    color.set(markColor);
    this.ink!.setXYZ(i, color.r, color.g, color.b);
  }

  /** How bright a light is, or how dark a shadow. */
  shine(i: number, hex: string, brightness: number): void {
    this.mesh.setColorAt(i, color.set(hex).multiplyScalar(brightness));
  }

  /** Sends the first `count` to the graphics card. */
  commit(count: number): void {
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (!count) return;
    for (const a of [
      this.mesh.instanceMatrix,
      this.mesh.instanceColor,
      this.tint,
      this.edge,
      this.glow,
      this.mark,
      this.ink,
    ])
      if (a) a.needsUpdate = true;
  }
}

/** Shapes, materials, pictures and batches that all the viewports of a stage share. */
export class Shared {
  private readonly textures = {
    halo: paint((x, y) => Math.max(0, 1 - Math.hypot(x, y)) ** 2.5),
    ring: paint((x, y) => {
      const r = Math.hypot(x, y);
      return Math.exp(-(((r - 0.72) / 0.05) ** 2)) + 0.35 * Math.exp(-(((r - 0.72) / 0.16) ** 2)) * rise(1, 0.85, r);
    }),
    /** A soft line along x. */
    ribbon: paint((_, y) => Math.max(0, 1 - Math.abs(y)) ** 2.5),
    blob: paint((x, y) =>
      rise(1, 0.35, Math.hypot(Math.max(0, Math.abs(x) - 0.35), Math.max(0, Math.abs(y) - 0.35)) + 0.35),
    ),
  };
  private readonly geometries = {
    halo: new THREE.PlaneGeometry(1, 1),
    flat: flatGeometry(),
    beam: beamGeometry(),
  };
  private readonly marks = markAtlas();
  /** Seconds, for marks that slide. */
  readonly clock = { value: 0 };
  private readonly box = boxMaterial({ value: this.marks }, this.clock);
  private readonly facet = facetMaterial();
  private readonly shadow = shadowMaterial();
  /** For any solid with flat faces, solid or see-through. */
  readonly mesh = {
    solid: facetMaterial({ side: THREE.DoubleSide }),
    clear: facetMaterial({ side: THREE.DoubleSide, depthWrite: false }),
  };
  private readonly materials: Record<BatchKind, THREE.Material> = {
    tiles: this.box,
    box: this.box,
    sphere: this.facet,
    cylinder: this.facet,
    cone: this.facet,
    prism: this.facet,
    ribbon: glowMaterial(this.textures.ribbon, { side: THREE.DoubleSide }),
    halo: glowMaterial(this.textures.halo),
    ring: glowMaterial(this.textures.ring),
    beam: glowMaterial(null, { vertexColors: true, side: THREE.DoubleSide }),
    // Darkens what's behind it by its own brightness.
    blob: new THREE.MeshBasicMaterial({
      map: this.textures.blob,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.OneMinusSrcColorFactor,
    }),
  };
  private readonly spare: Batch[] = [];
  private readonly made = new Set<Batch>();

  /** A batch with room for `count`: one that's no longer needed, if there is one. */
  take(kind: BatchKind, count: number): Batch {
    const i = this.spare.findIndex((b) => b.kind === kind && b.capacity >= count);
    if (i >= 0) return this.spare.splice(i, 1)[0];
    const capacity = 2 ** Math.ceil(Math.log2(Math.max(8, count)));
    const g = this.geometries;
    // A shape has its own geometry in every batch, because that's where three.js keeps what differs from box to box.
    const geometry =
      kind === "beam" ? g.beam
      : kind === "halo" || kind === "ribbon" ? g.halo
      : kind === "ring" || kind === "blob" ? g.flat
      : shapeGeometry(kind === "tiles" ? "box" : kind); // prettier-ignore
    const batch = new Batch(kind, geometry, this.materials[kind], capacity);
    batch.mesh.customDepthMaterial = this.shadow;
    this.made.add(batch);
    return batch;
  }

  /** A batch of one, for a shape that nothing else has. Give it back with `destroy`. */
  single(poly: Poly): Batch {
    const batch = new Batch("prism", polyGeometry(poly), this.mesh.solid, 1);
    batch.mesh.customDepthMaterial = this.shadow;
    this.made.add(batch);
    return batch;
  }

  destroy(batch: Batch): void {
    batch.mesh.removeFromParent();
    batch.mesh.dispose();
    batch.mesh.geometry.dispose();
    this.made.delete(batch);
  }

  give(batch: Batch): void {
    batch.mesh.removeFromParent();
    batch.mesh.count = 0;
    this.spare.push(batch);
  }

  /**
   * three.js keeps one lookup picture for all standard materials, for as long as the page is open. It remembers every
   * renderer that used it, so without this a closed stage could never be cleaned up. Another stage just loads it again.
   */
  release(renderer: THREE.WebGLRenderer): void {
    for (const material of [this.box, this.facet, this.mesh.solid, this.mesh.clear]) {
      const { uniforms } = renderer.properties.get(material) as { uniforms?: Record<string, THREE.IUniform> };
      (uniforms?.dfgLUT?.value as THREE.Texture | null | undefined)?.dispose();
    }
  }

  dispose(): void {
    for (const b of this.made) {
      b.mesh.dispose();
      b.mesh.geometry.dispose();
    }
    for (const g of Object.values(this.geometries)) g.dispose();
    for (const m of new Set([...Object.values(this.materials), ...Object.values(this.mesh), this.shadow])) m.dispose();
    this.marks.dispose();
    for (const t of Object.values(this.textures)) t.dispose();
    this.made.clear();
    this.spare.length = 0;
  }
}

/** A batch in one scene that swaps itself for a bigger one when it runs out of room. */
export class GrowingBatch {
  private readonly shared: Shared;
  private readonly scene: THREE.Scene;
  private readonly kind: BatchKind;
  private readonly order: number;
  private batch: Batch | null = null;

  constructor(shared: Shared, scene: THREE.Scene, kind: BatchKind, order = ORDER[kind]) {
    this.order = order;
    this.shared = shared;
    this.scene = scene;
    this.kind = kind;
  }

  /** With room for `count`. Anything put in it before may be gone. */
  room(count: number): Batch | null {
    if (count === 0 && !this.batch) return null;
    if (!this.batch || this.batch.capacity < count) {
      if (this.batch) this.shared.give(this.batch);
      this.batch = this.shared.take(this.kind, count);
      this.batch.mesh.renderOrder = this.order;
      this.scene.add(this.batch.mesh);
    }
    return this.batch;
  }

  release(): void {
    if (this.batch) this.shared.give(this.batch);
    this.batch = null;
  }
}
