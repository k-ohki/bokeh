#-----------------------------------------------------------------------------
# Copyright (c) Anaconda, Inc., and Bokeh Contributors.
# All rights reserved.
#
# The full license is in the file LICENSE.txt, distributed with this software.
#-----------------------------------------------------------------------------

#-----------------------------------------------------------------------------
# Boilerplate
#-----------------------------------------------------------------------------
from __future__ import annotations # isort:skip

import pytest ; pytest

#-----------------------------------------------------------------------------
# Imports
#-----------------------------------------------------------------------------

# Standard library imports

# Bokeh imports
from bokeh.settings import settings
from tests.support.util.types import Capture

# Module under test
import bokeh.util.info as bui # isort:skip

#-----------------------------------------------------------------------------
# Setup
#-----------------------------------------------------------------------------

#-----------------------------------------------------------------------------
# General API
#-----------------------------------------------------------------------------

def test_print_info(capsys: Capture) -> None:
    bui.print_info()
    out, err = capsys.readouterr()
    lines = out.split("\n")
    assert len(lines) == 8
    assert lines[0].startswith("Python version")
    assert lines[1].startswith("NumPy version")
    assert lines[2].startswith("Bokeh version")
    assert lines[3].startswith("BokehJS static")
    assert lines[4].startswith("node.js version")
    assert lines[5].startswith("npm version")
    assert lines[6].startswith("Operating system")
    assert lines[7] == ""
    assert err == ""

def test__version_missing() -> None:
    assert bui._version('bokeh', '__version__') is not None
    assert bui._version('numpy', '__version__') is not None
    assert bui._version('junk', 'whatever') is None

def test_print_non_default_settings(capsys: Capture) -> None:
    log_level_desc = settings.__class__.log_level
    minified_desc = settings.__class__.minified
    cdn_version_desc = settings.__class__.cdn_version

    assert not log_level_desc.is_set
    assert not minified_desc.is_set
    assert not cdn_version_desc.is_set

    settings.log_level = "debug"
    settings.minified = False
    settings.cdn_version = "9.9.9"

    assert log_level_desc.is_set
    assert minified_desc.is_set
    assert cdn_version_desc.is_set

    bui.print_non_default_settings()
    out, err = capsys.readouterr()
    assert err == ""
    assert "Set (non-default) Bokeh Settings:" in out
    assert "Setting" in out and "Value" in out

    assert "log_level" in out and "debug" in out
    assert "minified" in out and "False" in out
    assert "version" in out and "9.9.9" in out

    del settings.log_level
    del settings.minified
    del settings.cdn_version

#-----------------------------------------------------------------------------
# Dev API
#-----------------------------------------------------------------------------

#-----------------------------------------------------------------------------
# Private API
#-----------------------------------------------------------------------------

#-----------------------------------------------------------------------------
# Code
#-----------------------------------------------------------------------------
