import asyncio
import importlib
import json

import micropip
import pyodide_js

# marimo's own imports, and the packages every session asks Pyodide for.
RUNTIME = ["marimo._pyodide.bootstrap", "docutils", "pygments", "jedi", "pyodide_http"]


async def download(pins, modules):
    # Pins first: a pinned widget can need a newer anywidget than Pyodide ships,
    # and micropip does not replace a package that is already loaded.
    await micropip.install(pins)
    await pyodide_js.loadPackagesFromImports("\n".join(f"import {name}" for name in modules))


async def prepare(plan):
    plan = json.loads(plan)
    modules = [*RUNTIME, *plan["modules"]]
    downloads = asyncio.ensure_future(download(plan["pins"], modules))
    await asyncio.sleep(0)
    # Importing marimo takes a second of computation; the downloads run meanwhile.
    importlib.import_module(RUNTIME[0])
    await downloads
    for name in modules:
        try:
            importlib.import_module(name)
        except ImportError:
            pass  # the cell that imports it shows the error
