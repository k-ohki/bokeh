''' 大量の点を持つ線を ``decimation="minmax"`` で描く例。

画面のピクセル列ごとに最初・最後・最小・最大の点だけを描くため、
点数が増えても描画コストはプロットの幅でほぼ決まる。
ホイールで拡大すると、その範囲で改めて間引いて描画する。
線の形（各ピクセル列の最小・最大）は同じだが、重なりが減るぶん
密集部は "none" より細く淡く見える。

'''
import numpy as np

from bokeh.layouts import column
from bokeh.models import ColumnDataSource
from bokeh.plotting import figure, show

N = 300_000
rng = np.random.default_rng(1)
x = np.arange(N, dtype=np.float32)
y = np.cumsum(rng.standard_normal(N)).astype(np.float32)
source = ColumnDataSource(data=dict(x=x, y=y))  # 2つの図で共有

tools = "pan,xwheel_zoom,box_zoom,reset,save"

p1 = figure(title=f"decimation='minmax'（{N:,} 点）", width=900, height=300,
            tools=tools, active_scroll="xwheel_zoom")
p1.line("x", "y", source=source, decimation="minmax")

p2 = figure(title=f"decimation='none'（{N:,} 点、比較用）", width=900, height=300,
            tools=tools, active_scroll="xwheel_zoom", x_range=p1.x_range)
p2.line("x", "y", source=source)

show(column(p1, p2))
