// BokehJS test run for this fork's CI: unit tests + JS/Python defaults consistency.
//
//   pnpm run test:ci

import {spawnSync} from "node:child_process"

function make(...args) {
  const {status} = spawnSync(process.execPath, ["make", ...args], {stdio: "inherit"})
  if (status !== 0) {
    process.exit(status ?? 1)
  }
}

make("test:unit")
make("test:defaults")
