// Runs in the islands runtime's own worker, beside its code. Loads and imports a
// notebook's packages when the page asks, which may be long before the runtime
// opens a session. Only one notebook is prepared at a time.
export function preparePackages(source) {
  const booted = new Promise((resolve) => {
    const poll = setInterval(() => {
      if (!self.pyodide) return
      clearInterval(poll)
      resolve(self.pyodide)
    }, 20)
  })
  const prepare = booted.then((pyodide) => {
    self.postMessage({ state: "packages" })
    const scope = pyodide.globals.get("dict")()
    pyodide.runPython(source, { globals: scope })
    return scope.get("prepare")
  })
  let queue = prepare
  self.addEventListener("message", ({ data }) => {
    if (!data.prepare) return
    queue = queue
      .then(async () => (await prepare)(JSON.stringify(data)))
      .then(
        () => self.postMessage({ prepared: data.prepare }),
        (error) => self.postMessage({ failed: String(error) }),
      )
  })
}
