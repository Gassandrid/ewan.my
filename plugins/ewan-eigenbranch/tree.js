// A bonsai limb across a strip of height 1 and width W, y down.
//
// The trunk is drawn first and leaves claim the rest of the strip. Wood is then
// routed to them between the others, farthest leaf first, each at the least new
// wood plus BALANCE times the way back to the root. Cuntz et al. 2010 grow
// dendrites by this rule: routes share boughs and fork late. They follow a
// jittered triangular lattice, which is planar, so no route crosses another.
//
// Lanes run unbroken from the root to a leaf, more of them to a larger leaf, and
// a bough is as thick as the lanes it carries (the pipe model).

const STEP = 0.034 // lattice spacing
const GAP = 0.028 // room left between leaves for wood
const CROOK = 0.006
const PAD = 0.012
const BALANCE = 0.3
const BOUGH = 0.16 // what a new bough off the trunk costs, so that leaves gather on few
const LANE = 0.0023 // half width of wood carrying one lane
const TAPER = 0.4 // n lanes make n^TAPER of it

export function tree(rand, W, minR) {
  const between = (a, b) => a + (b - a) * rand(),
    span = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

  // ---------------------------------------------------------------- trunk
  // It bends at uneven intervals, to one side and then the other.
  const bends = [{ x: 0, y: between(0.42, 0.58) }]
  for (let side = rand() < 0.5 ? 1 : -1; bends.at(-1).x < W; side = -side)
    bends.push({ x: bends.at(-1).x + between(0.28, 0.62), y: 0.5 + side * between(0.02, 0.11) })
  const trunk = (x) => {
    const i = Math.max(
        1,
        bends.findIndex((b) => b.x > x),
      ),
      [a, b] = [bends[i - 1], bends[i] ?? bends[i - 1]],
      u = (x - a.x) / (b.x - a.x || 1)
    return a.y + (b.y - a.y) * (0.35 * u + 0.65 * u * u * (3 - 2 * u))
  }
  const girth = (x) => 0.03 * (1 - (0.75 * x) / W)

  // ---------------------------------------------------------------- lattice
  const tip = { x: W - 0.13, y: trunk(W - 0.13), R: 0.1 },
    leaves = [tip],
    room = (p) => leaves.reduce((d, l) => Math.min(d, span(p, l) - l.R), Infinity)
  const cols = Math.ceil(W / STEP) + 1,
    rise = STEP * Math.sqrt(0.75),
    rows = Math.floor(1 / rise),
    grid = []
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      grid.push({
        x: (c + (r % 2) / 2 + between(-0.3, 0.3)) * STEP,
        y: (r + 0.5 + between(-0.3, 0.3)) * rise,
      })
    }
  const survey = () => {
    for (const p of grid) p.room = Math.min(room(p), p.y, 1 - p.y, W - p.x)
  }
  const root = Math.floor(bends[0].y / rise) * cols
  Object.assign(grid[root], { x: 0, y: bends[0].y, way: 0, parent: -1 })
  const beside = (i) => {
    const r = Math.floor(i / cols),
      c = i % cols,
      s = r % 2
    return [
      [r, c - 1],
      [r, c + 1],
      [r - 1, c + s - 1],
      [r - 1, c + s],
      [r + 1, c + s - 1],
      [r + 1, c + s],
    ].flatMap(([r, c]) => (r < 0 || c < 0 || r >= rows || c >= cols ? [] : [r * cols + c]))
  }
  // Wood from a to b costs its length, more when it squeezes past a leaf or turns
  // from the way boughs grow, which is forward and out from the trunk.
  const along = (a, b) => span(a, b) * (1 + 40 * Math.abs(a.y - trunk(a.x)))
  const outward = (a, b) => {
    const d = span(a, b),
      up = b.y < trunk(b.x) ? -1 : 1,
      turn = 1 - (0.75 * (b.x - a.x) + 0.66 * up * (b.y - a.y)) / d
    return d * (1 + 1.1 * turn * turn + 1.6 * Math.max(0, 1 - a.room / 0.045))
  }
  function route(leaf, cost, most = Infinity) {
    const from = new Map(),
      queue = []
    let best = Infinity,
      end = -1
    grid.forEach((p, i) => {
      if (p.room < PAD || span(p, leaf) > leaf.R + 1.6 * STEP) return
      from.set(i, { d: cost(p, leaf), next: -1 })
      queue.push(i)
    })
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q],
        a = grid[i],
        { d, next } = from.get(i)
      if (a.way !== undefined) {
        // a twig leaves its bough forward
        const up = grid[a.parent],
          to = grid[next] ?? leaf,
          back = up && (to.x - a.x) * (a.x - up.x) + (to.y - a.y) * (a.y - up.y) < 0,
          total =
            d +
            BALANCE * a.way +
            (back ? 0.3 : 0) +
            (a.trunk ? BOUGH : 0) +
            4 * Math.max(0, 0.22 - a.x)
        if (total < best) [best, end] = [total, i]
        continue
      }
      for (const j of beside(i)) {
        const b = grid[j]
        if (b.room < PAD && j !== root) continue
        const reach = d + cost(b, a)
        if (reach < best && reach < most && reach < (from.get(j)?.d ?? Infinity)) {
          from.set(j, { d: reach, next: i })
          queue.push(j)
        }
      }
    }
    if (end < 0) return false
    leaf.at = end
    for (let n = from.get(end).next; n >= 0; n = from.get(n).next) {
      Object.assign(grid[n], {
        parent: leaf.at,
        way: grid[leaf.at].way + span(grid[leaf.at], grid[n]),
      })
      leaf.at = n
    }
    return true
  }

  // ---------------------------------------------------------------- leaves
  survey()
  route(tip, along)
  const limb = []
  for (let i = tip.at; i >= 0; i = grid[i].parent) limb.push(grid[i])
  for (const p of limb.slice(1, -1)) Object.assign(p, { y: trunk(p.x), trunk: true })
  for (let R = 0.11; R >= minR; R *= 0.92)
    for (let t = 0; t < 160 * W; t++) {
      const p = { x: between(R, W - R - PAD), y: between(R + PAD, 1 - R - PAD), R }
      // the root needs a clear start
      if (p.x < 0.1 + R + 0.6 * Math.abs(p.y - 0.5) || room(p) < R + GAP) continue
      if (limb.every((q) => span(p, q) > R + girth(q.x) + 0.03)) leaves.push(p)
    }
  survey()
  const far = (l) => span(l, grid[root]),
    fed = [
      tip,
      ...leaves
        .slice(1)
        .sort((a, b) => far(b) - far(a))
        .filter((l) => route(l, outward)),
    ]
  // bare twigs ramify into whatever room is left
  for (let t = 0; t < 700 * W; t++) {
    const p = { x: between(0.12, W - PAD), y: between(PAD, 1 - PAD), R: 0 }
    if (room(p) < 0.012) continue
    let near = Infinity
    for (const q of grid) if (q.way !== undefined) near = Math.min(near, span(p, q))
    if (near > 0.055 && near < 0.12 && route(p, outward, 0.3)) fed.push(p)
  }

  // ---------------------------------------------------------------- wood
  const joints = [], // parent-first: { x, y, parent, kids, lanes, lo, out }
    place = (i, parent) => {
      const { x, y } = grid[i]
      const id = joints.push({ x, y, parent, kids: [], lanes: 0, trunk: grid[i].trunk }) - 1
      grid[i].joint = id
      if (parent >= 0) joints[parent].kids.push(id)
      return id
    }
  const known = grid
    .map((_, i) => i)
    .filter((i) => grid[i].way !== undefined)
    .sort((a, b) => grid[a].way - grid[b].way)
  for (const i of known) place(i, i === root ? -1 : grid[grid[i].parent].joint)
  const thickest = (j) => j.kids.map((k) => joints[k]).reduce((a, b) => (b.lanes > a.lanes ? b : a))
  for (const l of fed) {
    l.lanes = l.R ? Math.max(2, Math.round(420 * l.R * l.R)) : 1
    for (let j = grid[l.at].joint; j >= 0; j = joints[j].parent) joints[j].lanes += l.lanes
  }
  // the lattice shows as zigzag: draw each joint toward its neighbours along the bough
  for (let n = 0; n < 2; n++)
    joints
      .map((j, i) => {
        if (!i || !j.kids.length) return j
        const a = joints[j.parent],
          b = thickest(j)
        return { x: 0.5 * j.x + 0.25 * (a.x + b.x), y: 0.5 * j.y + 0.25 * (a.y + b.y) }
      })
      .forEach(({ x, y }, i) => Object.assign(joints[i], { x, y }))
  // and then left a little crooked
  for (const j of joints.slice(1)) {
    j.x += between(-CROOK, CROOK)
    j.y += between(-CROOK, CROOK)
  }
  const half = (j) => LANE * j.lanes ** TAPER
  for (const l of fed) {
    const own = grid[l.at].joint,
      a = joints[own]
    if (l.R)
      for (const j of joints)
        if (j !== a && j !== joints[a.parent]) l.R = Math.min(l.R, span(j, l) - half(j) - 0.006)
    const d = span(a, l),
      u = Math.max(0.2, 1 - l.R / d)
    l.joint =
      joints.push({
        x: a.x + (l.x - a.x) * u,
        y: a.y + (l.y - a.y) * u,
        parent: own,
        kids: [],
        lanes: l.lanes,
      }) - 1
    a.kids.push(l.joint)
  }
  // lanes keep their order from side to side, so none crosses another
  joints.forEach((j, i) => {
    const a = joints[j.parent] ?? { x: j.x - 1, y: j.y },
      b = j.kids.length ? thickest(j) : j,
      heading = Math.atan2(b.y - a.y, b.x - a.x),
      side = (k) => {
        const [dx, dy] = [joints[k].x - j.x, joints[k].y - j.y]
        return Math.atan2(
          Math.cos(heading) * dy - Math.sin(heading) * dx,
          Math.cos(heading) * dx + Math.sin(heading) * dy,
        )
      }
    if (!i) j.lo = 0
    let lo = j.lo
    for (const k of j.kids.sort((a, b) => side(a) - side(b))) {
      joints[k].lo = lo
      lo += joints[k].lanes
    }
    const w = half(j)
    Object.assign(j, { heading, wl: w * between(0.7, 1.35), wr: w * between(0.7, 1.35) })
  })

  // ---------------------------------------------------------------- lineage
  // One member per leaf and per fork between leaves, len the wood since its parent.
  const nodes = [{ parent: -1, len: 0 }],
    grown = fed.filter((l) => l.R)
  for (const l of grown) for (let j = l.joint; j >= 0; j = joints[j].parent) joints[j].bears = true
  for (const j of joints) {
    if (!j.bears) continue
    const up = joints[j.parent] ?? { ...j, node: 0, len: 0 }
    Object.assign(j, { node: up.node, len: up.len + span(up, j) })
    const heirs = j.kids.filter((k) => joints[k].bears).length
    if (heirs !== 1)
      Object.assign(j, {
        node: nodes.push({ parent: j.node, len: j.len, leaf: !heirs }) - 1,
        len: 0,
      })
  }
  // every bough off the trunk is a clade
  const boughs = grown.map((l) => {
    let j = l.joint
    while (joints[j].parent > 0 && !joints[joints[j].parent].trunk) j = joints[j].parent
    return j
  })
  const order = [...new Set(boughs)].sort((a, b) => joints[a].x - joints[b].x)
  grown.forEach((l, i) =>
    Object.assign(l, { node: joints[l.joint].node, clade: order.indexOf(boughs[i]) }),
  )
  return { joints, nodes, leaves: grown, buds: fed.filter((l) => !l.R) }
}

// Where lane k passes joint j.
export function lane(j, k) {
  const q = (2 * (k - j.lo + 0.5)) / j.lanes - 1,
    w = q * (q < 0 ? j.wl : j.wr)
  return [j.x - w * Math.sin(j.heading), j.y + w * Math.cos(j.heading)]
}
