import { TICK } from "./flow.js"
import { displace, follow, rng, signal } from "./lineage.js"
import { MG, N, SPAN, contract, roots } from "./spectra.js"

const TAU = Math.PI * 2
const PER_PIXEL = 6 // eigenvalues per pixel of leaf
const GAIN = 1.3 // how solid a leaf reads
const FILL = 1.5 // seconds over which a leaf's sap leaves the branch
const CROSS = 1.3 // seconds the sap needs to reach the far side

// ------------------------------------------------------------------ shaders
//
// Every mark is one grain, a single pixel blended over the last, so n grains
// leave ink 1 - (1 - a)^n. One texture changes per frame, with a row per leaf:
// its polynomial, pose, colours and clock.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
uniform sampler2D leaves;
vec4 row(int leaf, int k) { return texelFetch(leaves, ivec2(k, leaf), 0); }
vec2 mul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
float hash(float n) { return fract(sin(n) * 43758.5453); }
`

// One solve per point of the (t1, t2) torus, started from last frame's roots.
const SOLVE = `${HEAD}
uniform sampler2DArray fields;
in vec4 torus; // cos t1, sin t1, arg t2, leaf
in vec4 z01, z23, z45;
in vec3 r0, r1;
out vec4 o01, o23, o45;
out vec3 s0, s1;
void main() {
  int leaf = int(torus.w);
  vec2 t1 = torus.xy, t2 = vec2(cos(torus.z), sin(torus.z)), t3 = mul(t1, t2), c[6], z[6];
  for (int k = 0; k < 6; k++) {
    vec4 a = row(leaf, 2 * k), b = row(leaf, 2 * k + 1);
    c[k] = a.xy + mul(t1, a.zw) + mul(t2, b.xy) + mul(t3, b.zw);
  }
  z[0] = z01.xy; z[1] = z01.zw; z[2] = z23.xy; z[3] = z23.zw; z[4] = z45.xy; z[5] = z45.zw;
  bool cold = z[0] == vec2(0.0) && z[1] == vec2(0.0);
  if (cold) for (int k = 0; k < 6; k++) { float a = 0.4 + 1.0471976 * float(k); z[k] = 1.6 * vec2(cos(a), sin(a)); }
  int limit = cold ? 60 : 3;
  for (int it = 0; it < limit; it++)
    for (int i = 0; i < 6; i++) {
      vec2 p = vec2(1.0, 0.0), d = vec2(0.0), s = vec2(0.0);
      for (int k = 5; k >= 0; k--) { d = mul(d, z[i]) + p; p = mul(p, z[i]) + c[k]; }
      vec2 w = mul(p, vec2(d.x, -d.y)) / max(dot(d, d), 1e-20);
      for (int j = 0; j < 6; j++) if (j != i) { vec2 u = z[i] - z[j]; s += vec2(u.x, -u.y) / max(dot(u, u), 1e-12); }
      vec2 e = vec2(1.0, 0.0) - mul(w, s);
      z[i] -= mul(w, vec2(e.x, -e.y)) / max(dot(e, e), 1e-12);
    }
  float reach[6];
  if (cold) {
    vec4 pose = row(leaf, 14);
    for (int k = 0; k < 6; k++) {
      vec4 f = texture(fields, vec3((z[k] - pose.xy) / row(leaf, 13).w / ${(2 * SPAN).toFixed(3)} + 0.5, float(leaf)));
      reach[k] = f.w > 0.5 ? f.z : -1.0;
    }
    s0 = vec3(reach[0], reach[1], reach[2]); s1 = vec3(reach[3], reach[4], reach[5]);
  } else { s0 = r0; s1 = r1; }
  o01 = vec4(z[0], z[1]); o23 = vec4(z[2], z[3]); o45 = vec4(z[4], z[5]);
}`

const LEAF = `${HEAD}
uniform sampler2DArray fields;
uniform vec3 hues[12];
uniform vec2 size;
uniform float time, alpha, which;
in vec4 torus;
in vec2 z;
in float reach; // when sap would arrive here, 0 at the stem and 1 at the far side; -1 off the body
out vec4 ink;
void main() {
  int leaf = int(torus.w);
  vec4 pose = row(leaf, 12), stem = row(leaf, 13), clock = row(leaf, 14);
  vec2 u = (z - clock.xy) / stem.w;
  float seed = hash(float(gl_VertexID) * 0.137 + which * 7.31),
        front = (time - clock.z - ${FILL.toFixed(2)} * seed) / ${CROSS.toFixed(2)},
        back = reach - front;
  gl_PointSize = 1.0;
  if (reach < 0.0 || front < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (back > 0.0) // still under way: walk back upstream from where it will settle
    for (int k = 0; k < 28; k++) {
      vec2 v = texture(fields, vec3(u / ${(2 * SPAN).toFixed(3)} + 0.5, float(leaf))).xy * back / 28.0;
      u += v * min(1.0, 0.09 / max(length(v), 1e-6));
    }
  vec2 w = u - (stem.xy - clock.xy) / stem.w;
  w.x *= row(leaf, 15).y;
  vec2 p = pose.xy + mul(pose.zw, w);
  gl_Position = vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0);
  int hue = int(row(leaf, 15).x);
  float g = 0.5 + 0.5 * (torus.x * cos(clock.w) + torus.y * sin(clock.w));
  ink = vec4(mix(hues[2 * hue + 1], hues[2 * hue], g), 1.0) * alpha;
}`

const WOOD = `${HEAD}
uniform sampler2D track;
uniform vec3 stemInk;
uniform vec2 size;
uniform float time, alpha;
in vec4 place; // where it settles, its lane, time under way
in float born;
out vec4 ink;
void main() {
  float age = time - born, tick = age / ${TICK.toFixed(6)};
  gl_PointSize = 1.0;
  if (age < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 p = place.xy;
  if (age < place.w) {
    ivec2 at = ivec2(int(place.z), int(tick));
    p = size.y * mix(texelFetch(track, at, 0).xy, texelFetch(track, at + ivec2(0, 1), 0).xy, fract(tick));
  }
  gl_Position = vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0.0, 1.0);
  ink = vec4(stemInk, 1.0) * alpha;
}`

const GRAIN = `#version 300 es
precision mediump float;
in vec4 ink;
out vec4 color;
void main() { color = ink; }`

function program(gl, vertex, attributes, varyings) {
  const p = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, varyings ? "#version 300 es\nvoid main() {}" : GRAIN],
  ]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(p, s)
  }
  attributes.forEach((name, i) => gl.bindAttribLocation(p, i, name))
  if (varyings) gl.transformFeedbackVaryings(p, varyings, gl.INTERLEAVED_ATTRIBS)
  gl.linkProgram(p)
  return { p }
}

// Asking a program anything waits for its compiler, so this runs once that is done.
function link(gl, program) {
  const { p } = program
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(
      [p, ...gl.getAttachedShaders(p)]
        .map((o, i) => (i ? gl.getShaderInfoLog(o) : gl.getProgramInfoLog(o)))
        .join("\n"),
    )
  program.uniforms = {}
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(p, i)
    program.uniforms[name.replace("[0]", "")] = gl.getUniformLocation(p, name)
  }
}

function dataTexture(gl, w, h, format = gl.RGBA32F) {
  const t = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  return t
}

// ------------------------------------------------------------------ branch

// wood is what grow() yields first; skip starts the clock at a later second.
export function createBranch(canvas, wood, skip = 0) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: true,
    powerPreference: "low-power",
  })
  if (!gl) return null
  const { width: w, height: h } = canvas,
    { leaves, nodes, joints } = wood,
    rand = rng(1),
    settled = Math.max(...leaves.map((l) => l.start)) + 1 + FILL + CROSS

  // -------------------------------------------------------------- buffers
  const ROW = 16,
    rows = new Float32Array(4 * ROW * leaves.length),
    track = dataTexture(gl, wood.lanes, wood.ticks, gl.RG32F),
    leafTex = dataTexture(gl, ROW, leaves.length),
    fields = gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, track)
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, wood.lanes, wood.ticks, gl.RG, gl.FLOAT, wood.track)
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, fields)
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, MG, MG, leaves.length)
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v)

  const solve = program(
      gl,
      SOLVE,
      ["torus", "z01", "z23", "z45", "r0", "r1"],
      ["o01", "o23", "o45", "s0", "s1"],
    ),
    leafInk = program(gl, LEAF, ["torus", "z", "reach"]),
    woodInk = program(gl, WOOD, ["place", "born"]),
    programs = [solve, leafInk, woodInk],
    parallel = gl.getExtension("KHR_parallel_shader_compile")

  const buffer = (data, usage) => {
    const b = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, b)
    gl.bufferData(gl.ARRAY_BUFFER, data, usage)
    return b
  }
  const layout = (...pointers) => {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    pointers.forEach(([b, n, stride, offset], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, offset)
    })
    gl.bindVertexArray(null)
    return vao
  }
  const grains = buffer(wood.grains, gl.STATIC_DRAW),
    woodVao = layout([grains, 4, 20, 0], [grains, 1, 20, 16])

  // 18 floats per solve: six roots, then when sap reaches each
  const STATE = 72,
    solvesFor = (R, area) => Math.ceil((area * (R * h) ** 2 * PER_PIXEL) / N),
    capacity = leaves.reduce((n, l) => n + solvesFor(l.R, 3.2), 0),
    torus = buffer(16 * capacity, gl.STATIC_DRAW),
    state = [0, 1].map(() => buffer(STATE * capacity, gl.DYNAMIC_COPY)),
    solveVao = state.map((b) =>
      layout(
        [torus, 4, 16, 0],
        [b, 4, STATE, 0],
        [b, 4, STATE, 16],
        [b, 4, STATE, 32],
        [b, 3, STATE, 48],
        [b, 3, STATE, 60],
      ),
    ),
    rootVao = state.map((b) =>
      Array.from({ length: N }, (_, k) =>
        layout([torus, 4, 16, 0], [b, 2, STATE, 8 * k], [b, 1, STATE, 48 + 4 * k]),
      ),
    ),
    feedback = gl.createTransformFeedback()
  let solves = 0,
    flip = 0

  // -------------------------------------------------------------- one frame
  let t = skip,
    linked = false,
    alive = 0
  for (const n of nodes) Object.assign(n, { p: signal(t), v: [0, 0, 0, 0] })

  function move(t, dt) {
    follow(nodes, signal(t), dt)
    leaves.forEach((leaf, i) => {
      if (!leaf.body) return
      const { body: b, stem, x, y, heading } = leaf,
        Q = rows.subarray(4 * ROW * i, 4 * ROW * i + 8 * N),
        angle = leaf.rest + heading
      contract(b.P, b, displace(b.give, nodes[leaf.node].p), Q)
      roots(Q, b.stem.a1, b.stem.a2, stem)
      rows.set(
        [
          x * h,
          y * h,
          leaf.R * h * Math.cos(angle),
          leaf.R * h * Math.sin(angle),
          stem[2 * leaf.root],
          stem[2 * leaf.root + 1],
          0,
          b.R,
          b.cx,
          b.cy,
          leaf.start,
          (TAU * t) / 17 - 0.5 * leaf.start,
          leaf.clade % 6,
          b.mirror,
          0,
          0,
        ],
        4 * ROW * i + 8 * N,
      )
    })
  }

  let hues, stemInk
  function draw(t) {
    gl.viewport(0, 0, w, h)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, leafTex)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW, leaves.length, gl.RGBA, gl.FLOAT, rows)

    if (solves) {
      gl.useProgram(solve.p)
      gl.uniform1i(solve.uniforms.leaves, 0)
      gl.uniform1i(solve.uniforms.fields, 2)
      gl.enable(gl.RASTERIZER_DISCARD)
      gl.bindVertexArray(solveVao[flip])
      gl.bindBuffer(gl.ARRAY_BUFFER, null)
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback)
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, state[1 - flip])
      gl.beginTransformFeedback(gl.POINTS)
      gl.drawArrays(gl.POINTS, 0, solves)
      gl.endTransformFeedback()
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null)
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
      gl.disable(gl.RASTERIZER_DISCARD)
      flip = 1 - flip
    }

    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const common = ({ p, uniforms: u }, alpha) => {
      gl.useProgram(p)
      gl.uniform1i(u.leaves, 0)
      gl.uniform1i(u.track, 1)
      gl.uniform1i(u.fields, 2)
      gl.uniform2f(u.size, w, h)
      gl.uniform1f(u.time, t)
      gl.uniform1f(u.alpha, alpha)
      gl.uniform3fv(u.hues, hues)
      gl.uniform3fv(u.stemInk, stemInk)
    }
    common(woodInk, 0.45)
    gl.bindVertexArray(woodVao)
    gl.drawArrays(gl.POINTS, 0, wood.grains.length / 5)
    if (solves) {
      common(leafInk, 1 - Math.exp(-GAIN / PER_PIXEL))
      for (let k = 0; k < N; k++) {
        gl.uniform1f(leafInk.uniforms.which, k)
        gl.bindVertexArray(rootVao[flip][k])
        gl.drawArrays(gl.POINTS, 0, solves)
      }
    }
    gl.bindVertexArray(null)
  }

  return {
    settled,
    // False while the driver is still compiling, where it can say so without blocking.
    ready() {
      if (linked) return true
      if (
        parallel &&
        !programs.every(({ p }) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))
      )
        return false
      programs.forEach((p) => link(gl, p))
      return (linked = true)
    },
    // Takes one leaf from grow(); it hangs from the end of its twig by the root
    // that was farthest from the centre.
    leaf({ i, field, ...b }) {
      const leaf = leaves[i],
        { stem } = b,
        z = roots(contract(b.P, b, [0, 0, 0, 0]), stem.a1, stem.a2, new Float64Array(2 * N)),
        miss = (q) => Math.hypot(z[2 * q] - stem.x, z[2 * q + 1] - stem.y),
        end = joints[leaf.joint]
      Object.assign(leaf, {
        body: b,
        stem: z,
        root: [0, 1, 2, 3, 4, 5].reduce((p, q) => (miss(q) < miss(p) ? q : p)),
        rest: -Math.atan2(b.cy - stem.y, b.mirror * (b.cx - stem.x)),
        heading: Math.atan2(leaf.y - end.y, leaf.x - end.x),
        x: end.x,
        y: end.y,
      })
      gl.activeTexture(gl.TEXTURE2)
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, MG, MG, 1, gl.RGBA, gl.FLOAT, field)
      const count = Math.min(solvesFor(leaf.R, b.area), solvesFor(leaf.R, 3.2)),
        points = new Float32Array(4 * count)
      for (let k = 0; k < count; k++) {
        const a = rand() * TAU
        points.set([Math.cos(a), Math.sin(a), rand() * TAU, i], 4 * k)
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, torus)
      gl.bufferSubData(gl.ARRAY_BUFFER, 16 * solves, points)
      solves += count
      alive++
    },
    grown: () => alive === leaves.length,
    tint(palette) {
      hues = new Float32Array(36)
      palette.pairs.flat().forEach((c, i) => hues.set(c, 3 * i))
      stemInk = new Float32Array(palette.ink)
    },
    frame(dt) {
      // a leaf that was bred late still fills from its stem
      for (const l of leaves) if (!l.body) l.start = Math.max(l.start, t + 0.05)
      for (let left = dt; left > 0; left -= 1 / 60)
        move((t += Math.min(left, 1 / 60)), Math.min(left, 1 / 60))
      draw(t)
      return t
    },
    destroy: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  }
}
