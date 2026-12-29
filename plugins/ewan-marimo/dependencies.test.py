import ast
import sys
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
from dependencies import browser_dependencies, browser_plan, build_requirements


class BrowserDependencyTests(unittest.TestCase):
    def test_imported_ui_packages_are_installed(self):
        self.assertEqual(browser_dependencies('from wigglystuff import TangleLatex\nimport plotly.graph_objects as go'),
                         ['wigglystuff==0.5.36', 'plotly==6.9.0'])

    def test_import_examples_and_stdlib_do_not_trigger_installs(self):
        self.assertEqual(browser_dependencies('import math\ntext = "from wigglystuff import Tangle"\n# import plotly'), [])

    def test_notebook_widget_pin_overrides_default(self):
        source = '# /// script\n# dependencies = ["marimo==0.24.0", "numpy==2.3.5", "wigglystuff==0.5.32"]\n# ///\nfrom wigglystuff import TangleLatex\nimport numpy'
        self.assertEqual(browser_dependencies(source), ['wigglystuff==0.5.32'])

    def test_native_packages_keep_pyodide_versions(self):
        source = Path('content/Thoughts/Eigenfish.marimo.py').read_text()
        self.assertEqual(browser_dependencies(source), [])

    def test_lotka_source_gets_both_missing_packages(self):
        source = Path('content/Notes/Modeling Complex Systems/lotka_volterra.marimo.py').read_text()
        self.assertEqual(browser_dependencies(source), ['wigglystuff==0.5.36', 'plotly==6.9.0'])

    def test_build_environment_matches_the_browser_not_author_pins(self):
        source = ('# /// script\n# dependencies = ["marimo==0.24.2", "numpy==2.4.6", "plotly==7.0.0", "anywidget==0.11.0"]\n# ///\n'
                  'import json\nimport numpy\nimport plotly.graph_objects\nfrom sklearn import svm\nimport marimo')
        self.assertEqual(build_requirements(source, '0.25.2'),
                         ['marimo==0.25.2', 'plotly==7.0.0', 'numpy', 'scikit-learn', 'anywidget'])

    def test_browser_plan_names_pins_and_the_modules_cells_import(self):
        plan = browser_plan('import marimo as mo\nimport json\nimport scipy.stats\nfrom plotly.subplots import make_subplots')
        self.assertEqual(plan, {'pins': ['plotly==6.9.0'], 'modules': ['plotly.subplots', 'scipy.stats']})


if __name__ == '__main__':
    unittest.main()
