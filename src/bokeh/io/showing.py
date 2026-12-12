#-----------------------------------------------------------------------------
# Copyright (c) Anaconda, Inc., and Bokeh Contributors.
# All rights reserved.
#
# The full license is in the file LICENSE.txt, distributed with this software.
#-----------------------------------------------------------------------------
'''

'''

#-----------------------------------------------------------------------------
# Boilerplate
#-----------------------------------------------------------------------------
from __future__ import annotations

import logging # isort:skip
log = logging.getLogger(__name__)

#-----------------------------------------------------------------------------
# Imports
#-----------------------------------------------------------------------------

# Standard library imports
from typing import TYPE_CHECKING, Any, Sequence

# Bokeh imports
from ..models.dom import DOMNode
from ..models.ui import UIElement
from ..util.browser import NEW_PARAM, get_browser_controller
from .saving import save
from .state import curstate

if TYPE_CHECKING:
    from ..util.browser import BrowserLike, BrowserTarget
    from .state import State

#-----------------------------------------------------------------------------
# Globals and constants
#-----------------------------------------------------------------------------

__all__ = (
    'show',
    "Showable",
)

#-----------------------------------------------------------------------------
# General API
#-----------------------------------------------------------------------------

type OneOrMore[T] = T | Sequence[T]
type Showable = OneOrMore[UIElement | DOMNode]

def show(obj: Showable, browser: str | None = None, new: BrowserTarget = "tab", **save_kwargs: Any) -> None:
    '''Save a Bokeh object to an HTML file and open it in a browser.

    Args:
        obj (UIElement or UIElement[] or DOMNode or DOMNode[]) :
            A Bokeh object to display. The output is saved to the file
            configured with |output_file| (or a default file name).

        browser (str, optional) :
            Specify the browser to use to open output files (default: None)

            E.g. "safari", "firefox", "opera", "windows-default". See the
            standard library :doc:`webbrowser <python:library/webbrowser>`
            module for more information.

        new (str, optional) :
            Specify the browser mode to use for output files (default: "tab")

            If **new** is 'tab', then opens a new tab. If **new** is 'window',
            then opens a new window.

    Any additional keyword arguments (e.g. ``title``, ``resources``,
    ``template``) are passed to :func:`~bokeh.io.save`.

    Returns:
        None

    '''
    if isinstance(obj, UIElement) or isinstance(obj, DOMNode) or isinstance(obj, Sequence):
        _show_with_state(obj, curstate(), browser, new, **save_kwargs)
        return

    raise ValueError(_BAD_SHOW_MSG)

#-----------------------------------------------------------------------------
# Dev API
#-----------------------------------------------------------------------------

#-----------------------------------------------------------------------------
# Private API
#-----------------------------------------------------------------------------

_BAD_SHOW_MSG = """Invalid object to show. The object to passed to show must be one of:

* a UIElement (e.g. a plot, figure, widget or layout)
* a DOMNode (e.g. a Div)
"""

def _show_file_with_state(obj: Showable, state: State, new: BrowserTarget, controller: BrowserLike, **save_kwargs: Any) -> None:
    '''

    '''
    filename = save(obj, state=state, **save_kwargs)
    controller.open("file://" + filename, new=NEW_PARAM[new])

def _show_with_state(obj: Showable, state: State, browser: str | None, new: BrowserTarget, **save_kwargs: Any) -> None:
    '''

    '''
    controller = get_browser_controller(browser=browser)
    _show_file_with_state(obj, state, new, controller, **save_kwargs)

#-----------------------------------------------------------------------------
# Code
#-----------------------------------------------------------------------------
