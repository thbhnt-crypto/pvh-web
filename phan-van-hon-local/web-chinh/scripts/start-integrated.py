"""Forward to this workspace shared launcher."""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).resolve().parents[2] / "scripts/run_local.py"), run_name="__main__")
