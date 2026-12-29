import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"
import { buildSync } from "esbuild"
import { h } from "preact"

// The branch grows on the homepage alone, so its code is one module of its own
// (emitted by index.js) that the homepage preloads, and no part of every page's scripts.
export const MODULE_PATH = "static/ewan-eigenbranch.js"
export const MODULE_SOURCE = buildSync({
  entryPoints: [fileURLToPath(new URL("./banner.js", import.meta.url))],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  write: false,
}).outputFiles[0].text

// The file name stays fixed, so the URL carries the source hash: a deploy
// must not be hidden behind the browser's cached copy of the last one.
const MODULE_URL = `./${MODULE_PATH}?v=${createHash("sha256").update(MODULE_SOURCE).digest("hex").slice(0, 10)}`

// The banner slot stays the florilegium embed (ewan-svg-embeds): its boats show
// without script or WebGL2, and disabling this plugin restores them. The slot
// override lives in custom.scss, because component CSS is layered and loses to it.
const CSS = `
.florilegium-banner>canvas.eigenbranch{position:absolute;inset:0;width:100%;height:100%;display:block}
`

const LOADER = `(() => {
  let ticket = 0, current
  const stop = () => { ticket++; current?.stop(); current = undefined }
  document.addEventListener("prenav", stop)
  document.addEventListener("nav", async () => {
    const host = document.querySelector('html.eigenbranch body[data-slug="index"] .florilegium-banner')
    if (!host) return stop()
    const mine = ++ticket
    const module = await import(new URL(${JSON.stringify(MODULE_URL)}, document.baseURI).href)
    if (mine !== ticket || !host.isConnected) return
    current = module
    module.mount(host)
  })
})();`

export function EigenbranchBanner() {
  function Component({ fileData } = {}) {
    if (fileData?.slug !== "index") return null
    return h("link", { rel: "modulepreload", href: MODULE_URL })
  }
  Component.displayName = "EigenbranchBanner"
  Component.css = CSS
  Component.beforeDOMLoaded = `if (window.WebGL2RenderingContext) document.documentElement.classList.add("eigenbranch");`
  Component.afterDOMLoaded = LOADER
  return Component
}
