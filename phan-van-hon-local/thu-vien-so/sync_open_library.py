"""Synchronize every Vietnamese GDL book and its supported reader data."""
import concurrent.futures
import json
import time
from pathlib import Path
import library_backend as library

raw = json.loads((Path(__file__).resolve().parent / "data/gdl-full-catalog.json").read_text("utf-8"))
with library.LOCK:
    library.CATALOG["books"] = library.normalize_catalog(raw)
    library.CATALOG["fetchedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    library.save_source()

def read(book):
    try:
        result = library.reader(book)
        return {"postId": book["postId"], "pages": len(result["pages"]), "license": book["licenseName"]}
    except library.LibraryError:
        time.sleep(1)
        try:
            result = library.reader(book, force=True)
            return {"postId": book["postId"], "pages": len(result["pages"]), "license": book["licenseName"]}
        except library.LibraryError as error:
            return {"postId": book["postId"], "error": str(error)}

with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(read, library.books()))
failures = [row for row in results if "error" in row]
with library.LOCK:
    library.save_source()
summary = {
    "books": len(library.books()), "readers": len(library.CATALOG["readers"]),
    "pages": sum(len(row["pages"]) for row in library.CATALOG["readers"].values()),
    "audioBlocks": sum(1 for row in library.CATALOG["readers"].values() for p in row["pages"] for b in p["blocks"] if b["type"]=="audio"),
    "unresolvedLicense": [b["postId"] for b in library.books() if not b.get("licenseSlug")],
    "failures": failures,
}
print(json.dumps(summary, ensure_ascii=False))
if failures or summary["unresolvedLicense"]:
    raise SystemExit(1)
