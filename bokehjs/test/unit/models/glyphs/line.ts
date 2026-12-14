import {expect} from "#framework/assertions"

import {create_glyph_renderer_view} from "./_util"
import {Line} from "@bokehjs/models/glyphs/line"
import {Range1d} from "@bokehjs/models/ranges/range1d"
import type {Context2d} from "@bokehjs/core/util/canvas"
import type {Arrayable} from "@bokehjs/core/types"
import type {PointGeometry, SpanGeometry} from "@bokehjs/core/geometry"
import * as hittest from "@bokehjs/core/hittest"
import type {LineView} from "@bokehjs/models/glyphs/line"

function counting_ctx(ctx: Context2d): {count: () => number, restore: () => void} {
  let n = 0
  const {lineTo, moveTo} = ctx
  ctx.lineTo = function(x: number, y: number) {
    n++
    lineTo.call(this, x, y)
  }
  ctx.moveTo = function(x: number, y: number) {
    n++
    moveTo.call(this, x, y)
  }
  return {
    count: () => n,
    restore: () => {
      ctx.lineTo = lineTo
      ctx.moveTo = moveTo
    },
  }
}

describe("Line", () => {

  it("should default to decimation='none'", () => {
    expect(new Line().decimation).to.be.equal("none")
  })

  describe("LineView", () => {
    const n = 100_000
    const x = new Float64Array(n)
    const y = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      x[i] = i
      y[i] = Math.sin(i/10)
    }
    const options = {x_range: new Range1d({start: 0, end: n}), y_range: new Range1d({start: -1, end: 1})}

    async function paint_count(decimation: "none" | "minmax"): Promise<number> {
      const glyph = new Line({x: {field: "x"}, y: {field: "y"}, decimation})
      const renderer_view = await create_glyph_renderer_view(glyph, {x, y}, options)
      const glyph_view = renderer_view.glyph
      const {ctx} = renderer_view.plot_view.canvas_view.primary
      const counter = counting_ctx(ctx)
      try {
        renderer_view.map_data()
        glyph_view.paint(ctx, [...Array(n).keys()])
      } finally {
        counter.restore()
      }
      return counter.count()
    }

    it("should draw all points with decimation='none'", async () => {
      expect(await paint_count("none")).to.be.equal(n)
    })

    it("should draw a bounded number of points with decimation='minmax'", async () => {
      const count = await paint_count("minmax")
      expect(count).to.be.above(0)
      expect(count).to.be.below(4*(200*2 + 4) + 1) // 200px frame, pixel_ratio <= 2
    })

    it("should not build the spatial index for painting", async () => {
      const glyph = new Line({x: {field: "x"}, y: {field: "y"}, decimation: "minmax"})
      const renderer_view = await create_glyph_renderer_view(glyph, {x, y}, options)
      expect(renderer_view.glyph.index.is_built).to.be.false
    })
  })

  describe("hit-testing", () => {
    // Reference: the full scan over all segments (the original implementation).
    function ref_point(view: LineView, geometry: PointGeometry): number[] {
      const {sx, sy} = view
      const point = {x: geometry.sx, y: geometry.sy}
      const threshold = Math.max(2, view.line_width.value/2)
      let shortest = 9999
      let hit: number[] = []
      for (let i = 0; i < sx.length - 1; i++) {
        const dist = hittest.dist_to_segment(point, {x: sx[i], y: sy[i]}, {x: sx[i+1], y: sy[i+1]})
        if (dist < threshold && dist < shortest) {
          shortest = dist
          hit = [i]
        }
      }
      return hit
    }

    function ref_span(values: Arrayable<number>, val: number): number[] {
      const indices = []
      for (let i = 0; i < values.length - 1; i++) {
        const [a, b] = [values[i], values[i+1]]
        if ((a <= val && val <= b) || (b <= val && val <= a)) {
          indices.push(i)
        }
      }
      return indices
    }

    function lcg(seed: number): () => number {
      let s = seed
      return () => {
        s = (s*1664525 + 1013904223) % 4294967296
        return s/4294967296
      }
    }

    const n = 2000
    const rand = lcg(1)
    const inc = new Float64Array(n), dec = new Float64Array(n), walk = new Float64Array(n), gaps = new Float64Array(n), y = new Float64Array(n)
    let acc = 0
    for (let i = 0; i < n; i++) {
      // plateaus (repeated x) give vertical segments
      acc += rand() < 0.1 ? 0 : rand()*2
      inc[i] = acc
      y[i] = Math.sin(i/7)*50 + rand()*20
    }
    const span = acc
    for (let i = 0; i < n; i++) {
      dec[i] = span - inc[i]
      walk[i] = inc[i] + (rand() - 0.5)*30 // not monotonic
      gaps[i] = i % 97 == 50 ? NaN : inc[i]
    }
    const options = {x_range: new Range1d({start: -10, end: span + 10}), y_range: new Range1d({start: -80, end: 80})}

    const cases: [string, Float64Array][] = [["increasing", inc], ["decreasing", dec], ["non-monotonic", walk], ["with NaN", gaps]]
    for (const [name, x] of cases) {
      it(`should give the same hits as a full scan for ${name} x`, async () => {
        const glyph = new Line({x: {field: "x"}, y: {field: "y"}, line_width: 3})
        const view = (await create_glyph_renderer_view(glyph, {x, y}, options)).glyph as LineView
        const q = lcg(2)
        let hits = 0
        for (let k = 0; k < 2000; k++) {
          const j = Math.floor(q()*(n - 1))
          // near a point on the line (likely hits), or anywhere in the frame
          const point: PointGeometry = k % 2 == 0
            ? {type: "point", sx: view.sx[j] + (q() - 0.5)*6, sy: view.sy[j] + (q() - 0.5)*6}
            : {type: "point", sx: q()*200, sy: q()*200}
          const expected = ref_point(view, point)
          hits += expected.length
          expect(view.hit_test(point)?.line_indices ?? []).to.be.equal(expected)
        }
        expect(hits).to.be.above(100)

        for (let k = 0; k < 500; k++) {
          const sx = q()*200, sy = q()*200
          const span_x: SpanGeometry = {type: "span", direction: "h", sx, sy} // compares x
          const span_y: SpanGeometry = {type: "span", direction: "v", sx, sy} // compares y
          const xv = view.renderer.xscale.invert(sx), yv = view.renderer.yscale.invert(sy)
          expect(view.hit_test(span_x)?.line_indices ?? []).to.be.equal(ref_span(x, xv))
          expect(view.hit_test(span_y)?.line_indices ?? []).to.be.equal(ref_span(y, yv))
        }
        // exactly on data values (segment ends)
        for (const j of [0, 1, n >> 1, n - 2, n - 1]) {
          if (!isFinite(x[j])) {
            continue
          }
          const sx = view.renderer.xscale.compute(x[j])
          const xv = view.renderer.xscale.invert(sx)
          expect(view.hit_test({type: "span", direction: "h", sx, sy: 0})?.line_indices ?? []).to.be.equal(ref_span(x, xv))
        }
      })
    }

    it("should follow changes of data and ranges", async () => {
      const glyph = new Line({x: {field: "x"}, y: {field: "y"}})
      const x_range = new Range1d({start: -10, end: span + 10})
      const renderer_view = await create_glyph_renderer_view(glyph, {x: inc, y}, {...options, x_range})
      const view = renderer_view.glyph as LineView
      const at = (j: number): PointGeometry => ({type: "point", sx: view.sx[j], sy: view.sy[j]})

      expect(view.hit_test(at(1000))?.line_indices).to.be.equal(ref_point(view, at(1000)))

      // monotonic -> non-monotonic data
      renderer_view.model.data_source.data = {x: walk, y}
      await renderer_view.set_data()
      renderer_view.map_data()
      for (const j of [10, 500, 1500]) {
        expect(view.hit_test(at(j))?.line_indices).to.be.equal(ref_point(view, at(j)))
      }

      // remapping (e.g. after zoom) with a flipped x range
      renderer_view.model.data_source.data = {x: inc, y}
      await renderer_view.set_data()
      x_range.setv({start: span + 10, end: -10})
      renderer_view.map_data()
      for (const j of [10, 500, 1500]) {
        expect(view.hit_test(at(j))?.line_indices).to.be.equal(ref_point(view, at(j)))
      }
    })
  })
})
