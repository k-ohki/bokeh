// Curated BokehJS test run for this fork's CI.
//
// Runs only the unit-test suites that cover the fast rendering path
// (data -> properties -> glyphs -> renderer -> plot) plus the JS/Python
// defaults consistency check. Integration (image baseline) tests are skipped.
//
//   pnpm run test:ci            # curated unit + defaults
//   pnpm run test:ci -- --all   # full unit suite + defaults

import {spawnSync} from "node:child_process"

// Matched as substrings of suite descriptions (see test/devtools/discovery.ts).
const KEYWORDS = [
  // core: data transfer, properties, spatial/decimation
  "core/util",
  "bbox module",
  "serialization",
  "core/kinds",
  "properties module",
  "core/has_props",
  "core/uniforms",
  "core/visuals",
  "hittest",
  "SelectionManager",
  // glyphs used for large data
  "glyph module",
  "Line",
  "Scatter",
  "Rect",
  "Image",
  // data sources (streaming/patching)
  "column_data_source",
  "CDSView",
  // ranges, scales, frame, plot
  "DataRange1d",
  "range1d",
  "linear_scale",
  "LogScale",
  "CartesianFrame",
  "Canvas",
  "GlyphRendererView",
  "Plot module",
]

const all = process.argv.includes("--all")

function make(...args) {
  const {status} = spawnSync(process.execPath, ["make", ...args], {stdio: "inherit"})
  if (status !== 0) {
    process.exit(status ?? 1)
  }
}

make("test:unit", ...(all ? [] : KEYWORDS.map((k) => `--keyword=${k}`)))
make("test:defaults")
