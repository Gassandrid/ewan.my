import fs from "node:fs/promises"
import path from "node:path"
import { MODULE_PATH, MODULE_SOURCE } from "./components.js"

// Writes the homepage's module; components.js loads it there alone.
export default function EigenbranchAssets() {
  return {
    name: "EigenbranchAssets",
    async *emit({ argv }) {
      const outfile = path.join(argv.output, MODULE_PATH)
      await fs.mkdir(path.dirname(outfile), { recursive: true })
      await fs.writeFile(outfile, MODULE_SOURCE)
      yield outfile
    },
  }
}
