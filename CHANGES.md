# 上流（Bokeh 3.10.2）からの変更点

## 削除した機能

| 区分 | 削除したもの |
|---|---|
| サーバー / ノートブック | `bokeh serve`・`bokeh` CLI、`bokeh.server`/`client`/`application`/`protocol`、Jupyter 連携（`output_notebook`、`push_notebook`）、`server_document` などのサーバー埋め込み、Document のセッションコールバック、BokehJS の WebSocket クライアント |
| UI | widgets 全般（Button、Slider、Select、TextInput など）と DataTable（`bokeh-widgets` / `bokeh-tables` バンドル） |
| 地図 | GMapPlot、タイル（`add_tile`、`TileRenderer`、xyzservices）、Cartopy 連携（`coastlines()` など） |
| その他 | GraphRenderer（`from_networkx`）、Ajax/ServerSent/GeoJSON データソース、`bokeh.sampledata`、ツールバーのロゴ、非推奨 API（`p.x()` などのマーカー別メソッド、`circle(size=)` など） |

あわせて、Python が出力する HTML の既定の読み込み方法を `inline` に変えた（上流の CDN にはこのフォークの BokehJS がないため）。
`Plot.hidpi` は非推奨扱いをやめて残している（`hidpi=False` で PNG 出力の縁が画素ぴったりになる）。

## テスト

上流のテストのうち、このフォークで有用なもの（描画経路・データ・出力）だけを残した。

- BokehJS: ユニットテスト 2115 件 → 529 件（core の serialization / properties / spatial / decimation など、主要グリフ、データソース、レンジ、スケール、キャンバス、GlyphRenderer、Plot）
- Python: 約 11,900 件 → 約 1,000 件（glyphs / sources / ranges / plots、figure と glyph API、serialization、dataspec、HTML 埋め込み、保存・書き出し、resources）
- 削除: JS の regressions / codebase テスト、Python の上流品質検査・サーバー・ノートブック関連テストなど
