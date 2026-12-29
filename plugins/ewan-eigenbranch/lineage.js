import { body, founder, gauss, mutate, response } from "./spectra.js"

// Matrices descend with the wood, from fork to fork to leaf, one or two entries at
// a time and by more over a longer bough, as traits drift in Felsenstein's (1985)
// Brownian model. All of them carry the same two moving entries, so one signal at
// the founder moves the whole family.

const TAU = Math.PI * 2
const DRIFT = 0.5 // change of a matrix entry over a strip height of wood
const MOVE = 0.1 // mean travel of an eigenvalue at the top of the swell, in leaf radii

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Each moving entry goes round a small loop, always turning a little and widest once a cycle.
function loop(a) {
  const r = 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(a)) ** 2
  return [r * Math.cos(a), r * Math.sin(a)]
}
export const signal = (t) => [...loop((TAU * t) / 9.3), ...loop(2 - (TAU * t) / 13.6)]

export const displace = ([e1, e2], p) => [e1 * p[0], e1 * p[1], e2 * p[2], e2 * p[3]]

// A change at the founder travels out through the wood, later the farther it has
// to go. Each leaf is a loose spring at the end, so quick changes overshoot there,
// and how quick it is runs in the family too.
export function temper(nodes, rand) {
  for (const n of nodes) {
    const rate = (nodes[n.parent]?.rate ?? 1) * Math.exp(0.5 * Math.sqrt(n.len) * gauss(rand))
    n.rate = Math.min(1.5, Math.max(0.75, rate))
  }
}
export function follow(nodes, source, dt) {
  for (const n of nodes) {
    const from = n.parent < 0 ? source : nodes[n.parent].p,
      stiff = n.leaf ? 3.6 * n.rate : Math.min(20, 1.3 / n.len), // rad/s
      damp = n.leaf ? 0.38 : 1
    for (let i = 0; i < 4; i++) {
      n.v[i] += dt * (stiff * stiff * (from[i] - n.p[i]) - 2 * damp * stiff * n.v[i])
      n.p[i] += dt * n.v[i]
    }
  }
}

// How far a leaf may move: shrunk until its body stays in one piece at every
// pose tried along the two loops, or it would drift off its stem. Null when it
// could keep less than the least share of its motion.
const POSES = [
  [0, 0],
  [0.8, 0.8],
  [-0.8, -0.8],
  [0.8, -0.8],
  [-0.8, 0.8],
  [0, 2.2],
  [2.2, 0],
  [-2.2, -2.2],
].map(([a, b]) => [...loop(a), ...loop(b)])
function tether(g, b, rand, least) {
  const free = [0, 1].map((k) => Math.min(0.7, MOVE / response(g, b, k)))
  let kept = 1
  for (const pose of POSES)
    for (let t = 0; t < 5; t++) {
      const give = free.map((e) => kept * e)
      if (body(g, rand, displace(give, pose)).whole) break
      kept *= 0.65
      if (kept < least) return null
    }
  return free.map((e) => kept * e)
}

// Gives node i, and first its ancestors, a genome and a body. Each node has its
// own dice, so the order of asking does not matter.
export function breed(nodes, i, seed, pool) {
  const n = nodes[i]
  if (n.genome) return
  if (n.parent >= 0) breed(nodes, n.parent, seed, pool)
  const rand = rng(seed + 7919 * (i + 1)),
    parent = nodes[n.parent] ?? { genome: founder(pool[Math.floor(rand() * pool.length)], rand) }
  n.mirror = rand() < 0.5 ? 1 : -1
  for (let t = 0; t < 6; t++) {
    const genome = i
        ? mutate(parent.genome, rand, DRIFT * Math.sqrt(n.len) * 0.85 ** t)
        : parent.genome,
      b = body(genome, rand)
    if (!b.whole || !b.fit) continue
    if (!n.leaf) return Object.assign(n, { genome, body: b })
    const give = tether(genome, b, rand, 0.4)
    if (give) return Object.assign(n, { genome, body: b, give })
  }
  // none would do: a clone of the parent
  const { genome } = parent,
    b = parent.body ?? body(genome, rand)
  Object.assign(n, { genome, body: b, give: tether(genome, b, rand, 0) })
}
