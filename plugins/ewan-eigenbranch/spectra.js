// The spectrum of a 6x6 matrix family A(t1, t2) as both free entries run round
// their circles, after Simone Conradi's Eigenfish.
//
// det(zI - A) is affine in any single entry, so over the two free entries and
// the two entries that move it is multilinear: 16 fixed polynomials per
// creature, contracted each frame, give the exact spectrum with no refit.

export const N = 6
const TAU = Math.PI * 2

// Characteristic polynomial by Faddeev-LeVerrier: 7 complex coefficients, c[k] of z^k.
function charpoly(A) {
  let M = new Float64Array(2 * N * N),
    T = new Float64Array(2 * N * N)
  const c = new Float64Array(2 * (N + 1))
  c[2 * N] = 1
  for (let k = 1; k <= N; k++) {
    // T <- M + c[N-k+1] I, then M <- A T and c[N-k] = -trace(M) / k
    T.set(M)
    for (let i = 0; i < N; i++) {
      T[2 * (i * N + i)] += c[2 * (N - k + 1)]
      T[2 * (i * N + i) + 1] += c[2 * (N - k + 1) + 1]
    }
    let tr = 0,
      ti = 0
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        let sr = 0,
          si = 0
        for (let l = 0; l < N; l++) {
          const p = 2 * (i * N + l),
            q = 2 * (l * N + j)
          sr += A[p] * T[q] - A[p + 1] * T[q + 1]
          si += A[p] * T[q + 1] + A[p + 1] * T[q]
        }
        M[2 * (i * N + j)] = sr
        M[2 * (i * N + j) + 1] = si
        if (i === j) {
          tr += sr
          ti += si
        }
      }
    c[2 * (N - k)] = -tr / k
    c[2 * (N - k) + 1] = -ti / k
  }
  return c
}

// Polynomial s multiplies the product of the entries whose bits are set in s.
export function multilinear(A, entries) {
  const out = []
  for (let s = 0; s < 1 << entries.length; s++) {
    const B = Float64Array.from(A)
    entries.forEach((e, i) => (B[2 * e] += (s >> i) & 1))
    out.push(charpoly(B))
  }
  for (let i = 0; i < entries.length; i++)
    for (let s = 0; s < out.length; s++)
      if ((s >> i) & 1) out[s].forEach((_, k) => (out[s][k] -= out[s ^ (1 << i)][k]))
  return out
}

// P + d1 P' + d2 P'' + d1 d2 P''' for each power of (t1, t2), radii folded in.
// Q holds, for every k < 6, the four complex terms 1, t1, t2, t1 t2.
export function contract(P, g, d, Q = new Float32Array(8 * N)) {
  const [ar, ai, br, bi] = d,
    cr = ar * br - ai * bi,
    ci = ar * bi + ai * br
  for (let t = 0; t < 4; t++) {
    const scale = (t & 1 ? g.r1 : 1) * (t & 2 ? g.r2 : 1),
      [p, pa, pb, pc] = [P[t], P[t | 4], P[t | 8], P[t | 12]]
    for (let k = 0; k < 2 * N; k += 2) {
      const i = k + 1
      Q[4 * k + 2 * t] =
        scale * (p[k] + ar * pa[k] - ai * pa[i] + br * pb[k] - bi * pb[i] + cr * pc[k] - ci * pc[i])
      Q[4 * k + 2 * t + 1] =
        scale * (p[i] + ar * pa[i] + ai * pa[k] + br * pb[i] + bi * pb[k] + cr * pc[i] + ci * pc[k])
    }
  }
  return Q
}

// Aberth-Ehrlich from the roots already in z, or from a circle when z is all zero.
const c = new Float64Array(2 * N)
export function roots(Q, a1, a2, z, limit = 40) {
  const c1 = Math.cos(a1),
    s1 = Math.sin(a1),
    c2 = Math.cos(a2),
    s2 = Math.sin(a2),
    c3 = c1 * c2 - s1 * s2,
    s3 = c1 * s2 + s1 * c2
  for (let k = 0; k < N; k++) {
    const q = 8 * k
    c[2 * k] =
      Q[q] +
      c1 * Q[q + 2] -
      s1 * Q[q + 3] +
      c2 * Q[q + 4] -
      s2 * Q[q + 5] +
      c3 * Q[q + 6] -
      s3 * Q[q + 7]
    c[2 * k + 1] =
      Q[q + 1] +
      c1 * Q[q + 3] +
      s1 * Q[q + 2] +
      c2 * Q[q + 5] +
      s2 * Q[q + 4] +
      c3 * Q[q + 7] +
      s3 * Q[q + 6]
  }
  if (z.every((v) => v === 0)) {
    for (let k = 0; k < N; k++) {
      z[2 * k] = 1.6 * Math.cos(0.4 + (TAU * k) / N)
      z[2 * k + 1] = 1.6 * Math.sin(0.4 + (TAU * k) / N)
    }
    limit = 150
  }
  for (let it = 0; it < limit; it++) {
    let moved = 0
    for (let i = 0; i < N; i++) {
      const x = z[2 * i],
        y = z[2 * i + 1]
      let pr = 1,
        pi = 0,
        dr = 0,
        di = 0
      for (let k = N - 1; k >= 0; k--) {
        ;[dr, di] = [dr * x - di * y + pr, dr * y + di * x + pi]
        ;[pr, pi] = [pr * x - pi * y + c[2 * k], pr * y + pi * x + c[2 * k + 1]]
      }
      const dd = dr * dr + di * di || 1e-300,
        wr = (pr * dr + pi * di) / dd,
        wi = (pi * dr - pr * di) / dd
      let sr = 0,
        si = 0
      for (let j = 0; j < N; j++) {
        if (j === i) continue
        const ur = x - z[2 * j],
          ui = y - z[2 * j + 1],
          uu = ur * ur + ui * ui || 1e-300
        sr += ur / uu
        si -= ui / uu
      }
      const er = 1 - (wr * sr - wi * si),
        ei = -(wr * si + wi * sr),
        ee = er * er + ei * ei || 1e-300,
        hr = (wr * er + wi * ei) / ee,
        hi = (wi * er - wr * ei) / ee
      z[2 * i] = x - hr
      z[2 * i + 1] = y - hi
      moved = Math.max(moved, hr * hr + hi * hi)
    }
    if (moved < 1e-20) break
  }
  return z
}

// ---------------------------------------------------------------- creatures

export const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(TAU * rand())

// Pool template (row-major): 0, i, j (-i), f (a small real), a (t1), b (t2).
// Two further entries move once the creature is alive, the same two in every
// descendant, so the whole branch answers one signal.
export function founder(code, rand) {
  const A = new Float64Array(2 * N * N),
    x = 0.12 + rand() * 0.2
  for (let k = 0; k < N * N; k++) {
    if (code[k] === "i") A[2 * k + 1] = 1
    else if (code[k] === "j") A[2 * k + 1] = -1
    else if (code[k] === "f") A[2 * k] = x
  }
  const a = code.indexOf("a"),
    b = code.indexOf("b"),
    free = Array.from({ length: N * N }, (_, e) => e).filter((e) => e !== a && e !== b)
  const pick = () => free.splice(Math.floor(rand() * free.length), 1)[0]
  return { A, a, b, moves: [pick(), pick()], r1: 1, r2: 1 }
}

// A child differs from its parent in one or two entries and slightly in its radii.
export function mutate(g, rand, sigma) {
  const A = Float64Array.from(g.A),
    drift = (r) => Math.min(1.3, Math.max(0.75, r * Math.exp(0.08 * gauss(rand))))
  for (let n = rand() < 0.5 ? 1 : 2; n > 0; n--) {
    const e = Math.floor(rand() * N * N)
    if (e === g.a || e === g.b) continue
    A[2 * e] += sigma * gauss(rand)
    A[2 * e + 1] += sigma * gauss(rand)
  }
  return { ...g, A, r1: drift(g.r1), r2: drift(g.r2) }
}

// Mask grid: MG cells across [-SPAN, SPAN], in units of the creature's radius.
export const MG = 64
export const SPAN = 1.15
const cell = (u) => Math.floor(((u + SPAN) / (2 * SPAN)) * MG)

// Sample the family, its moving entries displaced by d, and measure its body:
// centre, radius, occupied cells, and whether it is one piece with holes in it.
export function body(g, rand, d = [0, 0, 0, 0]) {
  const P = multilinear(g.A, [g.a, g.b, ...g.moves]),
    Q = contract(P, g, d),
    sweeps = 30,
    steps = 24,
    count = sweeps * steps * N,
    z = new Float64Array(2 * N),
    at = new Float64Array(4 * count) // re, im, arg t1, arg t2
  let o = 0
  for (let s = 0; s < sweeps; s++) {
    const a1 = rand() * TAU
    let a2 = rand() * TAU
    for (let j = 0; j < steps; j++) {
      a2 += (TAU / steps) * (0.4 + 1.2 * rand())
      roots(Q, a1, a2, z)
      for (let k = 0; k < N; k++) {
        at[o++] = z[2 * k]
        at[o++] = z[2 * k + 1]
        at[o++] = a1
        at[o++] = a2
      }
    }
  }
  let cx = 0,
    cy = 0
  for (let k = 0; k < count; k++) {
    cx += at[4 * k] / count
    cy += at[4 * k + 1] / count
  }
  const far = Float64Array.from({ length: count }, (_, k) =>
      Math.sqrt((at[4 * k] - cx) ** 2 + (at[4 * k + 1] - cy) ** 2),
    ),
    R = Float64Array.from(far).sort()[Math.floor(count * 0.997)] * 1.02 || 1,
    density = new Float32Array(MG * MG),
    where = new Int32Array(count).fill(-1)
  for (let k = 0; k < count; k++) {
    const x = cell((at[4 * k] - cx) / R),
      y = cell((at[4 * k + 1] - cy) / R)
    if (x < 0 || y < 0 || x >= MG || y >= MG) continue
    where[k] = y * MG + x
    density[where[k]]++
  }
  const parts = components((s) => density[s] > 0, true),
    main = parts.reduce((a, b) => (b.length > a.length ? b : a), []),
    inside = new Uint8Array(MG * MG)
  for (const s of main) inside[s] = 1
  const holes = components((s) => !inside[s], false).filter((p) => p.length > 5).length - 1
  let kept = 0, // points in the main piece
    tip = 0
  for (let k = 0; k < count; k++) {
    if (where[k] < 0 || !inside[where[k]]) continue
    kept++
    if (far[k] > far[tip] || !inside[where[tip]]) tip = k
  }
  return {
    P,
    cx,
    cy,
    R,
    density,
    inside,
    area: (main.length * (2 * SPAN) ** 2) / (MG * MG), // in units of R^2
    // judged on a grid half as fine, where a gap is a gap and not a sparse spot
    whole: Math.max(...pieces(density)) > 0.985 * count,
    fit: kept / count > 0.985 && holes >= 1 && main.length > 0.17 * MG * MG,
    // the eigenvalue farthest from the centre, where the creature joins its branch
    stem: {
      a1: at[4 * tip + 2],
      a2: at[4 * tip + 3],
      x: at[4 * tip],
      y: at[4 * tip + 1],
      cell: where[tip],
    },
  }
}

// Points in each piece. Cells must share a side and hold two points, so that a
// neck about to part already counts as parted.
function pieces(density) {
  const M = MG / 2,
    coarse = new Float32Array(M * M)
  density.forEach((d, s) => (coarse[((s >> 1) % M) + M * Math.floor(s / MG / 2)] += d))
  return components((s) => coarse[s] > 1, false, M).map((part) =>
    part.reduce((n, s) => n + coarse[s], 0),
  )
}

function components(test, diagonal, M = MG) {
  const seen = new Uint8Array(M * M),
    parts = []
  for (let s = 0; s < M * M; s++) {
    if (seen[s] || !test(s)) continue
    const part = [s]
    seen[s] = 1
    for (let i = 0; i < part.length; i++)
      around(
        part[i],
        (n, _, slant) => {
          if (seen[n] || !test(n) || (slant && !diagonal)) return
          seen[n] = 1
          part.push(n)
        },
        M,
      )
    parts.push(part)
  }
  return parts
}

function around(s, visit, M = MG) {
  const x = s % M,
    y = (s - x) / M
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || y + dy < 0 || x + dx >= M || y + dy >= M) continue
      visit(s + dy * M + dx, Math.hypot(dx, dy), dx && dy)
    }
}

// How sap crosses a body from its stem: travel is cheap where eigenvalues are
// dense, so it runs along the rims first and floods the thin middle later.
// Per cell: the step back upstream per unit of arrival time, the arrival time
// scaled to [0, 1], and whether the cell belongs to the body.
export function sap(b) {
  const top = Float32Array.from(b.density).sort()[Math.floor(MG * MG * 0.97)],
    cost = b.density.map((d) => 1 / (0.12 + Math.min(1, d / top))),
    time = new Float32Array(MG * MG).fill(Infinity),
    from = new Int32Array(MG * MG).fill(-1),
    open = new Set([b.stem.cell]),
    order = []
  time[b.stem.cell] = 0
  while (open.size) {
    let s = -1
    for (const q of open) if (s < 0 || time[q] < time[s]) s = q
    open.delete(s)
    order.push(s)
    around(s, (n, step) => {
      const t = time[s] + 0.5 * step * (cost[s] + cost[n])
      if (!b.inside[n] || t >= time[n]) return
      time[n] = t
      from[n] = s
      open.add(n)
    })
  }
  const last = time[order[order.length - 1]] || 1,
    size = (2 * SPAN) / MG
  let field = new Float32Array(4 * MG * MG)
  for (const s of order) {
    // look a few cells upstream, or the path would follow the grid's eight directions
    let q = s
    for (let i = 0; i < 4 && from[q] >= 0; i++) q = from[q]
    const gone = (time[s] - time[q]) / last || 1
    field[4 * s] = ((((q % MG) - (s % MG)) * size) / gone) * (q !== s)
    field[4 * s + 1] = (((Math.floor(q / MG) - Math.floor(s / MG)) * size) / gone) * (q !== s)
    field[4 * s + 2] = time[s] / last
    field[4 * s + 3] = 1
  }
  // extend past the edge so interpolation there, and a body that moves, still find a value
  for (let round = 0; round < 3; round++) {
    const next = Float32Array.from(field)
    for (let s = 0; s < MG * MG; s++) {
      if (field[4 * s + 3]) continue
      const sum = [0, 0, 0, 0]
      around(s, (n) => {
        if (field[4 * n + 3]) for (let q = 0; q < 4; q++) sum[q] += field[4 * n + q]
      })
      if (sum[3]) for (let q = 0; q < 4; q++) next[4 * s + q] = sum[q] / sum[3]
    }
    field = next
  }
  return field
}

// Mean distance the spectrum travels, in body radii, per unit change of moving entry i.
export function response(g, b, i) {
  const h = 0.05,
    Q0 = contract(b.P, g, [0, 0, 0, 0]),
    Q1 = contract(b.P, g, i ? [0, 0, h, 0] : [h, 0, 0, 0]),
    z = new Float64Array(2 * N)
  let sum = 0
  for (let k = 0; k < 64; k++) {
    const a1 = TAU * ((k * 0.618034) % 1),
      a2 = (TAU * k) / 64,
      from = Float64Array.from(roots(Q0, a1, a2, z)),
      to = roots(Q1, a1, a2, Float64Array.from(from))
    for (let q = 0; q < 2 * N; q++) sum += (to[q] - from[q]) ** 2
  }
  return Math.sqrt(sum / (64 * N)) / h / b.R
}
