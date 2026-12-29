import asyncio
import json
import sys
from pathlib import Path
sys.dont_write_bytecode = True

try:
    import marimo
    from marimo import MarimoIslandGenerator
except ImportError as error:
    print(json.dumps({"error": f"marimo not installed: {error}"}))
    raise SystemExit(0)


def main() -> None:
    payload = json.load(sys.stdin)
    source = MarimoIslandGenerator.from_file(sys.argv[1], display_code=False)
    generator = MarimoIslandGenerator()
    generator._config = source._config
    generator._source_filename = source._source_filename
    # Set up once, then express an explicit graph dependency from every cell.
    # Original Python strings/f-strings stay untouched. Pyodide runs the
    # compiled cells through the native mo.md/Html API.
    extension = Path(__file__).with_name("obsidian.py").read_text()
    context = json.dumps(payload.get("markdownContext", {}))
    generator.add_code(
        # marimo registers a package's formatter as a cell imports it. The page's
        # worker imports packages before the session exists, so do it here.
        "import sys as _formatter_sys\n"
        "from marimo._output.formatters.formatters import THIRD_PARTY_FACTORIES as _formatters\n"
        "for _package in _formatter_sys.modules.keys() & _formatters.keys():\n"
        "    _formatters[_package].register()\n"
        "import json as _obsidian_json\n"
        f"_obsidian_namespace = {{}}\n"
        f"exec({extension!r}, _obsidian_namespace)\n"
        f"_obsidian_namespace['install'](_obsidian_json.loads({context!r}))\n"
        "ewan_obsidian_ready = True",
        display_code=False, display_output=False,
    )
    for stub in source._stubs:
        generator.add_code("ewan_obsidian_ready\n" + stub.code, display_code=False)

    # Executing here only fills <marimo-cell-output> with a first paint; the
    # browser still runs every cell and replaces each output in place.
    # None: not executed; int: executed, with that many cells left empty;
    # str: execution failed, so the body is the unexecuted export.
    executed = None
    if payload.get("execute"):
        try:
            asyncio.run(generator.build())
            executed = 0
            # A cell that cannot run here (browser-only APIs, missing build
            # packages) starts empty instead of painting an error.
            for stub in generator._stubs:
                if stub.output is not None and stub.output.mimetype == "application/vnd.marimo+error":
                    stub._display_output = False
                    # Cells behind mo.stop (e.g. a run button) are meant to wait.
                    if not all("Stopped" in type(e).__name__ for e in stub.output.data):
                        executed += 1
        except Exception as error:
            executed = f"{type(error).__name__}: {error}"
    body = generator.render_body(max_width="none", margin="0")
    print(
        json.dumps(
            {
                "body": body,
                "executed": executed,
                "marimoVersion": marimo.__version__,
                "islandCount": body.count("<marimo-island"),
                "reactiveIslandCount": body.count('data-reactive="true"'),
            }
        )
    )


try:
    main()
except Exception as error:
    print(json.dumps({"error": f"render failed: {error}"}))
