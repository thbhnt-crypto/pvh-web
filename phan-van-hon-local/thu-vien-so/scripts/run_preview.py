"""Run the standalone preview with durable file logging, or its local evidence server."""
import os
import runpy
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
os.chdir(root)
sys.path.insert(0, str(root))
mode = "review" if "--review" in sys.argv else "library"
sys.stdout = (root / (mode + "-preview.log")).open("a", encoding="utf-8", buffering=1)
sys.stderr = (root / (mode + "-preview-error.log")).open("a", encoding="utf-8", buffering=1)
if mode == "review":
    from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
    from functools import partial
    ThreadingHTTPServer(("127.0.0.1", 5175), partial(SimpleHTTPRequestHandler, directory=str(root / "evidence"))).serve_forever()
else:
    os.environ.pop("LIBRARY_DATA_PATH", None)
    os.environ.pop("LIBRARY_DB_PATH", None)
    sys.argv = [str(root / "server.py"), "--port", "5180"]
    runpy.run_path(str(root / "server.py"), run_name="__main__")
