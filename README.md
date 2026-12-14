# Bokeh — 軽量・高速版

Bokeh 3.10.2 を、大量データを論文品質の見た目のまま高速に描画する用途に向けて、軽量化・高速化したもの。
対象は静的な HTML 出力と、BokehJS の直接利用（Tauri などへの組み込み）。
以下の差分を除き、API は Bokeh 3.10 と同じ。サンプルとデモ: https://k-ohki.github.io/bokeh/

## 使えるもの・使えないもの

- 使える: `bokeh.plotting` / `bokeh.models`（グリフ、注釈、軸、ツール、レイアウト、`CustomJS`）、`save` / `show`（HTML ファイル）、`export_png` / `export_svg`、`bokeh.embed`（`components` / `file_html` / `json_item` / `autoload_static`）、BokehJS の直接利用
- 使えない: Bokeh サーバーとそれに依存する Python コールバック、Jupyter 連携、widgets / DataTable、地図（GMap・タイル）、GraphRenderer、Ajax / ServerSent / GeoJSON データソース、`bokeh.sampledata`、非推奨 API（例: `p.x()` → `p.scatter(marker="x")`）。一覧は [CHANGES.md](CHANGES.md)
- HTML の既定の resources は `inline`（`cdn` は上流の BokehJS を読み込むので使わない）
- `show(obj, **kw)` の追加引数（`title`、`template` など）は `save()` に渡される

## 高速化

| 機能 | 使い方 | 実装 |
|---|---|---|
| 線の min-max 間引き | `p.line(x, y, decimation="minmax")`（既定は `"none"`） | `bokehjs/src/lib/core/util/decimation.ts`、`bokehjs/src/lib/models/glyphs/line.ts` |
| 空間インデックスの遅延構築 | 自動（hover・選択ツールがなければ構築しない） | `bokehjs/src/lib/core/util/spatial.ts` |
| 線の当たり判定の二分探索 | 自動（x が単調な線。時系列など） | `bokehjs/src/lib/models/glyphs/line.ts` |

- 間引きの効果: 1,000 万点を約 50 ms で約 6,000 点に減らす（800 px、DPR 2）。各ピクセル列の最小・最大（線の形）は保たれる。線の重なりが減るため、点が密集する部分は `"none"` より細く淡く見える
- `decimation="minmax"` の線は、`output_backend="webgl"` でも Canvas / SVG で描かれる
- 線の hover は、x が単調なら点数によらず速い（200 万点で 1 回あたり約 30 ms → 約 0.3 ms）。x が単調でない線は従来どおり全線分を調べる
- 論文用に全点を描くときは `decimation="none"`。PNG の縁を画素ぴったりにするときは `Plot(hidpi=False)`

大量データでの推奨:

- hover・選択系ツールは付けない
- データは `Float32Array` / `Float64Array` で渡し、更新には `source.stream()` を使う
- 系列が多いときは `multi_line` などで renderer をまとめる

## インストール

```sh
cd bokehjs && pnpm install --frozen-lockfile && node make build && cd ..
BOKEHJS_ACTION=install pip install -e .
```

BokehJS は `bokehjs/build/js/`（`bokeh.min.js`、`bokeh-gl.min.js`、`bokeh-mathjax.min.js`、`bokeh-api.min.js`）を使う。

開発・テスト・CI については [DEVELOPMENT.md](DEVELOPMENT.md) を参照。ライセンスは BSD-3-Clause（[LICENSE.txt](LICENSE.txt)）。
