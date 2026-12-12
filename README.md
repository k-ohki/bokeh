# bokeh (k-ohki fork)

論文品質の見た目を保ったまま、大量データを高速に表示するための個人用 Bokeh フォーク。
主に Tauri アプリから BokehJS を直接使う用途を想定している。

- ベース: Bokeh 3.10.2（履歴は引き継がず、ソースのスナップショットのみ取り込み）
- 方針: 静的な HTML / BokehJS 埋め込みでのプロットに機能を絞る。高速化はすべてオプトイン

## 上流との違い

### 1. Line の min-max 間引き（`decimation="minmax"`）

同じデバイスピクセル列に入る連続点を「最初・最後・最小・最大」の4点にまとめてから描画する。
画面解像度では見た目が変わらず、描画コストが点数ではなくプロット幅で決まる。

| 点数 | 間引き時間 | 描画点数（800px, DPR 2） |
|---:|---:|---:|
| 100万 | 約9 ms | 約6,100 |
| 1,000万 | 約51 ms | 約6,200 |

- 表示範囲外の点は左右それぞれ1列にまとめるため、拡大時も軽い
- NaN / Inf は線の切れ目として保持する
- ヒットテストは間引き前の全データで行う
- 選択中のサブセット描画や、点数がプロット幅に比べて少ない場合は自動で通常描画になる
- 有効時は `output_backend="webgl"` でも Canvas/SVG で描く（CPU で間引くほうが速いため）

### 2. 空間インデックスの遅延構築

`SpatialIndex` のツリー（Hilbert ソート＋内部ノード）を、最初の空間クエリが来るまで作らない。
hover や選択ツールを使わない線では構築を丸ごと省ける（1,000万点で約730 ms 削減）。
`bbox`（オートレンジ）は従来どおり即時に得られる。

### 3. 削除した機能

| 区分 | 削除したもの |
|---|---|
| サーバー / ノートブック | `bokeh serve`・`bokeh` CLI、`bokeh.server`/`client`/`application`/`protocol`、Jupyter 連携（`output_notebook`、`push_notebook`）、`server_document` などのサーバー埋め込み、Document のセッションコールバック、BokehJS の WebSocket クライアント |
| UI | widgets 全般（Button、Slider、Select、TextInput など）と DataTable（`bokeh-widgets` / `bokeh-tables` バンドル） |
| 地図 | GMapPlot、タイル（`add_tile`、`TileRenderer`、xyzservices）、Cartopy 連携（`coastlines()` など） |
| その他 | GraphRenderer（`from_networkx`）、Ajax/ServerSent/GeoJSON データソース、`bokeh.sampledata`、ツールバーのロゴ、非推奨 API（`p.x()` などのマーカー別メソッド、`circle(size=)` など） |

あわせて、Python が出力する HTML の既定の読み込み方法を `inline` に変えた（上流の CDN にはこのフォークの BokehJS がないため）。
`Plot.hidpi` は非推奨扱いをやめて残している（`hidpi=False` で PNG 出力の縁が画素ぴったりになる）。

## 使い方

Python:

```python
from bokeh.plotting import figure

p = figure(width=800, height=400, tools="pan,wheel_zoom,box_zoom,reset")  # hover なし
p.line(x, y, decimation="minmax")
```

BokehJS（Tauri など）:

```ts
import {Line} from "@bokehjs/models/glyphs/line"

const glyph = new Line({x: {field: "x"}, y: {field: "y"}, decimation: "minmax"})
```

論文用の最終出力で全点を描きたいときは `decimation="none"`（既定）に戻す。

Python からの出力は `show(p)` / `save(p)`（HTML ファイル）、`export_png` / `export_svg` を使う。
`show()` に渡した `title`・`template` などの追加引数は `save()` へ渡される。

### 推奨設定（大量データ表示）

- hover・選択系ツールは付けない（空間インデックスが構築されない）
- データは `Float32Array` / `Float64Array` で渡し、更新は `source.stream()` を使う
- 系列が多い場合は renderer をまとめる（`multi_line` など）

## ビルド

パッケージマネージャは pnpm を使う（`bokehjs/pnpm-workspace.yaml`、`node-linker=hoisted`）。

```sh
cd bokehjs
pnpm install --frozen-lockfile
node make build
```

Python パッケージ（JS をビルドした後に実行。バージョンは `pyproject.toml` の固定値）:

```sh
BOKEHJS_ACTION=install pip install -e .
```

## テスト / CI

CI（`.github/workflows/ci.yml`）では、高速描画の経路に関係するテストだけを回す。

| ジョブ | 内容 |
|---|---|
| BokehJS | build → lint → `pnpm run test:ci`（ユニットテストを約700件に絞ったもの＋JS/Python の既定値整合） |
| Python | `tests/test_defaults.py` を単独で実行し、その後 models / plotting / core の主要テストを実行 |

画像ベースラインを使う integration テストは回さない。

ローカルで回す場合（root 実行やコンテナ内では Chrome に `--no-sandbox` が要るため `BOKEH_IN_DOCKER=1` を付ける）:

```sh
cd bokehjs
BOKEH_IN_DOCKER=1 pnpm run test:ci          # 絞り込み版
BOKEH_IN_DOCKER=1 pnpm run test:ci -- --all # 全ユニットテスト
node make lint
```

対象とするテストスイートは `bokehjs/ci/test.mjs` の `KEYWORDS` で調整する。

## ライセンス

BSD-3-Clause。上流 Bokeh の著作権表示は [LICENSE.txt](LICENSE.txt) に保持している。
