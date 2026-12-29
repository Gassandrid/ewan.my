// Opens notebooks on the site's own pages. Embedded in the loader script with
// theme.js and obsidian-embeds.js, so this file stays free of imports.
//
// A notebook needs Python (Pyodide in a worker) and the islands runtime. Python
// takes seconds to start, so it starts at the first sign that the reader may open
// a notebook, and loads that notebook's packages. Every notebook gets a fresh
// worker: nothing carries over from the last one, and a busy one can be dropped.
export function loadNotebooks({ notebooks, version, runtimeUrl, styleUrl, workerSource }) {
  const NativeWorker = window.Worker
  const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }))
  let mounted = null // the notebook element on the page
  let current = null // its Python
  let spare = null // Python started ahead of a visit
  let runtime = null
  let stopWatching = []

  // What may start Python before a visit does.
  const triggers = {
    idle: () =>
      !navigator.connection?.saveData &&
      !/2g|3g/.test(navigator.connection?.effectiveType ?? "") &&
      !matchMedia("(max-width: 800px)").matches &&
      (navigator.deviceMemory ?? 8) >= 4,
    intent: () => !navigator.connection?.saveData,
  }

  const states = {
    starting: "Starting Python…",
    packages: "Loading packages…",
    running: "Running…",
    ready: "",
    error: "Python could not start.",
  }

  // --- Python ---------------------------------------------------------------

  const packet = (data) => ({ "[transport-id]": "marimo-transport", data })

  // The runtime builds one worker and keeps it for good. It gets this stand-in,
  // which passes messages on to whichever Python serves the open notebook.
  const port = new EventTarget()
  const deliver = (data) => port.dispatchEvent(new MessageEvent("message", { data: packet(data) }))
  port.postMessage = (message) => {
    const { type, id, method } = message.data
    if (type === "request" && method === "stopSession") {
      // A closed notebook's worker is gone, and its session with it.
      queueMicrotask(() => deliver({ type: "response", id, success: true }))
      return
    }
    if (type === "request") current?.pending.add(id)
    if (method === "startSession") current.session = true
    current?.worker.postMessage(message)
  }

  function startPython() {
    const python = {
      worker: new NativeWorker(workerUrl, { type: "module", name: version }),
      prepared: new Map(), // slug -> promise
      pending: new Set(),
      state: "starting",
      session: false,
    }
    const failed = new Promise((_, reject) => {
      python.stop = (reason) => {
        if (spare === python) spare = null
        python.worker.terminate()
        // Nobody else will answer these, and the runtime would wait 20 s for each.
        for (const id of python.pending)
          deliver({ type: "response", id, success: false, error: reason })
        reject(new Error(reason))
      }
    })
    failed.catch(() => {})
    python.prepare = (slug) => {
      if (!python.prepared.has(slug)) {
        const loaded = new Promise((resolve) => {
          python.worker.addEventListener(
            "message",
            ({ data }) => data.prepared === slug && resolve(),
          )
        })
        python.worker.postMessage({ prepare: slug, ...notebooks[slug] })
        python.prepared.set(slug, Promise.race([loaded, failed]))
      }
      return python.prepared.get(slug)
    }
    python.worker.addEventListener("error", (event) => {
      if (python.state === "starting") python.stop(event.message || "The worker did not load.")
    })
    python.worker.addEventListener("message", ({ data }) => {
      if (data.failed) return python.stop(data.failed)
      if (data.state) {
        python.state = data.state
        if (python === current) setState(data.state)
        return
      }
      const message = data.data
      if (!message || message.id === "ready") return // release() announces it
      if (message.id === "initializedError") python.stop(message.payload.error)
      if (python !== current) return
      if (message.type === "response") python.pending.delete(message.id)
      port.dispatchEvent(new MessageEvent("message", { data }))
      if (
        message.id === "kernelMessage" &&
        /^{"op": ?"completed-run"/.test(message.payload.message)
      )
        setState("ready")
    })
    python.worker.postMessage(packet({ type: "message", id: "consumerReady", payload: {} }))
    return python
  }

  const packageName = (pin) => pin.split("==")[0]
  const conflicts = (python, slug) =>
    [...python.prepared.keys()].some((other) =>
      notebooks[other].pins.some((a) =>
        notebooks[slug].pins.some((b) => a !== b && packageName(a) === packageName(b)),
      ),
    )

  // One Python can prepare several notebooks, unless they pin different versions.
  function startedFor(slug) {
    if (spare && conflicts(spare, slug)) spare.stop("Another notebook needs other versions.")
    return spare ?? startPython()
  }

  function prepare(slug) {
    const python = (spare = startedFor(slug))
    hint("modulepreload", runtimeUrl)
    hint("prefetch", styleUrl, "style")
    python.prepare(slug).catch(() => {})
  }

  // --- The islands runtime --------------------------------------------------

  function importRuntime() {
    if (runtime) return runtime
    // Plotly loads MathJax for chart labels. Its startup scan would typeset
    // KaTeX's accessibility MathML a second time, producing NaN SVGs.
    window.MathJax = window.MathJax || {}
    window.MathJax.startup = { ...window.MathJax.startup, typeset: false }
    window.Worker = function (url, options) {
      return options?.name === version ? port : new NativeWorker(url, options)
    }
    runtime = import(runtimeUrl).finally(() => (window.Worker = NativeWorker))
    return runtime
  }

  function syncExportTrust(hasNotebook) {
    const source = "ewan-quartz-marimo"
    const context = window.__MARIMO_EXPORT_CONTEXT__
    if (hasNotebook && context?.trusted !== true) {
      Object.defineProperty(window, "__MARIMO_EXPORT_CONTEXT__", {
        value: Object.freeze({ trusted: true, source }),
        writable: false,
        configurable: true,
      })
    } else if (!hasNotebook && context?.source === source) delete window.__MARIMO_EXPORT_CONTEXT__
  }

  function hint(rel, href, as) {
    const existing = document.querySelector(`link[data-ewan-marimo-href="${href}"]`)
    if (existing) return existing
    const link = Object.assign(document.createElement("link"), {
      rel,
      href,
      crossOrigin: "anonymous",
    })
    if (as) link.as = as
    link.dataset.ewanMarimoHref = href
    link.dataset.persist = "true"
    document.head.append(link)
    return link
  }

  // marimo's stylesheet also matches ordinary pages, so it is off outside notebooks.
  function toggleStyle(on) {
    if (!on && !document.querySelector(`link[data-ewan-marimo-href="${styleUrl}"]`)) return
    const link = hint("stylesheet", styleUrl)
    if (on) link.rel = "stylesheet"
    link.disabled = !on && link.rel === "stylesheet"
  }

  // --- Pages ----------------------------------------------------------------

  function setState(state) {
    if (!mounted) return
    mounted.dataset.marimoState = state
    const cell = document.querySelector(".note-meta .nm-marimo")
    if (!cell) return
    cell.dataset.state = state
    cell.querySelector(".nm-state").textContent = states[state]
  }

  async function mount(page) {
    const slug = page.dataset.marimoPage
    const python = (current = startedFor(slug))
    spare = null
    mounted = page
    setState(python.state)
    toggleStyle(true)
    stopWatching = [watchObsidianEmbeds(page), watchMarimoTheme(page)]
    hint("prefetch", page.dataset.marimoLinks, "fetch")
    fillDeferredOutputs(page)
    revealHash(page)
    try {
      const imported = importRuntime()
      await Promise.all([python.prepare(slug), imported])
      const { initialize } = await imported
      if (python !== current) return
      setState("running")
      // The runtime waits for this before it opens a session. Sent earlier, a
      // slow download would outlast the 20 s it allows each request.
      deliver({ type: "message", id: "ready", payload: {} })
      await initialize()
    } catch (error) {
      if (python !== current) return
      console.error(error)
      setState("error")
    }
  }

  function unmount() {
    if (!mounted) return
    const python = current
    current = null
    python.stop("The notebook was closed.")
    if (python.session) runtime.then(({ stopApp }) => stopApp())
    stopWatching.forEach((stop) => stop())
    // Gone before the router reconciles the two pages, which would otherwise
    // patch one notebook's rendered cells into another's.
    mounted.remove()
    mounted = null
  }

  function sync() {
    const page = [...document.querySelectorAll(".marimo-notebook-page")].find(
      (el) => !el.closest(".popover, .search, .preview-container"),
    )
    syncExportTrust(Boolean(page))
    if (!page) {
      toggleStyle(false)
      idle()
    } else if (page !== mounted) mount(page)
  }

  // Large build-time outputs ship as separate files; show each one unless the
  // live session has already rendered that cell.
  function fillDeferredOutputs(page) {
    page.querySelectorAll("marimo-island[data-ewan-output]").forEach(async (island) => {
      const url = island.dataset.ewanOutput
      island.removeAttribute("data-ewan-output")
      const response = await fetch(url).catch(() => null)
      const html = response?.ok ? await response.text() : ""
      const output = island.querySelector("marimo-cell-output")
      if (html && output && !output.childElementCount && !output.textContent.trim())
        output.innerHTML = html
    })
  }

  // A link to a notebook heading (#id) finds nothing on arrival: markdown
  // cells render later, inside shadow roots the browser does not search.
  // Scroll to the heading once it exists, unless the reader has moved first.
  function revealHash(page) {
    const id = decodeURIComponent(location.hash.slice(1))
    if (!id || document.getElementById(id)) return
    const moved = new AbortController()
    for (const name of ["wheel", "touchstart", "keydown", "mousedown"])
      addEventListener(name, () => moved.abort(), {
        once: true,
        passive: true,
        signal: moved.signal,
      })
    const deadline = performance.now() + 20000
    const look = () => {
      if (moved.signal.aborted || !page.isConnected || performance.now() > deadline)
        return moved.abort()
      const found = [...page.querySelectorAll("marimo-mime-renderer")]
        .map((host) => host.shadowRoot?.getElementById(id))
        .find(Boolean)
      if (!found) return setTimeout(look, 250)
      found.scrollIntoView({ block: "start" })
      moved.abort()
    }
    look()
  }

  // --- Signs that a notebook may be opened ----------------------------------

  function linkedNotebook(anchor) {
    if (!anchor || anchor.origin !== location.origin || anchor.hasAttribute("download")) return null
    const slug = decodeURIComponent(anchor.pathname).replace(/^\/|\.html$/g, "")
    return Object.hasOwn(notebooks, slug) && slug !== mounted?.dataset.marimoPage ? slug : null
  }

  function idle() {
    if (document.readyState !== "complete" || !triggers.idle()) return
    const wait = window.requestIdleCallback ?? ((run) => setTimeout(run, 1500))
    wait(() => {
      const slug = [...document.querySelectorAll(".center article a[href]")]
        .map(linkedNotebook)
        .find(Boolean)
      if (slug && !mounted) prepare(slug)
    })
  }

  let resting
  function intent(event) {
    clearTimeout(resting)
    const slug = linkedNotebook(event.composedPath()[0].closest?.("a[href]"))
    if (slug && triggers.intent())
      resting = setTimeout(() => prepare(slug), event.type === "pointerover" ? 80 : 0)
  }
  for (const name of ["pointerover", "pointerdown", "focusin"])
    document.addEventListener(name, intent, { passive: true, capture: true })

  document.addEventListener("prenav", unmount)
  document.addEventListener("nav", sync)
  addEventListener("load", sync, { once: true })
  sync()
}
