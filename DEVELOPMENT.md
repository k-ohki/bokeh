# 開発メモ

## 構成

- `bokehjs/`: BokehJS（TypeScript）。`src/lib` がライブラリ本体、`test/unit` がユニットテスト、`test/defaults` が JS と Python の既定値の整合テスト
- `src/bokeh/`: Python パッケージ。ビルド済みの JS はインストール時に `src/bokeh/static/js` へコピーされる（git 管理外）
- `tests/`: Python テスト。`tests/baselines/defaults.json5` は全モデルの既定値のベースライン
- ベースは上流 Bokeh 3.10.2 のスナップショット（履歴なし）。上流への追従はしない
- 上流からの変更点は [CHANGES.md](CHANGES.md)

## ビルド

```sh
cd bokehjs
pnpm install --frozen-lockfile
node make build          # 削除・移動したファイルがあるときは rm -rf build してから
cd ..
BOKEHJS_ACTION=install pip install -e .
```

- pnpm は `node-linker=hoisted`（`bokehjs/.npmrc`）。上流の make が npm workspaces 前提のため
- `bokehjs/package.json` の devDependencies で一部パッケージの版を固定している。hoisted で上位に置かれる版が npm と変わり、ビルドが壊れるのを防ぐため（例: `convert-source-map`）
- Python のバージョンは `pyproject.toml` の固定値（`3.10.2+kohki.N`）。git タグは使わない
- `build/` に古い出力が残ると、削除済みモジュールの型定義で型チェックが通ってしまう。モジュールを消したら `rm -rf bokehjs/build` する

## テスト

```sh
cd bokehjs
BOKEH_IN_DOCKER=1 pnpm run test:ci   # unit + defaults（root やコンテナでは --no-sandbox が必要）
node make lint
cd ..
python -m pytest tests/test_defaults.py   # 必ず単独プロセスで実行
python -m pytest tests/unit
```

- `test_defaults.py` は Python モデルの既定値を `tests/baselines/defaults.json5` に書き出し、git の差分で検査する。モデルのプロパティを変えたら、一度実行して差分をコミットする。他のテストと同じプロセスで走らせると、テスト用のモデルが混入する
- JS のユニットテストは `rm -rf bokehjs/build/test` してから実行する。削除したテストのコンパイル結果が残っていると「Tests is not defined」で失敗する
- テストは描画経路（シリアライズ、プロパティ、spatial、decimation、主要グリフ、データソース、レンジ、スケール、Canvas、GlyphRenderer、Plot）と出力（HTML、保存、PNG / SVG 書き出し、resources）に絞っている

## CI

`.github/workflows/ci.yml`:

1. BokehJS: pnpm install → build → lint → `pnpm run test:ci`。ビルド済みのバンドルを artifact として渡す
2. Python: バンドルを受け取って `pip install -e .` → `test_defaults.py` → `tests/unit`

## Pages

`.github/workflows/pages.yml` が main への push ごとにサイトを作り、`gh-pages` ブランチに公開する（https://k-ohki.github.io/bokeh/）。

- 生成スクリプト: `site/build.py`。`examples/` の各サンプルを `site/run_example.py` で実行し、描画結果とコードのページを作る。BokehJS は全ページで共有（`static/js`）。README と CHANGES.md は「使い方」「変更点」ページになる
- サンプルが1件でも失敗するとビルドが失敗する。`advanced/extensions`（npm でのビルドが必要）と `output/apis`（Web サーバーを起動する）は対象外
- BokehJS 直接利用のデモは `site/demos/` に手書きの HTML で置く
- ローカル確認: `pip install markdown && python site/build.py _site` のあと `python -m http.server -d _site`

## 設計上の判断

- 高速化はオプトイン（`decimation` の既定は `"none"`）。既定の描画結果は上流と同じに保つ
- `Plot.hidpi` は上流で非推奨だったが残している。`hidpi=False` でないと、PNG 出力の縁に半ピクセルのにじみが出る
- HTML の既定の resources は `inline`。CDN（cdn.bokeh.org）には上流の BokehJS しかない
- `bokeh-mathjax`（LaTeX ラベル）は論文用途のため残している
- 型スタブ（`*.pyi`）も実装と合わせて更新する
