import fs from "node:fs"
import { h } from "preact"

// The faces every page sets its headings and prose in (custom.scss declares them).
export const HEADING_FONT = "/static/spant/Spant-Variable.woff2"
export const BODY_FONT = "/static/ewanfont/book.woff2"

export default function EwanFonts() {
  // The social cards ask Google for the heading face unless it is in their cache, and Google has no Spant.
  fs.mkdirSync("quartz/.quartz-cache/fonts", { recursive: true })
  fs.copyFileSync("quartz/static/spant/Spant-Regular.otf", "quartz/.quartz-cache/fonts/Spant-400")
  return {
    name: "EwanFonts",
    markdownPlugins() {
      return []
    },
    externalResources() {
      return {
        // Both are only discovered once the site's stylesheet has loaded: fetch them alongside the HTML.
        additionalHead: [HEADING_FONT, BODY_FONT].map((href) =>
          h("link", { rel: "preload", href, as: "font", type: "font/woff2", crossorigin: "" }),
        ),
      }
    },
  }
}
