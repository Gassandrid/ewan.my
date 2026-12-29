import { lane } from "./tree.js"

// How wood fills. One clock runs from the root by distance; grains leave in
// packets, run along their lane inside the outline and stay where they end.

export const TICK = 1 / 120 // seconds between the stored positions of a lane
const SPEED = 1.25 // strip heights per second
const PACKET = 0.2 // seconds from one packet to the next
const GRAINS = 5 // per pixel of wood

// Sets the time t at which material reaches each joint. Returns the position of
// every lane at every tick, one lane per column, and the grains: x, y, lane,
// time under way, time of leaving the root. h is the strip's height in pixels.
export function flow({ joints, leaves, buds }, rand, h) {
  for (const j of joints) {
    const up = joints[j.parent]
    // it hurries and hesitates from joint to joint
    j.t = up ? up.t + (Math.hypot(j.x - up.x, j.y - up.y) / SPEED) * (0.4 + 1.2 * rand()) : 0
  }
  const lanes = joints[0].lanes,
    ticks = Math.ceil(Math.max(...joints.map((j) => j.t)) / TICK) + 2,
    track = new Float32Array(2 * lanes * ticks),
    late = Array.from({ length: lanes }, () => -0.16 * Math.log(1 - rand()))
  for (const end of [...leaves, ...buds]) {
    const path = []
    for (let j = end.joint; j >= 0; j = joints[j].parent) path.unshift(joints[j])
    const { lo, t } = path.at(-1)
    end.start = t + Math.min(...late.slice(lo, lo + end.lanes))
    for (let k = lo; k < lo + end.lanes; k++)
      for (let n = 0, i = 1; n < ticks; n++) {
        while (i < path.length - 1 && path[i].t < n * TICK) i++
        const a = path[i - 1],
          b = path[i],
          f = Math.min(1, (n * TICK - a.t) / (b.t - a.t)),
          [ax, ay] = lane(a, k),
          [bx, by] = lane(b, k)
        track.set([ax + f * (bx - ax), ay + f * (by - ay)], 2 * (n * lanes + k))
      }
  }

  const grains = []
  for (const b of joints) {
    const a = joints[b.parent]
    if (!a) continue
    const long = Math.hypot(b.x - a.x, b.y - a.y) * h,
      wide = Math.max(1.2, (b.wl + b.wr) * h),
      fibres = Math.ceil(wide / 1.8)
    // bark: dark fibres that run on for a while, parted by cracks of paper
    b.bark = Array.from({ length: fibres }, (_, i) => {
      const from = a.bark?.[Math.floor((i / fibres) * a.bark.length)]
      if (wide < 5) return 1
      return from && rand() < 0.85 ? from : rand() < 0.3 ? 0.15 : 1
    })
    for (let n = long * wide * GRAINS; n > 0; n--) {
      const u = rand(),
        rim = wide > 5 && Math.min(u, 1 - u) * wide < 2
      if (!rim && rand() > b.bark[Math.floor(u * fibres)]) continue
      const f = rand(),
        k = b.lo + u * b.lanes,
        own = Math.floor(k),
        [ax, ay] = lane(a, k - 0.5),
        [bx, by] = lane(b, k - 0.5)
      let packet = 0
      while (rand() < 0.55 && packet < 6) packet++
      grains.push(
        (ax + f * (bx - ax)) * h,
        (ay + f * (by - ay)) * h,
        own,
        a.t + f * (b.t - a.t),
        late[own] + packet * PACKET + 0.05 * rand(),
      )
    }
  }
  return { lanes, ticks, track, grains: new Float32Array(grains) }
}
