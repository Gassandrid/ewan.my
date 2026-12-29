import fs from "node:fs"
import path from "node:path"
import { Fragment, h } from "preact"
import { simplifySlug, slugifyFilePath } from "@quartz-community/utils/path"
import { browserPlans } from "../ewan-marimo/index.js"

const MARIMO_ISLANDS_VERSION = "0.25.2"
const CDN = "https://cdn.jsdelivr.net"
const PACKAGE_ROOT = `${CDN}/npm/@marimo-team/islands@${MARIMO_ISLANDS_VERSION}/dist`
const RUNTIME_URL = `${PACKAGE_ROOT}/main.js`
const STYLE_URL = `${PACKAGE_ROOT}/style.css`
// main.js of this version starts this worker.
const WORKER_URL = `${PACKAGE_ROOT}/assets/worker-HPY9fbhz.js`
const PYODIDE_ROOT = `${CDN}/pyodide/v314.0.0/full`

const read = (name) => fs.readFileSync(new URL(name, import.meta.url), "utf8")
const embed = (name) => read(name).replace("export function", "function")

// Notes link a notebook as Obsidian needs, `[[Name.marimo.py]]`. Quartz would
// resolve that to the source file, which downloads; point it at the page.
export function linkNotebookPages(src, allFiles = []) {
  const stems = allFiles
    .filter((fp) => fp.endsWith(".marimo.py"))
    .map((fp) => fp.slice(0, -".marimo.py".length))
  return src.replace(
    /(?<!!)\[\[([^\[\]|#\n]+?)\.marimo(?:\.py)?(#[^\[\]|\n]*)?(\\?\|[^\[\]\n]*)?\]\]/gi,
    (link, target, anchor = "", alias) => {
      const name = target.trim().toLowerCase()
      const matches = stems.filter((stem) => {
        const lower = stem.toLowerCase()
        return lower === name || lower.endsWith(`/${name}`)
      })
      if (matches.length !== 1) return link
      return `[[${matches[0]}${anchor}${alias ?? `|${target.trim().split("/").at(-1)}`}]]`
    },
  )
}

/** Each notebook page with what the browser installs and imports for it. */
function notebookPages(ctx) {
  const files = (ctx.allFiles ?? []).filter((fp) => fp.endsWith(".marimo.py"))
  const plans = browserPlans(files.map((fp) => path.join(ctx.argv?.directory ?? "content", fp)))
  return Object.fromEntries(
    files.map((fp, i) => [
      simplifySlug(slugifyFilePath(fp.replace(/\.marimo\.py$/, ".md"))),
      plans[i],
    ]),
  )
}

export function loaderScript(notebooks) {
  const workerSource = `import ${JSON.stringify(WORKER_URL)}
${embed("./worker.js")}
preparePackages(${JSON.stringify(read("./prepare.py"))})`
  const config = {
    notebooks,
    version: MARIMO_ISLANDS_VERSION,
    runtimeUrl: RUNTIME_URL,
    styleUrl: STYLE_URL,
    workerSource,
  }
  return `(() => {
${embed("./obsidian-embeds.js")}
${embed("./theme.js")}
${embed("./loader.js")}
loadNotebooks(${JSON.stringify(config)})
})()`
}

// marimo's mark after every link to a notebook, wherever the site draws one.
export function markStyles(slugs) {
  if (slugs.length === 0) return ""
  const links = slugs.flatMap((slug) => [
    `[href$=${JSON.stringify(`/${slug}`)}]`,
    `[href*=${JSON.stringify(`/${slug}#`)}]`,
  ])
  const mark = `url("data:image/svg+xml,${encodeURIComponent(read("./mark.svg").trim())}")`
  return `:root { --marimo-mark: ${mark}; }
a:is(${links.join(", ")}):not(.rm-open, .breadcrumb-element a)::after {
  /* The no-break space keeps the mark on the line of the last word. */
  content: "\\a0";
  padding-left: 0.72em;
  margin-left: 0.18em;
  background: currentColor;
  mask: var(--marimo-mark) no-repeat right center / 0.78em;
  opacity: 0.75;
}`
}

// Direct visits: start the runtime and Pyodide while the HTML is still parsing.
// The loader finds these by data-ewan-marimo-href and does not add them twice.
function MarimoHints() {
  const hint = (rel, href, as) =>
    h("link", {
      rel,
      href,
      as,
      crossorigin: "anonymous",
      "data-ewan-marimo-href": href,
      "data-persist": "true",
    })
  return h(
    Fragment,
    null,
    h("link", { rel: "preconnect", href: CDN, crossorigin: "anonymous" }),
    hint("modulepreload", RUNTIME_URL),
    hint("preload", STYLE_URL, "style"),
    hint("prefetch", `${PYODIDE_ROOT}/pyodide.asm.wasm`, "fetch"),
    hint("prefetch", `${PYODIDE_ROOT}/python_stdlib.zip`, "fetch"),
  )
}

export default function MarimoResources() {
  return {
    name: "MarimoResources",
    textTransform(ctx, src) {
      return linkNotebookPages(src, ctx?.allFiles)
    },
    externalResources(ctx) {
      const notebooks = notebookPages(ctx)
      return {
        additionalHead: [(fileData) => (fileData.isMarimo ? MarimoHints() : null)],
        css: [{ content: markStyles(Object.keys(notebooks)), inline: true }],
        js: [
          {
            script: loaderScript(notebooks),
            loadTime: "afterDOMReady",
            contentType: "inline",
            spaPreserve: true,
          },
        ],
      }
    },
  }
}
