import {expect} from "#framework/assertions"

import {create_glyph_renderer_view} from "./_util"
import {Line} from "@bokehjs/models/glyphs/line"
import {Range1d} from "@bokehjs/models/ranges/range1d"
import type {Context2d} from "@bokehjs/core/util/canvas"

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
})
