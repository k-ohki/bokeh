import {XYGlyph, XYGlyphView} from "./xy_glyph"
import {generic_line_scalar_legend, line_interpolation} from "./utils"
import type {PointGeometry, SpanGeometry} from "core/geometry"
import type {Arrayable, Rect} from "core/types"
import type * as p from "core/properties"
import * as mixins from "core/property_mixins"
import type * as visuals from "core/visuals"
import * as hittest from "core/hittest"
import type {Context2d} from "core/util/canvas"
import {Selection} from "../selections/selection"
import {minmax_decimate, BREAK} from "core/util/decimation"
import {Enum} from "core/kinds"
import type {LineGL} from "./webgl/line_gl"

/** 1: finite and non-decreasing, -1: finite and non-increasing, 0: otherwise. */
type Order = 1 | -1 | 0

function order_of(a: Arrayable<number>): Order {
  const n = a.length
  let inc = true
  let dec = true
  for (let i = 0; i < n; i++) {
    const v = a[i]
    if (!isFinite(v)) {
      return 0
    }
    if (i > 0) {
      const d = v - a[i-1]
      if (d < 0) {
        inc = false
      } else if (d > 0) {
        dec = false
      }
      if (!inc && !dec) {
        return 0
      }
    }
  }
  return inc ? 1 : -1
}

/** First index `i` in `[lo, hi)` with `order*a[i] >= v`, or `hi` if none. `order*a` must be non-decreasing. */
function lower_bound(a: Arrayable<number>, order: 1 | -1, v: number, lo: number, hi: number): number {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (order*a[mid] < v) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

/** First index `i` in `[lo, hi)` with `order*a[i] > v`, or `hi` if none. `order*a` must be non-decreasing. */
function upper_bound(a: Arrayable<number>, order: 1 | -1, v: number, lo: number, hi: number): number {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (order*a[mid] <= v) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

/** Range `[start, end)` of segments `i` (between points `i` and `i+1`) whose extent along a monotonic
 *  coordinate `a` intersects `[v0, v1]`. Segments outside the range can't come closer than that. */
function segment_range(a: Arrayable<number>, order: 1 | -1, v0: number, v1: number): [number, number] {
  const n = a.length
  if (n < 2) {
    return [0, 0]
  }
  const [lo, hi] = order == 1 ? [v0, v1] : [-v1, -v0]
  // segment i reaches lo iff order*a[i+1] >= lo; starts before hi iff order*a[i] <= hi
  const start = Math.max(lower_bound(a, order, lo, 1, n) - 1, 0)
  const end = Math.min(upper_bound(a, order, hi, 0, n - 1), n - 1)
  return [start, Math.max(start, end)]
}

export interface LineView extends Line.Data {}

export class LineView extends XYGlyphView {
  declare model: Line
  declare visuals: Line.Visuals

  /** @internal */
  declare glglyph?: LineGL

  // Monotonicity of the coordinates, computed lazily on the first hit test and invalidated
  // when the data (x, y) or the mapping (sx) changes. Lets hit tests skip all but the
  // segments near the query, e.g. for time series with millions of points.
  private _sx_order: Order | null = null
  private _x_order: Order | null = null
  private _y_order: Order | null = null

  protected override _set_data(indices: number[] | null): void {
    super._set_data(indices)
    this._x_order = null
    this._y_order = null
    this._sx_order = null
  }

  protected override _map_data(): void {
    super._map_data()
    this._sx_order = null
  }

  protected get sx_order(): Order {
    if (this._sx_order == null) {
      this._sx_order = order_of(this.sx)
    }
    return this._sx_order
  }

  protected get x_order(): Order {
    if (this._x_order == null) {
      this._x_order = order_of(this.x)
    }
    return this._x_order
  }

  protected get y_order(): Order {
    if (this._y_order == null) {
      this._y_order = order_of(this.y)
    }
    return this._y_order
  }

  override async load_glglyph() {
    const {LineGL} = await import("./webgl/line_gl")
    return LineGL
  }

  protected override _compute_can_use_webgl(): boolean {
    // Min-max decimation is done on the CPU and the reduced path is drawn on
    // canvas, which is faster than uploading all points to the GPU.
    return this.model.decimation == "none"
  }

  protected _should_decimate(indices: number[], n: number): boolean {
    if (this.model.decimation == "none") {
      return false
    }
    // only for the full, contiguous index range (i.e. no selection subsets)
    const k = indices.length
    if (k != n || k == 0 || indices[0] != 0 || indices[k-1] != n-1) {
      return false
    }
    const {width} = this.renderer.plot_view.frame.bbox
    return n > 4*Math.max(width*this.canvas.pixel_ratio, 1)
  }

  protected _paint_decimated(ctx: Context2d, sx: Arrayable<number>, sy: Arrayable<number>): void {
    const {x0, x1} = this.renderer.plot_view.frame.bbox
    const decimated = minmax_decimate(sx, sy, 0, sx.length, x0, x1, this.canvas.pixel_ratio)

    let move = true
    ctx.beginPath()
    for (const i of decimated) {
      if (i == BREAK) {
        move = true
      } else if (move) {
        ctx.moveTo(sx[i], sy[i])
        move = false
      } else {
        ctx.lineTo(sx[i], sy[i])
      }
    }
    this.visuals.line.set_value(ctx)
    ctx.stroke()
  }

  protected _paint(ctx: Context2d, indices: number[], data?: Partial<Line.Data>): void {
    const {sx, sy} = {...this, ...data}

    if (this._should_decimate(indices, sx.length)) {
      this._paint_decimated(ctx, sx, sy)
      return
    }
    const nonselection = this.parent.nonselection_glyph == this

    let iprev: number | null = null
    const gap = (i: number) => iprev != null && i - iprev != 1

    let move = true
    ctx.beginPath()

    for (const i of indices) {
      const sx_i = sx[i]
      const sy_i = sy[i]

      if (nonselection && !move && iprev != null && i-iprev > 1 && isFinite(sx[iprev+1] + sy[iprev+1])) {
        ctx.lineTo(sx[iprev+1], sy[iprev+1]) // End of previous line
      }

      if (!isFinite(sx_i + sy_i)) {
        move = true
      } else {
        if (move || gap(i)) {
          if (nonselection && i > 0 && isFinite(sx[i-1] + sy[i-1])) {
            ctx.moveTo(sx[i-1], sy[i-1]) // Start of new line
            ctx.lineTo(sx_i, sy_i)
          } else {
            ctx.moveTo(sx_i, sy_i)
          }
          move = false
        } else {
          ctx.lineTo(sx_i, sy_i)
        }

        iprev = i
      }
    }

    if (nonselection && !move && iprev != null) {
      const n = sx.length
      if (iprev < n-1 && isFinite(sx[iprev+1] + sy[iprev+1])) {
        ctx.lineTo(sx[iprev+1], sy[iprev+1]) // End of final line
      }
    }

    this.visuals.line.set_value(ctx)
    ctx.stroke()
  }

  protected override _hit_point(geometry: PointGeometry): Selection {
    /* Check if the point geometry hits this line glyph and return an object
    that describes the hit result:
      Args:
        * geometry (object): object with the following keys
          * sx (float): screen x coordinate of the point
          * sy (float): screen y coordinate of the point
          * type (str): type of geometry (in this case it's a point)
    */
    const result = new Selection()
    const point = {x: geometry.sx, y: geometry.sy}
    let shortest = 9999
    const threshold = Math.max(2, this.line_width.value/2)

    // Only segments whose screen x extent comes within the threshold can be hit (the +1 px
    // margin keeps rounding in dist_to_segment from changing the result).
    const {sx} = this
    const order = this.sx_order
    const [start, end] = order == 0
      ? [0, Math.max(sx.length - 1, 0)]
      : segment_range(sx, order, geometry.sx - threshold - 1, geometry.sx + threshold + 1)

    for (let i = start; i < end; i++) {
      const p0 = {x: this.sx[i],     y: this.sy[i]}
      const p1 = {x: this.sx[i + 1], y: this.sy[i + 1]}
      const dist = hittest.dist_to_segment(point, p0, p1)

      if (dist < threshold && dist < shortest) {
        shortest = dist
        result.add_to_selected_glyphs(this.model)
        result.view = this
        result.line_indices = [i]
      }
    }

    return result
  }

  protected override _hit_span(geometry: SpanGeometry): Selection {
    const {sx, sy} = geometry

    let val: number
    let values: Arrayable<number>
    let order: Order
    if (geometry.direction == "v") {
      val = this.renderer.yscale.invert(sy)
      values = this.y
      order = this.y_order
    } else {
      val = this.renderer.xscale.invert(sx)
      values = this.x
      order = this.x_order
    }

    const [start, end] = order == 0
      ? [0, Math.max(values.length - 1, 0)]
      : segment_range(values, order, val, val)

    const indices = []
    for (let i = start; i < end; i++) {
      const curr = values[i]
      const next = values[i + 1]

      if ((curr <= val && val <= next) || (next <= val && val <= curr)) {
        indices.push(i)
      }
    }

    const result = new Selection()
    if (indices.length != 0) {
      result.add_to_selected_glyphs(this.model)
      result.view = this
      result.line_indices = indices
    }
    return result
  }

  get_interpolation_hit(i: number, geometry: PointGeometry | SpanGeometry): [number, number] {
    const [x2, y2, x3, y3] = [this.x[i], this.y[i], this.x[i+1], this.y[i+1]]
    return line_interpolation(this.renderer, geometry, x2, y2, x3, y3)
  }

  override draw_legend_for_index(ctx: Context2d, bbox: Rect, _index: number): void {
    generic_line_scalar_legend(this.visuals, ctx, bbox)
  }
}

export const LineDecimation = Enum("none", "minmax")
export type LineDecimation = typeof LineDecimation["__type__"]

export namespace Line {
  export type Attrs = p.AttrsOf<Props>

  export type Props = XYGlyph.Props & Mixins & {
    decimation: p.Property<LineDecimation>
  }

  export type Mixins = mixins.LineScalar

  export type Visuals = XYGlyph.Visuals & {line: visuals.LineScalar}

  export type Data = p.GlyphDataOf<Props>
}

export interface Line extends Line.Attrs {}

export class Line extends XYGlyph {
  declare properties: Line.Props
  declare __view_type__: LineView

  constructor(attrs?: Partial<Line.Attrs>) {
    super(attrs)
  }

  static {
    this.prototype.default_view = LineView

    this.mixins<Line.Mixins>(mixins.LineScalar)

    this.define<Line.Props>(() => ({
      decimation: [ LineDecimation, "none" ],
    }))
  }
}
