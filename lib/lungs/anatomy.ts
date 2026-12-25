/**
 * Simple shapes for the chest: two lungs, one airway and a heart. Lungs and heart are implicit
 * surfaces turned into meshes, and the airway is a tube that rests on the front of the lungs, the
 * way the logo draws it. Units are arbitrary, with the lungs about two units tall.
 */

type Vec = [number, number, number];

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Each vertex holds position, normal and one extra number. */
export type Mesh = { vertices: number[]; indices: number[] };

const smoothMax = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

/** Negative inside a lung. `x` grows from the middle of the chest to the ribs. */
function lung([x, y, z]: Vec): number {
  const t = Math.max((y + 1.1) / 2.05, 0);
  const center = 0.56 - 0.17 * t;
  const side = x > center ? 1.05 : 0.88;
  const across = Math.abs((x - center) / (0.46 * side)) ** 2.4;
  const body = (across + Math.abs(z / 0.46) ** 2.2 + t ** 2.7) ** (1 / 2.4) - 1;
  const floor = -0.92 + 0.2 * Math.max(1 - ((x - 0.42) / 0.62) ** 2, 0);
  return smoothMax(body * 0.42, (floor - y) * 0.8, 0.3);
}

/** The heart as an egg that leans to the left side of the chest, with the atria on top. */
function heart([x, y, z]: Vec): number {
  const along = x * 0.5 - y * 0.866;
  const wide = x * 0.866 + y * 0.5;
  const r = 0.74 - 0.26 * along;
  const egg = Math.hypot(wide / r, z / (r * 0.92), along / 1.02) - 1;
  const top = Math.hypot(x + 0.16, y - 0.62, z + 0.1) / 0.56 - 1;
  const h = Math.max(0.4 - Math.abs(egg - top), 0) / 0.4;
  return Math.min(egg, top) - (h * h * 0.4) / 4;
}

/** Walks from a point inside the shape to its surface in every direction. */
function skin(shape: (p: Vec) => number, middle: Vec, rings: number, spokes: number): Mesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j <= spokes; j++) {
      const a = (i / rings) * Math.PI;
      const b = (j / spokes) * Math.PI * 2;
      const dir: Vec = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      let near = 0;
      let far = 1.8;
      for (let k = 0; k < 22; k++) {
        const half = (near + far) / 2;
        if (shape(add(middle, dir, half)) < 0) near = half;
        else far = half;
      }
      const p = add(middle, dir, near);
      const slope = (axis: number) => {
        const step: Vec = [0, 0, 0];
        step[axis] = 0.015;
        return shape(add(p, step)) - shape(add(p, step, -1));
      };
      vertices.push(...p, ...unit([slope(0), slope(1), slope(2)]), 0);
    }
  const row = spokes + 1;
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < spokes; j++) {
      const at = i * row + j;
      indices.push(at, at + 1, at + row, at + 1, at + row + 1, at + row);
    }
  return { vertices, indices };
}

function join(meshes: Mesh[]): Mesh {
  const out: Mesh = { vertices: [], indices: [] };
  for (const mesh of meshes) {
    const start = out.vertices.length / 7;
    for (const v of mesh.vertices) out.vertices.push(v);
    for (const i of mesh.indices) out.indices.push(i + start);
  }
  return out;
}

const mirror = (mesh: Mesh): Mesh => ({
  vertices: mesh.vertices.map((v, i) => (i % 7 === 0 || i % 7 === 3 ? -v : v)),
  indices: mesh.indices,
});

export function lungs(): Mesh {
  const right = skin(lung, [0.52, -0.2, 0], 80, 96);
  return join([mirror(right), right]);
}

export const heartMesh = () => skin(heart, [0, 0, 0], 64, 80);

/** Smooth tube through some points, with round ends. The extra number is the distance travelled. */
function tube(points: Vec[], radius: number, travelled: number): Mesh & { end: number } {
  const steps = 16 * (points.length - 1);
  const path: Vec[] = [];
  for (let s = 0; s <= steps; s++) {
    const k = Math.min(Math.floor(s / 16), points.length - 2);
    const t = s / 16 - k;
    const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map(
      (n) => points[Math.max(0, Math.min(points.length - 1, n))]
    );
    path.push(
      b.map(
        (_, i) =>
          0.5 *
          (2 * b[i] +
            (c[i] - a[i]) * t +
            (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t +
            (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3)
      ) as Vec
    );
  }
  const vertices: number[] = [];
  const indices: number[] = [];
  const sides = 24;
  let way = travelled;
  const ring = (at: Vec, dir: Vec, r: number, lean: number) => {
    const u = unit(cross(dir, [0, 0, 1]));
    const v = cross(dir, u);
    for (let i = 0; i <= sides; i++) {
      const w = (i / sides) * Math.PI * 2;
      const n = add([u[0] * Math.cos(w), u[1] * Math.cos(w), u[2] * Math.cos(w)], v, Math.sin(w));
      vertices.push(...add(at, n, r), ...unit(add(n, dir, lean)), way);
    }
  };
  path.forEach((p, s) => {
    const before = path[Math.max(s - 1, 0)];
    const dir = unit(add(path[Math.min(s + 1, steps)], before, -1));
    if (s) way += Math.hypot(...add(p, before, -1));
    ring(p, dir, radius, 0);
    if (s === steps)
      for (let c = 1; c <= 6; c++) {
        const a = (c / 6) * (Math.PI / 2);
        ring(
          add(p, dir, radius * Math.sin(a)),
          dir,
          radius * Math.cos(a),
          Math.tan(Math.min(a, 1.5))
        );
      }
  });
  const row = sides + 1;
  for (let s = 0; s < vertices.length / 7 / row - 1; s++)
    for (let i = 0; i < sides; i++) {
      const at = s * row + i;
      indices.push(at, at + 1, at + row, at + 1, at + row + 1, at + row);
    }
  return { vertices, indices, end: way };
}

/** Trachea and one bronchus per lung, with a small fork at the end. */
export function airway(): Mesh & { fork: number; reach: number } {
  // Rests the tube on the front of the lung.
  const front = (x: number, y: number): Vec => {
    let near = 0;
    let far = 1;
    if (lung([x, y, 0]) > 0) return [x, y, 0.2];
    for (let k = 0; k < 20; k++) {
      const half = (near + far) / 2;
      if (lung([x, y, half]) < 0) near = half;
      else far = half;
    }
    return [x, y, near];
  };
  const trachea = tube(
    [
      [0, 2.6, 0.26],
      [0, 1.4, 0.26],
      [0, 0.52, 0.26],
    ],
    0.074,
    0
  );
  const main = tube(
    [[0, 0.56, 0.26], [0.12, 0.36, 0.3], front(0.34, 0.2), front(0.52, -0.06)],
    0.06,
    trachea.end
  );
  const up = tube(
    [front(0.33, 0.21), front(0.46, 0.28), front(0.56, 0.4)],
    0.043,
    trachea.end + 0.42
  );
  const down = tube([front(0.52, -0.06), front(0.6, -0.26), front(0.62, -0.48)], 0.045, main.end);
  const side = [main, up, down];
  return {
    ...join([trachea, ...side, ...side.map(mirror)]),
    fork: trachea.end,
    reach: down.end,
  };
}
