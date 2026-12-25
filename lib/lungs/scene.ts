import { airAt, squeezeAt, type Vitals } from "../breath.ts";
import { airway, heartMesh, lungs, type Mesh } from "./anatomy.ts";

/** Lungs, airway and heart in soft matte colours, drawn with plain WebGL2. */

const VERTEX = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in float aWay;
uniform mat4 uView; uniform float uAir; uniform float uYaw; uniform vec4 uPlace; uniform float uTilt;
out vec3 vNormal; out vec3 vPos; out vec3 vRest; out float vWay;
vec3 turn(vec3 p){ float c = cos(uYaw), s = sin(uYaw); return vec3(c*p.x + s*p.z, p.y, c*p.z - s*p.x); }
void main(){
  float c = cos(uTilt), s = sin(uTilt);
  mat3 tilt = mat3(c, s, 0., -s, c, 0., 0., 0., 1.);
  vec3 p = tilt * aPos * uPlace.w + uPlace.xyz;
  vRest = p;
  float w = smoothstep(.75, -.7, p.y);
  p.x *= 1. + uAir * .09 * w; p.z *= 1. + uAir * .12 * w; p.y -= uAir * .15 * w * w;
  vPos = turn(p); vNormal = turn(tilt * aNormal); vWay = aWay;
  gl_Position = uView * vec4(vPos, 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal; in vec3 vPos; in vec3 vRest; in float vWay; out vec4 color;
uniform vec3 uColor; uniform vec3 uShade; uniform vec3 uEye; uniform vec3 uHeart; uniform float uKind;
uniform float uFront; uniform float uGlow;
void main(){
  vec3 n = normalize(vNormal), e = normalize(uEye - vPos);
  float light = dot(n, normalize(vec3(-.45, .7, .65))) * .5 + .5;
  vec3 c = mix(uShade, uColor, smoothstep(.12, .78, light));
  c += vec3(1., .97, .94) * .1 * smoothstep(.72, 1., light);
  float edge = pow(1. - max(dot(n, e), 0.), 3.);
  c = mix(c, vec3(1., .95, .92), edge * .35);
  if (uKind < .5) {
    // Soft contact shadow under the heart.
    float d = length((vRest - uHeart) * vec3(1., 1., .55));
    c = mix(mix(uShade, c, .35), c, smoothstep(.2, .5, d));
  } else if (uKind < 1.5) {
    c = mix(c, vec3(1.), exp(-pow((vWay - uFront) / .24, 2.)) * uGlow);
  }
  color = vec4(c, 1.);
}`;

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name)!;
  };
  return { program, at };
}

function upload(gl: WebGL2RenderingContext, mesh: Mesh) {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.indices), gl.STATIC_DRAW);
  [3, 3, 1].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 28, i * 12);
  });
  return { array, count: mesh.indices.length };
}

const EYE = [0, 0, 8];
/** What the picture shows from top to bottom, in the units of the lungs. */
const TOP = 1.62;
const BOTTOM = -1.3;
const WIDTH = 2.5;

function camera(aspect: number): Float32Array {
  const tall = Math.max(TOP - BOTTOM, WIDTH / aspect);
  const middle = (TOP + BOTTOM) / 2;
  const f = (EYE[2] * 2) / tall;
  const [near, far] = [4, 12];
  const a = (far + near) / (near - far);
  const b = (2 * far * near) / (near - far);
  // prettier-ignore
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, a, -1,
    0, -f * middle, -a * EYE[2] + b, EYE[2],
  ]);
}

const HEART = [0.07, -0.3, 0.46];

export type LungScene = {
  /** Draws a moment. `breath` and `beat` go from 0 to 1, `clock` drives the slow sway. */
  draw(vitals: Vitals, breath: number, beat: number, clock: number): void;
  turn(angle: number): void;
};

export function createLungs(canvas: HTMLCanvasElement): LungScene {
  const gl = canvas.getContext("webgl2", { antialias: true });
  if (!gl) throw new Error("WebGL2");
  const { program, at } = compile(gl);
  const tubes = airway();
  const [lungMesh, tubeMesh, heart] = [lungs(), tubes, heartMesh()].map((m) => upload(gl, m));
  let drag = 0;

  const paint = (
    mesh: typeof heart,
    kind: number,
    color: number[],
    shade: number[],
    place: number[]
  ) => {
    gl.uniform1f(at("uKind"), kind);
    gl.uniform3fv(at("uColor"), color);
    gl.uniform3fv(at("uShade"), shade);
    gl.uniform4fv(at("uPlace"), place);
    gl.uniform1f(at("uTilt"), 0);
    gl.bindVertexArray(mesh.array);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  };

  return {
    turn(angle) {
      drag = Math.max(-1, Math.min(1, drag + angle));
    },
    draw(vitals, breath, beat, clock) {
      const ratio = Math.min(devicePixelRatio, 2);
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (!width || !height) return;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const { inhale, volume, peep } = vitals;
      const air = airAt(breath, inhale) * (0.55 + volume / 900) + Math.min(peep, 20) * 0.012;
      const out = breath >= inhale;
      const t = out ? (breath - inhale) / (1 - inhale) : breath / inhale;

      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(program);
      gl.uniformMatrix4fv(at("uView"), false, camera(width / height));
      gl.uniform3fv(at("uEye"), EYE);
      gl.uniform3fv(at("uHeart"), HEART);
      gl.uniform1f(at("uAir"), air);
      gl.uniform1f(at("uYaw"), drag + Math.sin(clock * 0.4) * 0.24);
      gl.uniform1f(at("uFront"), 1 + (out ? 1 - t * 1.6 : t) * (tubes.reach - 0.8));
      gl.uniform1f(at("uGlow"), out ? 0.35 : 0.8);

      paint(lungMesh, 0, [0.937, 0.718, 0.682], [0.784, 0.498, 0.471], [0, 0, 0, 1]);
      paint(tubeMesh, 1, [0.76, 0.86, 0.85], [0.42, 0.58, 0.59], [0, 0, 0, 1]);
      const size = 0.265 * (1 - 0.13 * squeezeAt(beat, vitals.heart));
      paint(heart, 2, [0.757, 0.286, 0.267], [0.5, 0.145, 0.153], [...HEART, size]);
    },
  };
}
