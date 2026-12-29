"""What a notebook needs in the browser: the pinned islands runtime ignores PEP 723."""
import ast
import json
import re
import sys
import tomllib
from pathlib import Path

# Pure-Python UI packages absent from Pyodide's bundled package index. Keep this
# narrow: scientific packages already handled by loadPackagesFromImports stay
# under Pyodide's version constraints. A notebook can override this fallback.
BROWSER_PACKAGE_DEFAULTS = {"wigglystuff": "wigglystuff==0.5.36", "plotly": "plotly==6.9.0"}


# Import names whose PyPI distribution differs, for build-time execution.
DISTRIBUTIONS = {"sklearn": "scikit-learn", "skimage": "scikit-image", "PIL": "pillow",
                 "yaml": "pyyaml", "cv2": "opencv-python", "bs4": "beautifulsoup4"}
BROWSER_MODULES = {"js", "pyodide", "micropip", "marimo"}


def dotted_imports(source):
    imports = set()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Import):
            imports.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            imports.add(node.module)
    return imports


def imported_modules(source):
    return {name.split(".")[0] for name in dotted_imports(source)}


def declared_dependencies(source):
    metadata = re.search(r"(?m)^# /// script\s*\n((?:#(?:[^\n]*)\n)*)# ///\s*$", source)
    if not metadata:
        return []
    text = "\n".join(line[2:] if line.startswith("# ") else line[1:] for line in metadata[1].splitlines())
    declared = tomllib.loads(text).get("dependencies", [])
    if not isinstance(declared, list) or not all(isinstance(item, str) for item in declared):
        raise ValueError("PEP 723 dependencies must be a list of requirement strings")
    return declared


def third_party_modules(source):
    return sorted(m for m in imported_modules(source)
                  if m not in sys.stdlib_module_names and m not in BROWSER_MODULES)


def browser_dependencies(source):
    imports = imported_modules(source)
    declared_by_name = {requirement_name(item): item for item in declared_dependencies(source)}
    # Only bootstrap supported UI libraries. Existing notebook pins for
    # native/scientific packages cannot replace Pyodide's compiled packages.
    return [declared_by_name.get(module, requirement)
            for module, requirement in BROWSER_PACKAGE_DEFAULTS.items() if module in imports]


def browser_plan(source):
    """What the page's worker installs and imports before the notebook runs."""
    packages = third_party_modules(source)
    return {"pins": browser_dependencies(source),
            "modules": sorted(name for name in dotted_imports(source) if name.split(".")[0] in packages)}


def build_requirements(source, marimo_version):
    """Packages that execute a notebook at build time the way the browser will:
    the runtime's marimo, the exact UI pins micropip installs, and every other
    import unpinned (Pyodide supplies its own builds, not the author's pins)."""
    requirements = [f"marimo=={marimo_version}", *browser_dependencies(source)]
    names = {requirement_name(r) for r in requirements}
    extras = [DISTRIBUTIONS.get(m, m) for m in third_party_modules(source)]
    extras += [requirement_name(r) for r in declared_dependencies(source)]
    for name in extras:
        if requirement_name(name) not in names:
            names.add(requirement_name(name))
            requirements.append(name)
    return requirements


def requirement_name(requirement):
    match = re.match(r"[A-Za-z0-9][A-Za-z0-9._-]*", requirement)
    if match is None:
        raise ValueError(f"Expected a named PEP 508 requirement: {requirement!r}")
    return re.sub(r"[-_.]+", "-", match[0]).lower()


if __name__ == "__main__":
    # python dependencies.py build NOTEBOOK MARIMO_VERSION
    # python dependencies.py browser NOTEBOOK...
    command, *args = sys.argv[1:]
    if command == "build":
        print(json.dumps(build_requirements(Path(args[0]).read_text(), args[1])))
    elif command == "browser":
        print(json.dumps([browser_plan(Path(path).read_text()) for path in args]))
