import type {Arrayable} from "../types"

/** Marker in decimated output that breaks the polyline (a non-finite point). */
export const BREAK = -1

/**
 * Screen-space min-max decimation of a polyline.
 *
 * Points are grouped into consecutive runs falling into the same pixel column
 * (`floor(sx*scale)`). Of each run only the first, last, minimum-y and maximum-y
 * points are kept, in their original order. At the given resolution the result
 * is visually identical to drawing all points, while the output size is bounded
 * by `~4 * columns` for x-monotonic data.
 *
 * Columns left of `x0` or right of `x1` (screen units) are collapsed into one
 * bucket each, so zoomed-in views of huge data stay cheap.
 *
 * Non-finite points are dropped and emitted as `BREAK`.
 *
 * Returns indices into `sx`/`sy` (and `BREAK` markers).
 */
export function minmax_decimate(
  sx: Arrayable<number>,
  sy: Arrayable<number>,
  start: number, end: number,
  x0: number, x1: number,
  scale: number = 1,
): Int32Array {
  const lo = Math.floor(x0*scale) - 1
  const hi = Math.floor(x1*scale) + 1

  // Upper bound for x-monotonic data; grown on demand otherwise.
  let out = new Int32Array(Math.min(end - start + 1, 4*(hi - lo + 2) + 16))
  let n = 0

  const push = (i: number) => {
    if (n == out.length) {
      const grown = new Int32Array(Math.min(2*out.length, 4*(end - start) + 1))
      grown.set(out)
      out = grown
    }
    out[n++] = i
  }

  let col = NaN
  let first = -1
  let last = -1
  let imin = -1
  let imax = -1
  let ymin = Infinity
  let ymax = -Infinity

  const flush = () => {
    if (first == -1) {
      return
    }
    // emit first, min, max, last in index order without duplicates
    let a = imin
    let b = imax
    if (a > b) {
      const t = a
      a = b
      b = t
    }
    push(first)
    if (a != first) {
      push(a)
    }
    if (b != a && b != first) {
      push(b)
    }
    if (last != b && last != first) {
      push(last)
    }
    first = -1
  }

  for (let i = start; i < end; i++) {
    const sx_i = sx[i]
    const sy_i = sy[i]

    if (!isFinite(sx_i + sy_i)) {
      flush()
      col = NaN
      if (n != 0 && out[n-1] != BREAK) {
        push(BREAK)
      }
      continue
    }

    let c = Math.floor(sx_i*scale)
    if (c < lo) {
      c = lo
    } else if (c > hi) {
      c = hi
    }

    if (c !== col) {
      flush()
      col = c
      first = last = imin = imax = i
      ymin = ymax = sy_i
    } else {
      last = i
      if (sy_i < ymin) {
        ymin = sy_i
        imin = i
      }
      if (sy_i > ymax) {
        ymax = sy_i
        imax = i
      }
    }
  }
  flush()

  return out.subarray(0, n)
}
