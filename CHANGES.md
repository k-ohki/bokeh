# 上流（Bokeh 3.10.2）からの変更点

## 追加・変更した機能

- `Line.decimation`（`"none"` / `"minmax"`）: 画面のピクセル列単位の min-max 間引き
- `SpatialIndex` のツリーを、最初の空間クエリまで構築しない
- `Line` の当たり判定（hover など）: x（`vline` では y）が単調なデータでは、二分探索で近くの線分だけを調べる。結果は全走査と同じ
- `show()` の追加引数を `save()` に渡す
- 静的 JS の置き場所を `bokeh/server/static` から `bokeh/static` に移動

## 削除した機能

| 区分 | 削除したもの |
|---|---|
| サーバー / ノートブック | `bokeh serve`・`bokeh` CLI、`bokeh.server`/`client`/`application`/`protocol`、Jupyter 連携（`output_notebook`、`push_notebook`）、`server_document` などのサーバー埋め込み、Document のセッションコールバック、BokehJS の WebSocket クライアント |
| UI | widgets 全般（Button、Slider、Select、TextInput など）と DataTable（`bokeh-widgets` / `bokeh-tables` バンドル） |
| 地図 | GMapPlot、タイル（`add_tile`、`TileRenderer`、xyzservices）、Cartopy 連携（`coastlines()` など） |
| その他 | GraphRenderer（`from_networkx`）、Ajax/ServerSent/GeoJSON データソース、`bokeh.sampledata`、ツールバーのロゴ、非推奨 API（`p.x()` などのマーカー別メソッド、`circle(size=)` など） |

あわせて、Python が出力する HTML の既定の読み込み方法を `inline` に変えた（上流の CDN にはこのリポジトリの BokehJS がないため）。
`Plot.hidpi` は非推奨扱いをやめて残している（`hidpi=False` で PNG 出力の縁が画素ぴったりになる）。
