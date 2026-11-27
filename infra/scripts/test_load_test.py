import importlib.util
from pathlib import Path
def test_percentile_includes_tail():
    spec=importlib.util.spec_from_file_location('load_test',Path(__file__).with_name('load_test.py')); module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    assert module.percentile(list(range(1,101)),.95)==95
    assert module.percentile([], .95) is None
