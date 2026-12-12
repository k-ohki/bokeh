"""Build the GitHub Pages site: usage docs, rendered examples and BokehJS demos.

usage: python site/build.py [OUT_DIR]   (default: _site)

Requires BokehJS to be built and bokeh to be installed (see DEVELOPMENT.md),
plus the ``markdown`` package. Fails if any example fails to run.
"""
from __future__ import annotations

import ast
import html
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import unquote, urlparse

import markdown

ROOT = Path(__file__).resolve().parent.parent
SITE_SRC = ROOT / "site"
EXAMPLES = ROOT / "examples"
REPO_URL = "https://github.com/k-ohki/bokeh"

# examples that need a compiled extension or run a web server
SKIP_DIRS = ("advanced/extensions", "output/apis")

BUNDLES = ("bokeh", "bokeh-gl", "bokeh-mathjax", "bokeh-api")

CATEGORY_TITLES = {
    "performance": "高速化",
    "basic": "基本",
    "plotting": "plotting API",
    "models": "models API（低レベル）",
    "interaction": "インタラクション",
    "styling": "スタイル",
    "topics": "分野別",
    "output": "出力",
    "reference": "モデル別の最小例",
}

HIGHLIGHT = """\
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github.min.css">
<script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"></script>
<script>addEventListener("DOMContentLoaded", () => window.hljs?.highlightAll())</script>"""


@dataclass
class Example:
    path: Path                     # relative to EXAMPLES
    doc: str = ""
    outputs: list[str] = field(default_factory=list)
    error: str | None = None

    @property
    def rel_dir(self) -> Path:
        return self.path.parent

    @property
    def stem(self) -> str:
        return self.path.stem

    @property
    def view(self) -> str:
        return f"examples/{self.rel_dir.as_posix()}/{self.stem}.view.html"


def page(title: str, body: str, depth: int, head: str = "") -> str:
    up = "../" * depth
    return f"""<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<link rel="stylesheet" href="{up}style.css">
{head}
</head>
<body>
<header><a href="{up}index.html">Bokeh 軽量・高速版</a>
<nav><a href="{up}usage.html">使い方</a><a href="{up}changes.html">変更点</a><a href="{up}index.html#examples">サンプル</a><a href="{REPO_URL}">GitHub</a></nav></header>
<main>
{body}
</main>
</body>
</html>
"""


def render_md(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    text = text.replace("(CHANGES.md)", "(changes.html)")
    text = text.replace("(DEVELOPMENT.md)", f"({REPO_URL}/blob/main/DEVELOPMENT.md)")
    text = text.replace("(LICENSE.txt)", f"({REPO_URL}/blob/main/LICENSE.txt)")
    return markdown.markdown(text, extensions=["tables", "fenced_code"])


def find_examples() -> list[Example]:
    result = []
    for path in sorted(EXAMPLES.rglob("*.py")):
        rel = path.relative_to(EXAMPLES)
        if rel.name.startswith("_") or any(rel.as_posix().startswith(d) for d in SKIP_DIRS):
            continue
        doc = ast.get_docstring(ast.parse(path.read_text(encoding="utf-8"))) or ""
        doc = doc.split(".. bokeh-example-metadata::")[0]  # upstream docs metadata
        result.append(Example(rel, doc=doc.strip()))
    return result


def run_example(ex: Example, out: Path) -> Example:
    with tempfile.TemporaryDirectory() as tmp:
        manifest = Path(tmp) / "outputs.txt"
        proc = subprocess.run(
            [sys.executable, str(SITE_SRC / "run_example.py"), str(EXAMPLES / ex.path),
             str(out / "examples" / ex.rel_dir), ex.stem, str(out / "static"), str(manifest)],
            capture_output=True, text=True, timeout=300,
        )
        if proc.returncode != 0:
            ex.error = (proc.stderr.strip().splitlines() or ["unknown error"])[-1]
            return ex
        ex.outputs = manifest.read_text(encoding="utf-8").split()
    out_dir = out / "examples" / ex.rel_dir
    missing = [name for name in ex.outputs if not (out_dir / name).exists()]
    if not ex.outputs:
        ex.error = "no output"
    elif missing:
        ex.error = f"missing output: {missing}"
    return ex


def write_view(ex: Example, out: Path) -> None:
    code = (EXAMPLES / ex.path).read_text(encoding="utf-8")
    frames = "\n".join(
        f'<iframe src="{name}" loading="lazy"></iframe>' for name in ex.outputs
    )
    body = f"""<h1>{html.escape(ex.path.as_posix())}</h1>
<p class="doc">{html.escape(ex.doc)}</p>
<p><a href="{ex.outputs[0]}">全画面で開く</a> ・ <a href="{REPO_URL}/blob/main/examples/{ex.path.as_posix()}">GitHub で見る</a></p>
{frames}
<h2>コード</h2>
<pre><code class="language-python">{html.escape(code)}</code></pre>"""
    depth = len(ex.view.split("/")) - 1
    (out / ex.view).write_text(page(ex.path.as_posix(), body, depth, HIGHLIGHT), encoding="utf-8")


def write_index(examples: list[Example], out: Path) -> None:
    groups: dict[str, list[Example]] = {}
    for ex in examples:
        groups.setdefault(ex.path.parts[0], []).append(ex)

    order = list(CATEGORY_TITLES) + sorted(set(groups) - set(CATEGORY_TITLES))
    sections = []
    for cat in order:
        if cat not in groups:
            continue
        items = "\n".join(
            f'<li><a href="{ex.view}">{html.escape(ex.path.relative_to(cat).with_suffix("").as_posix())}</a>'
            + (f'<span class="doc">{html.escape(ex.doc.splitlines()[0])}</span>' if ex.doc else "")
            + "</li>"
            for ex in groups[cat]
        )
        sections.append(f'<h3>{html.escape(CATEGORY_TITLES.get(cat, cat))}</h3>\n<ul class="examples">\n{items}\n</ul>')

    body = f"""<h1>Bokeh 軽量・高速版</h1>
<p>Bokeh 3.10.2 を、大量データを論文品質の見た目のまま高速に描画する用途に向けて軽量化・高速化したもの。</p>
<ul class="cards">
<li><a href="usage.html"><b>使い方</b><span>使える機能、高速化機能、インストール</span></a></li>
<li><a href="demos/decimation.html"><b>BokehJS 直接利用デモ</b><span>ブラウザで最大 1,000 万点を生成して間引き描画</span></a></li>
<li><a href="examples/performance/decimation.view.html"><b>Python からの間引き描画</b><span>decimation="minmax" と "none" の比較</span></a></li>
<li><a href="changes.html"><b>変更点</b><span>上流 Bokeh からの追加・削除</span></a></li>
</ul>
<h2 id="examples">サンプル（{len(examples)} 件）</h2>
<p>各ページで描画結果とコードを確認できる。</p>
{"".join(sections)}"""
    (out / "index.html").write_text(page("Bokeh 軽量・高速版", body, 0), encoding="utf-8")


def check_links(out: Path) -> list[str]:
    """Return "page -> target" for every relative href/src that does not exist."""
    broken = []
    for page_path in sorted(out.rglob("*.html")):
        text = page_path.read_text(encoding="utf-8", errors="ignore")
        for url in re.findall(r'(?:href|src)="([^"#?]+)', text):
            if urlparse(url).scheme or url.startswith(("//", "data:", "javascript:")):
                continue
            target = page_path.parent / unquote(url)
            if target.is_dir():
                target = target / "index.html"
            if not target.exists():
                broken.append(f"{page_path.relative_to(out)} -> {url}")
    return broken


def main() -> None:
    out = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "_site").resolve()
    if out.exists():
        shutil.rmtree(out)
    (out / "static" / "js").mkdir(parents=True)

    js_dir = ROOT / "bokehjs" / "build" / "js"
    for name in BUNDLES:
        shutil.copy(js_dir / f"{name}.min.js", out / "static" / "js")
    shutil.copy(SITE_SRC / "style.css", out)
    shutil.copytree(SITE_SRC / "demos", out / "demos")

    examples = find_examples()
    with ThreadPoolExecutor(max_workers=4) as pool:
        examples = list(pool.map(lambda ex: run_example(ex, out), examples))

    failed = [ex for ex in examples if ex.error]
    for ex in failed:
        print(f"FAILED {ex.path}: {ex.error}", file=sys.stderr)

    ok = [ex for ex in examples if not ex.error]
    for ex in ok:
        write_view(ex, out)
    write_index(ok, out)

    for name, src in (("usage.html", "README.md"), ("changes.html", "CHANGES.md")):
        title = "使い方" if name == "usage.html" else "変更点"
        (out / name).write_text(page(title, render_md(ROOT / src), 0, HIGHLIGHT), encoding="utf-8")

    (out / ".nojekyll").touch()
    broken = check_links(out)
    for link in broken:
        print(f"BROKEN LINK {link}", file=sys.stderr)

    print(f"built {len(ok)} examples into {out}")
    if failed or broken:
        sys.exit(1)


if __name__ == "__main__":
    main()
