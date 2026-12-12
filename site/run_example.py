"""Run one example script and write its output(s) as HTML pages for the site.

usage: python run_example.py EXAMPLE.py OUT_DIR STEM STATIC_DIR MANIFEST

``show()`` / ``save()`` / ``file_html()`` are redirected so that every page is
written to OUT_DIR/STEM[-N].html and loads BokehJS from STATIC_DIR (shared by
all pages) instead of inlining it. The written file names are stored in
MANIFEST, one per line (stdout belongs to the example).
"""
from __future__ import annotations

import os
import runpy
import shutil
import sys
import tempfile
from pathlib import Path

example, out_dir, stem, static_dir, manifest = sys.argv[1:]
example_path = Path(example).resolve()
out = Path(out_dir).resolve()
out.mkdir(parents=True, exist_ok=True)

os.environ["BOKEH_BROWSER"] = "none"

import bokeh.embed
import bokeh.embed.standalone
import bokeh.io
import bokeh.io.saving
import bokeh.io.showing
import bokeh.plotting
from bokeh.resources import Resources

RES = Resources(mode="relative", root_dir=out, base_dir=Path(static_dir).resolve())
written: list[str] = []

def next_name() -> Path:
    name = f"{stem}.html" if not written else f"{stem}-{len(written)}.html"
    written.append(name)
    return out / name

_orig_save = bokeh.io.saving.save
_orig_file_html = bokeh.embed.standalone.file_html

def save(obj, filename=None, resources=None, title=None, template=None, state=None, **kw):
    return _orig_save(obj, filename=next_name(), resources=RES, title=title or stem, template=template)

def show(obj, browser=None, new="tab", **kw):
    save(obj, title=kw.get("title"), template=kw.get("template"))

def file_html(models, resources=None, *args, **kw):
    return _orig_file_html(models, RES, *args, **kw)

for mod in (bokeh.io, bokeh.io.saving, bokeh.io.showing, bokeh.plotting):
    for name, fn in (("save", save), ("show", show)):
        if hasattr(mod, name):
            setattr(mod, name, fn)
for mod in (bokeh.embed, bokeh.embed.standalone):
    mod.file_html = file_html

# Run a private copy of the example's directory: examples may read data files
# next to them, and some write HTML themselves (e.g. via file_html) into cwd.
# A private copy keeps parallel runs from picking up each other's files.
with tempfile.TemporaryDirectory() as tmp:
    work = Path(tmp) / "example"
    shutil.copytree(example_path.parent, work, ignore=shutil.ignore_patterns("*.html", "__pycache__"))
    script = work / example_path.name
    os.chdir(work)
    sys.argv = [str(script)]
    runpy.run_path(str(script), run_name="__main__")

    for p in sorted(work.glob("*.html")):
        p.replace(next_name())
    os.chdir(out)

Path(manifest).write_text("\n".join(written), encoding="utf-8")
