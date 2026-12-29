import { createBranch } from "./branch.js"
import { grow as work } from "./grow.js"

// One branch per visit. Click to grow another; ?branch=<seed> reproduces one.

// Each clade takes a pigment and leans toward a second one round the (t1) circle.
const HUES = [
  ["rust", "clay"],
  ["pine", "slate"],
  ["ochre", "clay"],
  ["slate", "dark"],
  ["mauve", "rust"],
  ["veld", "pine"],
]

const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")
let job = null

function palette() {
  const style = getComputedStyle(document.documentElement),
    probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true })
  const rgb = (name) => {
    probe.fillStyle = style.getPropertyValue("--" + name).trim()
    probe.fillRect(0, 0, 1, 1)
    return Array.from(probe.getImageData(0, 0, 1, 1).data.slice(0, 3), (v) => v / 255)
  }
  return { ink: rgb("dark"), pairs: HUES.map((pair) => pair.map(rgb)) }
}

// Grows a branch in host; from skips ahead to that second of its life. The branch
// it replaces stays up until this one has something to show, then is retired.
function grow(host, seed, from = 0, retire) {
  const canvas = document.createElement("canvas"),
    scale = Math.min(3, Math.max(2, devicePixelRatio)),
    { clientWidth: width, clientHeight: height } = host
  canvas.className = "eigenbranch"
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.dataset.seed = seed
  canvas.setAttribute("role", "img")
  canvas.setAttribute(
    "aria-label",
    "A bonsai limb whose leaves are Eigenfish: eigenvalue clouds of matrices that descend from one another along its forks",
  )

  // this same module, running as a worker
  const worker = new Worker(import.meta.url, { type: "module" })
  // The tree sees rounded proportions, so a seed keeps its branch when the page is
  // resized a little.
  worker.postMessage({
    seed,
    W: Math.round((10 * width) / height) / 10,
    minR: Math.round(900 / height) / 100,
    h: canvas.height,
  })
  let branch = null
  // a branch that skips ahead still needs a few seconds for its springs to catch up
  const skip = Math.max(0, from - 4)
  worker.onmessage = ({ data }) => {
    if (branch) return branch.leaf(data)
    branch = createBranch(canvas, data, skip)
    if (branch) branch.tint(palette())
    else fallback()
  }
  worker.onerror = fallback
  // the boats underneath
  function fallback() {
    document.documentElement.classList.remove("eigenbranch")
    stop()
  }

  let frame = 0,
    last = 0,
    age = 0,
    seen = true
  function show(dt) {
    age = branch.frame(dt)
    if (canvas.isConnected) return
    retire?.()
    retire = null
    host.append(canvas)
  }
  function step(now) {
    frame = requestAnimationFrame(step)
    if (now - last < 15) return // 60 frames a second is enough on a faster screen
    if (!branch?.ready() || ((from || still.matches) && !branch.grown())) return
    if (still.matches) {
      cancelAnimationFrame(frame)
      show(branch.settled)
    } else show(from ? from - skip : Math.min(0.05, (now - last) / 1000))
    from = 0
    last = now
  }
  function run() {
    cancelAnimationFrame(frame)
    if (seen) frame = requestAnimationFrame(step)
  }
  run()

  const off = new AbortController(),
    theme = new MutationObserver(() => {
      branch?.tint(palette())
      if (age) show(0)
    }),
    resize = new ResizeObserver(() => {
      if (Math.abs(host.clientWidth - width) > 1) again(seed, age)
    }),
    view = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting
      run()
    })
  function halt() {
    cancelAnimationFrame(frame)
    worker.terminate()
    off.abort()
    theme.disconnect()
    resize.disconnect()
    view.disconnect()
  }
  function clear() {
    retire?.()
    branch?.destroy()
    canvas.remove()
  }
  function again(seed, from) {
    halt()
    job = grow(host, seed, from, clear)
  }
  function stop() {
    halt()
    clear()
  }
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["saved-theme"] })
  resize.observe(host)
  view.observe(host)
  still.addEventListener("change", run, off)
  host.addEventListener("click", () => again(randomSeed()), off)
  canvas.addEventListener("webglcontextlost", () => again(seed, age), off)
  return { host, stop }
}

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

export function mount(host) {
  if (job?.host === host && host.isConnected) return
  stop()
  job = grow(host, Number(new URLSearchParams(location.search).get("branch")) || randomSeed())
}
export function stop() {
  job?.stop()
  job = null
}

if (!globalThis.document)
  globalThis.onmessage = ({ data }) => {
    for (const part of work(data)) postMessage(part)
  }
