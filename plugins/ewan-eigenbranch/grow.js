import { flow } from "./flow.js"
import { breed, rng, temper } from "./lineage.js"
import { POOL } from "./pool.js"
import { sap } from "./spectra.js"
import { tree } from "./tree.js"

// Everything about one branch that takes time to work out: first its wood, then
// its leaves in the order in which the flow reaches them.
export function* grow({ seed, W, minR, h }) {
  const wood = tree(rng(seed), W, minR),
    { nodes, leaves } = wood
  temper(nodes, rng(seed + 2))
  const filling = flow(wood, rng(seed + 1), h)
  yield { ...filling, leaves, nodes, joints: wood.joints }
  for (const [i, leaf] of [...leaves.entries()].sort((a, b) => a[1].start - b[1].start)) {
    breed(nodes, leaf.node, seed, POOL)
    const { genome, body, give, mirror } = nodes[leaf.node],
      { P, cx, cy, R, area, stem } = body
    yield {
      i,
      P,
      r1: genome.r1,
      r2: genome.r2,
      give,
      mirror,
      cx,
      cy,
      R,
      area,
      stem,
      field: sap(body),
    }
  }
}
