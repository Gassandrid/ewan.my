import assert from "node:assert/strict"
import test from "node:test"
import vm from "node:vm"
import { EigenbranchBanner, MODULE_SOURCE } from "./ewan-eigenbranch/components.js"
import { flow } from "./ewan-eigenbranch/flow.js"
import { breed, displace, follow, rng, signal, temper } from "./ewan-eigenbranch/lineage.js"
import { POOL } from "./ewan-eigenbranch/pool.js"
import { contract, founder, multilinear, roots } from "./ewan-eigenbranch/spectra.js"
import { tree } from "./ewan-eigenbranch/tree.js"

const spectrum = (g, d, a1, a2) => {
  const z = roots(
    contract(multilinear(g.A, [g.a, g.b, ...g.moves]), g, d),
    a1,
    a2,
    new Float64Array(12),
  )
  return [0, 1, 2, 3, 4, 5].map((i) => [z[2 * i], z[2 * i + 1]]).sort((a, b) => a[0] - b[0])
}
const near = (got, want, tolerance) =>
  got.forEach(([re, im], i) =>
    assert.ok(Math.hypot(re - want[i][0], im - want[i][1]) < tolerance, `root ${i}: ${re}, ${im}`),
  )

test("spectra match numpy eigenvalues", () => {
  // random_template(8) with t1 = 1, t2 = exp(0.7i); numpy.linalg.eigvals, sorted by real part
  const g = founder("j00f00jjjf00ii0b00iifaf00000fffi00ii", () => 2 / 3 - 1e-12) // x = 0.12 + 0.2 * 2/3
  for (let k = 0; k < 72; k++) if (Math.abs(g.A[k] - 0.2533333) < 1e-6) g.A[k] = 0.2
  near(
    spectrum(g, [0, 0, 0, 0], 0, 0.7),
    [
      [-0.56796, -0.23315],
      [-0.20491, -1.21585],
      [-0.0497, -0.01895],
      [0.10733, -0.65981],
      [0.20684, 1.00529],
      [1.70838, 0.12247],
    ],
    1e-4,
  )
})

test("moving an entry through the polynomial equals moving it in the matrix", () => {
  const rand = rng(1)
  for (const code of POOL.slice(0, 20)) {
    const g = { ...founder(code, rand), r1: 0.9, r2: 1.1 },
      d = [0.21, -0.13, -0.17, 0.3],
      moved = { ...g, A: Float64Array.from(g.A) }
    g.moves.forEach((e, i) => {
      moved.A[2 * e] += d[2 * i]
      moved.A[2 * e + 1] += d[2 * i + 1]
    })
    near(spectrum(g, d, 0.4, 2.2), spectrum(moved, [0, 0, 0, 0], 0.4, 2.2), 1e-5)
  }
})

// Signed distance from p to the wood between joints a and b, negative inside.
function outside(p, a, b) {
  const [dx, dy] = [b.x - a.x, b.y - a.y],
    f = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy))),
    girth = (j) => Math.max(j.wl, j.wr)
  return Math.hypot(p.x - a.x - f * dx, p.y - a.y - f * dy) - girth(a) - f * (girth(b) - girth(a))
}

test("a tree repeats, and its leaves fit the strip clear of each other and of the wood", () => {
  for (const W of [2.5, 4.1])
    for (let seed = 1; seed <= 12; seed++) {
      const { joints, leaves } = tree(rng(seed), W, 0.06)
      assert.deepEqual(tree(rng(seed), W, 0.06).joints, joints)
      assert.ok(leaves.length >= 9 * W, `seed ${seed}: ${leaves.length} leaves`)
      leaves.forEach((a, i) => {
        assert.ok(
          Math.min(a.x, a.y, W - a.x, 1 - a.y) >= a.R,
          `seed ${seed}: leaf ${i} leaves the strip`,
        )
        for (const b of leaves.slice(i + 1))
          assert.ok(
            Math.hypot(a.x - b.x, a.y - b.y) >= a.R + b.R,
            `seed ${seed}: leaf ${i} overlaps`,
          )
        const twig = joints[a.joint].parent
        joints.forEach((j, k) => {
          if (k && ![k, j.parent].some((q) => q === a.joint || q === twig))
            assert.ok(
              outside(a, joints[j.parent], j) >= a.R - 0.012,
              `seed ${seed}: wood in leaf ${i}`,
            )
        })
      })
    }
})

test("material keeps inside the wood and reaches every leaf in one sweep", () => {
  const h = 320
  for (let seed = 1; seed <= 3; seed++) {
    const wood = tree(rng(seed), 4.1, 0.06),
      { joints, leaves, buds } = wood,
      { lanes, ticks, track, grains } = flow(wood, rng(seed), h),
      segments = joints.slice(1).map((j) => [joints[j.parent], j]),
      stray = (x, y) =>
        segments.reduce((d, [a, b]) => Math.min(d, outside({ x, y }, a, b)), Infinity)
    assert.equal(
      [...leaves, ...buds].reduce((n, e) => n + e.lanes, 0),
      lanes,
    )
    for (let k = 0; k < lanes; k += 5)
      for (let n = 0; n < ticks; n += 7)
        assert.ok(
          stray(track[2 * (n * lanes + k)], track[2 * (n * lanes + k) + 1]) < 1e-3,
          `lane ${k} strays`,
        )
    for (let g = 0; g < grains.length; g += 5 * 211)
      assert.ok(stray(grains[g] / h, grains[g + 1] / h) < 0.002, `grain ${g / 5} strays`)
    for (const j of joints.slice(1)) assert.ok(j.t > joints[j.parent].t)
    for (const l of leaves)
      assert.ok(l.start >= joints[l.joint].t && l.start < joints[l.joint].t + 1)
  }
})

test("leaves stay in one piece as they move", () => {
  // the share of a densely sampled body outside its largest piece, on 90 x 90 cells
  function adrift({ genome: g, body: b, give, p }, rand) {
    const M = 90,
      cells = new Uint32Array(M * M),
      Q = contract(b.P, g, displace(give, p)),
      z = new Float64Array(12)
    for (let s = 0; s < 160; s++) {
      const a1 = 6.2832 * rand()
      for (let j = 0; j < 90; j++) {
        roots(Q, a1, 6.2832 * ((j + rand()) / 90), z)
        for (let k = 0; k < 6; k++) {
          const [x, y] = [(z[2 * k] - b.cx) / b.R, (z[2 * k + 1] - b.cy) / b.R].map((u) =>
            Math.min(M - 1, Math.max(0, Math.floor(((u + 1.4) / 2.8) * M))),
          )
          cells[y * M + x]++
        }
      }
    }
    let largest = 0
    for (let s = 0; s < M * M; s++) {
      if (!cells[s]) continue
      let mass = 0
      const open = [s]
      while (open.length) {
        const c = open.pop()
        if (!cells[c]) continue
        mass += cells[c]
        cells[c] = 0
        for (const dy of [-M, 0, M]) for (const dx of [-1, 0, 1]) open.push(c + dy + dx)
      }
      largest = Math.max(largest, mass)
    }
    return 1 - largest / (160 * 90 * 6)
  }
  const rand = rng(3)
  let apart = 0,
    seen = 0
  for (const seed of [1, 2]) {
    const { leaves, nodes } = tree(rng(seed), 4.1, 0.06)
    temper(nodes, rng(seed))
    for (const { node } of leaves) breed(nodes, node, seed, POOL)
    for (const n of nodes) Object.assign(n, { p: signal(0), v: [0, 0, 0, 0] })
    for (let t = 0; t < 60; t += 1 / 60) {
      follow(nodes, signal(t), 1 / 60)
      if (Math.round(t * 60) % 1080) continue
      for (const { node } of leaves) {
        seen++
        if (adrift(nodes[node], rand) > 0.015) apart++
      }
    }
  }
  assert.ok(apart / seen < 0.03, `${apart} of ${seen} leaves in pieces`)
})

test("the banner loads its module on the homepage alone", async () => {
  const component = EigenbranchBanner()
  assert.equal(component({ fileData: { slug: "notes/x" } }), null)
  assert.equal(component({ fileData: { slug: "index" } }).props.rel, "modulepreload")
  assert.doesNotThrow(() => new vm.Script(component.beforeDOMLoaded + component.afterDOMLoaded))
  assert.ok(!component.afterDOMLoaded.includes(POOL[0]), "the pool stays out of every page")
  globalThis.matchMedia ??= () => ({ matches: false })
  const module = await import(
    "data:text/javascript;base64," + Buffer.from(MODULE_SOURCE).toString("base64")
  )
  assert.deepEqual(Object.keys(module).sort(), ["mount", "stop"])
})
