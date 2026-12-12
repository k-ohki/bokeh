import {expect} from "#framework/assertions"

import {minmax_decimate, BREAK} from "@bokehjs/core/util/decimation"

describe("core/util/decimation module", () => {

  describe("minmax_decimate()", () => {

    it("should keep first, min, max and last of each pixel column in order", () => {
      //            col 0 ----------------  col 1 ---------  col 2
      const sx = [0.1, 0.2, 0.3, 0.4, 0.9, 1.1, 1.5, 1.9, 2.5]
      const sy = [5,   9,   1,   4,   6,   3,   3,   3,   7]
      const out = minmax_decimate(sx, sy, 0, sx.length, 0, 10)
      expect([...out]).to.be.equal([0, 1, 2, 4, 5, 7, 8])
    })

    it("should not duplicate when first/last are extrema", () => {
      const sx = [0.1, 0.5, 0.9]
      const sy = [0,   1,   2]
      const out = minmax_decimate(sx, sy, 0, sx.length, 0, 10)
      expect([...out]).to.be.equal([0, 2])
    })

    it("should emit breaks for non-finite points", () => {
      const sx = [0.1, 0.2, NaN, NaN, 1.1, 2.1, Infinity, 3.1]
      const sy = [1,   2,   0,   0,   1,   2,   0,        1]
      const out = minmax_decimate(sx, sy, 0, sx.length, 0, 10)
      expect([...out]).to.be.equal([0, 1, BREAK, 4, 5, BREAK, 7])
    })

    it("should collapse columns outside of the viewport", () => {
      const sx = [-1000, -500, -100, -5, 0.5, 1.5, 50, 500, 5000]
      const sy = [1,     9,    2,    3,  4,   5,   6,  0,   7]
      const out = minmax_decimate(sx, sy, 0, sx.length, 0, 10)
      // left bucket: first=0, max=1, min=0, last=3; right bucket: 6, min=7, max=8, last=8
      expect([...out]).to.be.equal([0, 1, 3, 4, 5, 6, 7, 8])
    })

    it("should respect the scale factor (device pixels)", () => {
      const sx = [0.1, 0.6]
      const sy = [0, 1]
      expect([...minmax_decimate(sx, sy, 0, 2, 0, 10, 1)]).to.be.equal([0, 1])
      expect([...minmax_decimate(sx, sy, 0, 2, 0, 10, 2)]).to.be.equal([0, 1])
      const sx2 = [0.1, 0.2, 0.3, 0.6, 0.7]
      const sy2 = [0, 5, 1, 2, 3]
      expect([...minmax_decimate(sx2, sy2, 0, 5, 0, 10, 1)]).to.be.equal([0, 1, 4])
      expect([...minmax_decimate(sx2, sy2, 0, 5, 0, 10, 2)]).to.be.equal([0, 1, 2, 3, 4])
    })

    it("should bound output size for large monotonic data", () => {
      const n = 1_000_000
      const sx = new Float64Array(n)
      const sy = new Float64Array(n)
      for (let i = 0; i < n; i++) {
        sx[i] = i/n*500
        sy[i] = Math.sin(i)
      }
      const out = minmax_decimate(sx, sy, 0, n, 0, 500)
      expect(out.length).to.be.below(4*502 + 1)
      expect(out[0]).to.be.equal(0)
      expect(out[out.length-1]).to.be.equal(n-1)
      for (let k = 1; k < out.length; k++) {
        expect(out[k] > out[k-1]).to.be.true
      }
    })

    it("should handle non-monotonic data and grow its buffer", () => {
      const n = 10000
      const sx = new Float64Array(n)
      const sy = new Float64Array(n)
      for (let i = 0; i < n; i++) {
        sx[i] = i % 2 == 0 ? 1 : 8
        sy[i] = i
      }
      const out = minmax_decimate(sx, sy, 0, n, 0, 10)
      expect(out.length).to.be.equal(n)
    })

    it("should support empty input", () => {
      expect(minmax_decimate([], [], 0, 0, 0, 10).length).to.be.equal(0)
    })
  })
})
