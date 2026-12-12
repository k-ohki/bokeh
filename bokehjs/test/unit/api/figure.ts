import {expect} from "#framework/assertions"

import {figure} from "@bokehjs/api/plotting"
import type {ColumnDataSource} from "@bokehjs/models/sources/column_data_source"

describe("api/plotting figure", () => {
  it("should accept typed arrays as glyph data columns", () => {
    const x = new Float64Array([1, 2, 3])
    const y = new Float32Array([3, 1, 2])
    const p = figure()
    const r = p.line({x, y, decimation: "minmax"})
    const source = r.data_source as ColumnDataSource
    expect(source.get_length()).to.be.equal(3)
    expect(source.get_column("x")).to.be.identical(x)
    expect(source.get_column("y")).to.be.identical(y)
    expect(r.glyph.x).to.be.equal({field: "x"})
    expect(r.glyph.decimation).to.be.equal("minmax")
  })
})
