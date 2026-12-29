import assert from "node:assert/strict"
import test from "node:test"
import EwanCharts from "./ewan-charts/index.js"
import EwanCitations from "./ewan-citations/index.js"
import EwanFonts, { BODY_FONT, HEADING_FONT } from "./ewan-fonts/index.js"
import GaggiMatePage from "./ewan-gaggimate-page/index.js"
import { patchGraphRuntime } from "./ewan-graph/components.js"
import { LorenzBackground } from "./ewan-lorenz/components.js"
import { compileObsidianLinks } from "./ewan-marimo/index.js"
import MarimoResources, { linkNotebookPages, markStyles } from "./ewan-marimo-resources/index.js"
import MorrisLecarPage from "./ewan-morris-lecar-page/index.js"
import EwanMorrisLecar from "./ewan-morris-lecar/index.js"
import EwanRunPython from "./ewan-run-python/index.js"
import { Telemetry } from "./ewan-telemetry/components.js"
import { QuartzTOC } from "./ewan-quartz-toc/components.js"
import EwanSvgEmbeds, {
  buildSvgIndex,
  resolveSvgObjects,
  themeFlorilegiumBanner,
} from "./ewan-svg-embeds/index.js"

function transformCode(plugin, node) {
  const tree = { type: "root", children: [node] }
  plugin.markdownPlugins()[0]()(tree)
  return tree.children[0]
}
test("RunPython emits escaped runnable blocks and lazy runtimes", () => {
  const p = EwanRunPython({ languages: ["python-r"] })
  const r = transformCode(p, { type: "code", lang: "python-r", value: 'print("<safe>")' })
  assert.match(r.value, /data-python-run=/)
  assert.match(r.value, /&lt;safe&gt;/)
  const s = p.externalResources().js[0].script
  assert.match(s, /import\("\/static\/js\/python-runner\.js"\)/)
  assert.match(s, /root\?\.querySelector/)
  assert.match(s, /ticket === generation/)
  assert.doesNotMatch(s, /cdn\.jsdelivr|cdnjs/)
  assert.equal(p.externalResources().js[0].src, undefined)
})
test("charts and CalPlot share demand-loaded D3", () => {
  const p = EwanCharts()
  const r = transformCode(p, { type: "code", lang: "chart", value: "source: /x.json\nx: t\ny: v" })
  assert.match(r.value, /data-chart-config=/)
  const s = p.externalResources().js[0].script
  assert.match(s, /\[data-calplot\]/)
  assert.match(s, /d3@7/)
  assert.match(s, /containers\.length === 0 && calendars\.length === 0/)
})
test("Marimo assets are pinned and conditional", () => {
  const s = MarimoResources().externalResources({
    allFiles: ["Thoughts/Eigenfish.marimo.py", "Thoughts/Regular.md"],
  }).js[0].script
  assert.doesNotThrow(() => new Function(s))
  assert.match(s, /"thoughts\/eigenfish":\{"pins":\[\],"modules":\["numpy"\]\}/)
  assert.doesNotMatch(s, /"thoughts\/regular"/)
  assert.match(s, /islands@0\.25\.2/)
  assert.doesNotMatch(s, /location\.(reload|replace|assign)/, "notebooks open without a reload")
})

test("Links to notebooks carry marimo's mark, and other links do not", () => {
  const css = markStyles(["thoughts/eigenfish"])
  assert.match(css, /\[href\$="\/thoughts\/eigenfish"\]/)
  assert.match(css, /\[href\*="\/thoughts\/eigenfish#"\]/)
  assert.equal(markStyles([]), "")
})

test("Marimo markdown compiles Obsidian links with Quartz shortest-path semantics", () => {
  const compiled = compileObsidianLinks(
    'mo.md("Inspired by [[Simon Conradi|Conradi]] and [[Personal Canon]].")',
    "thoughts/eigenfish",
    ["thoughts/eigenfish", "people/simon-conradi", "personal-canon"],
  )
  assert.deepEqual(compiled.replacements, {
    "Simon Conradi|Conradi": { label: "Conradi", href: "../people/simon-conradi" },
    "Personal Canon": { label: "Personal Canon", href: "../personal-canon" },
  })
  assert.deepEqual(compiled.links, ["people/simon-conradi", "personal-canon"])
})
test("custom pages expose canonical slugs and frames", () => {
  const g = GaggiMatePage(),
    m = MorrisLecarPage()
  assert.equal(g.generate()[0].slug, "pages/gaggimate-extractions")
  assert.equal(g.layout, "content")
  assert.equal(m.generate()[0].slug, "pages/morris-lecar")
  assert.equal(m.frame, "full-width")
})
test("expensive runtimes are guarded", () => {
  const morris = EwanMorrisLecar().externalResources().js[0].script
  assert.match(morris, /getElementById\('ml-app'\)/)
  assert.ok(
    morris.indexOf("if (!root) return") < morris.indexOf("import('/static/js/morris-lecar.js')"),
  )
  assert.match(morris, /ticket !== generation/)
  const l = LorenzBackground()
  assert.match(l.afterDOMLoaded, /prefers-reduced-motion/)
  assert.match(l.afterDOMLoaded, /deviceMemory/)
  assert.match(l.afterDOMLoaded, /hardwareConcurrency/)
  assert.match(Telemetry().afterDOMLoaded, /data-ewan-telemetry/)
})

test("v4 typography and proportional TOC remain available", () => {
  const preloads = EwanFonts().externalResources().additionalHead
  assert.deepEqual(
    preloads.map((link) => link.props.href),
    [HEADING_FONT, BODY_FONT],
  )
  const toc = QuartzTOC()
  assert.match(toc.css, /quartztoc-rail-thumb/)
  assert.match(toc.afterDOMLoaded, /--toc-y/)
})

test("citations retain the v4 bibliography structure and external-link labels", () => {
  const tree = {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "span",
        properties: { id: "citation--paper--1" },
        children: [
          {
            type: "element",
            tagName: "a",
            properties: { href: "#bib-paper" },
            children: [{ type: "text", value: "Paper, 2026" }],
          },
        ],
      },
      {
        type: "element",
        tagName: "div",
        properties: { className: ["references"], role: "doc-bibliography" },
        children: [
          {
            type: "element",
            tagName: "div",
            properties: { className: ["csl-entry"], id: "bib-paper" },
            children: [
              {
                type: "text",
                value: "E. Author (2026). A paper. https://arxiv.org/abs/2401.01234v2",
              },
            ],
          },
        ],
      },
    ],
  }

  for (const transformer of EwanCitations().htmlPlugins()) transformer()(tree)

  assert.equal(tree.children[0].tagName, "cite")
  assert.equal(tree.children[0].children[0].properties["data-bib"], true)
  assert.equal(tree.children[0].children[0].properties["data-no-popover"], true)
  assert.equal(tree.children[1].tagName, "section")
  assert.deepEqual(tree.children[1].properties.className, ["bibliography"])
  assert.equal(tree.children[1].children[0].tagName, "h2")
  assert.equal(tree.children[1].children[0].children[0].value, "Bibliography")
  assert.equal(tree.children[1].children[1].children[0].tagName, "li")
  assert.match(JSON.stringify(tree.children[1]), /arXiv preprint arXiv:2401\.01234/)
  assert.match(JSON.stringify(tree.children[1]), /\[arXiv\]/)
})

test("Obsidian SVG embeds resolve unique attachment basenames", () => {
  const index = buildSvgIndex([
    "attachments/florilegium-banner.svg",
    "attachments/other.svg",
    "duplicates/other.svg",
  ])
  assert.equal(index.get("florilegium-banner.svg"), "attachments/florilegium-banner.svg")
  assert.equal(index.has("other.svg"), false)
  assert.equal(
    resolveSvgObjects(
      '<object data="florilegium-banner.svg" type="image/svg+xml"></object>',
      "index",
      index,
    ),
    '<object data="./attachments/florilegium-banner.svg" type="image/svg+xml"></object>',
  )
  assert.equal(EwanSvgEmbeds().name, "EwanSvgEmbeds")
})

test("the home banner uses the site theme without an isolated SVG document", () => {
  const plugin = EwanSvgEmbeds()
  const transform = plugin.markdownPlugins({
    allSlugs: ["attachments/florilegium-banner.svg"],
  })[0]()
  const tree = {
    type: "root",
    children: [
      {
        type: "html",
        value: '<object data="florilegium-banner.svg" type="image/svg+xml"></object>',
      },
    ],
  }
  transform(tree, { data: { slug: "index" }, path: "content/index.md" })
  const banner = tree.children[0].value
  assert.match(banner, /class="florilegium-banner"/)
  assert.match(
    banner,
    /--florilegium-image:url\(&quot;\.\/attachments\/florilegium-banner\.svg&quot;\)/,
  )
  assert.match(banner, /<img src="\.\/attachments\/florilegium-banner\.svg" alt="Sailing boats/)
  const dimensions = banner.match(/width="(\d+)" height="(\d+)"/)
  assert.ok(dimensions, "the lazy image must reserve height before its first load")
  assert.equal(Number(dimensions[1]) / Number(dimensions[2]), 2964.6 / 460.09)
  assert.doesNotMatch(banner, /<object|<path/)
})

test("banner theming leaves other pages, ambiguous assets, and remote SVGs unchanged", () => {
  const index = buildSvgIndex(["attachments/florilegium-banner.svg"])
  const local = '<object data="./attachments/florilegium-banner.svg"></object>'
  assert.equal(themeFlorilegiumBanner(local, "thoughts/index", index), local)
  assert.equal(themeFlorilegiumBanner(local, "index", new Map()), local)
  for (const source of ["./attachments/other.svg", "https://example.com/florilegium-banner.svg"]) {
    const object = `<object data="${source}"></object>`
    assert.equal(themeFlorilegiumBanner(object, "index", index), object)
  }
})

test("graph compatibility patch excludes .base nodes", () => {
  const original = "before for(var Ju in Ku)eu.set(Fu(Ju),Ku[Ju]) after"
  const patched = patchGraphRuntime(original)
  assert.match(patched, /\\\.base/)
  assert.match(patched, /continue/)
  assert.throws(() => patchGraphRuntime("changed upstream"), /runtime changed/)
})

test("Note links to a notebook source go to its page, not the .py download", () => {
  const files = [
    "Thoughts/Eigenfish.marimo.py",
    "Notes/Eigenfish.md",
    "A/Twin.marimo.py",
    "B/Twin.marimo.py",
  ]
  const t = (src) => linkNotebookPages(src, files)
  assert.equal(t("[[Eigenfish.marimo.py|Eigenfish]]"), "[[Thoughts/Eigenfish|Eigenfish]]")
  assert.equal(t("[[Eigenfish.marimo]]"), "[[Thoughts/Eigenfish|Eigenfish]]")
  assert.equal(t("[[thoughts/eigenfish.marimo.py#Part]]"), "[[Thoughts/Eigenfish#Part|eigenfish]]")
  assert.equal(t("| [[Eigenfish.marimo.py\\|Fish]] |"), "| [[Thoughts/Eigenfish\\|Fish]] |")
  for (const kept of [
    "![[Eigenfish.marimo.py]]",
    "[[Twin.marimo.py]]",
    "[[Eigenfish]]",
    "[[Missing.marimo.py]]",
  ])
    assert.equal(t(kept), kept)
  assert.equal(
    MarimoResources().textTransform({ allFiles: files }, "[[Eigenfish.marimo.py]]"),
    "[[Thoughts/Eigenfish|Eigenfish]]",
  )
})

test("committed dist copies stay identical to their sources", async () => {
  const fs = await import("node:fs")
  const path = await import("node:path")
  const root = new URL(".", import.meta.url).pathname
  let compared = 0
  for (const plugin of fs.readdirSync(root, { withFileTypes: true })) {
    const dist = path.join(root, plugin.name, "dist")
    if (!plugin.isDirectory() || !fs.existsSync(dist)) continue
    for (const name of fs.readdirSync(dist)) {
      const copy = fs.readFileSync(path.join(dist, name), "utf8")
      const source = path.join(root, plugin.name, name)
      // A dist file that re-exports its source is not a copy.
      if (!fs.existsSync(source) || copy.includes('from "../')) continue
      assert.equal(copy, fs.readFileSync(source, "utf8"), `${plugin.name}/dist/${name} is stale`)
      compared += 1
    }
  }
  assert.ok(compared > 0)
})

test("TikZ fonts are pinned and travel with the figure, and its copy button works", async () => {
  const { default: EwanTikz, TIKZ_FONTS, TIKZ_RUNTIME } = await import("./ewan-tikz/index.js")
  assert.match(TIKZ_FONTS, /node-tikzjax@\d+\.\d+\.\d+\//)
  const resources = EwanTikz().externalResources()
  assert.equal(resources.css, undefined, "no stylesheet on pages without a figure")
  assert.match(resources.js[0].script, /source-code-button/)
  assert.doesNotThrow(() => new Function(TIKZ_RUNTIME))
})

test("search builds its full-text index on first use, not on every page load", async () => {
  const { Search } = await import("./ewan-search/components.js")
  const runtime = Search({}).afterDOMLoaded
  const initIndex = runtime.match(/function (\w+)\(\)\{return \1\.p\?\?=\(async\(\)=>/)?.[1]
  assert.ok(initIndex, "index initialisation is memoised")
  assert.doesNotMatch(runtime, new RegExp(`\\(\\),await ${initIndex}\\(\\),await`))
  assert.match(runtime, new RegExp(`zIndex="9999"\\),${initIndex}\\(\\)`))
  assert.match(runtime, new RegExp(`=async \\w+=>\\{await ${initIndex}\\(\\);`))
})

test("explorer reveals the current note without scrolling the page", async () => {
  const { Explorer } = await import("./ewan-explorer/components.js")
  const runtime = Explorer({}).afterDOMLoaded
  assert.doesNotMatch(runtime, /scrollIntoView/)
  assert.match(runtime, /\.scrollTo\(\{top:/)
})
