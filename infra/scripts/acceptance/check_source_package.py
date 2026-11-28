"""TH-10 source release hygiene inspector using `git archive --format=zip HEAD`.

Verifies that a packaged git source archive contains NO forbidden runtime/secret/legacy artifacts:
- library.sqlite / *.sqlite / *.db
- library-admin-access.txt / qa-*-access.txt
- .env (allows .env.example / .env.sample / .env.template)
- cache directories / __pycache__ / .cache / node_modules
- data/uploads
- VNHSGE raw dataset files
- old build output dist/ or target/
"""
from __future__ import annotations

import argparse
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import zipfile

REPO_ROOT = Path(__file__).resolve().parent.parent.parent.parent

FORBIDDEN_RULES: list[tuple[str, re.Pattern[str]]] = [
    ("SQLITE_DB", re.compile(r"(^|/)(library\.sqlite|[^/]+\.(sqlite|sqlite3|db))$", re.IGNORECASE)),
    ("ADMIN_OR_QA_ACCESS_TXT", re.compile(r"(^|/)(library-admin-access\.txt|qa-[^/]*-access\.txt)$", re.IGNORECASE)),
    ("DOTENV_SECRET", re.compile(r"(^|/)\.env(\.(?!example$|sample$|template$)[^/]+)?$", re.IGNORECASE)),
    ("CACHE_ARTIFACT", re.compile(r"(^|/)(__pycache__|\.pytest_cache|\.cache|[a-z0-9_-]+-cache|cache)(/|$)", re.IGNORECASE)),
    ("DATA_UPLOADS", re.compile(r"(^|/)data/uploads(/|$)", re.IGNORECASE)),
    ("VNHSGE_RAW_DATASET", re.compile(r"(^|/)(VNHSGE-V|datasets/vnhsge)(/|$)", re.IGNORECASE)),
    ("OLD_DIST_OR_TARGET", re.compile(r"(^|/)(dist|target|node_modules)(/|$)", re.IGNORECASE)),
]


def inspect_git_archive(repo_dir: Path, ref: str = "HEAD") -> dict:
    proc = subprocess.run(
        ["git", "archive", "--format=zip", ref],
        cwd=str(repo_dir), capture_output=True, timeout=60, check=True,
    )
    archive_bytes = proc.stdout
    suspicious: list[dict[str, str]] = []
    total_files = 0

    with zipfile.ZipFile(io.BytesIO(archive_bytes), "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            total_files += 1
            norm_path = PurePosixPath(info.filename).as_posix()
            matched_codes = [code for code, rx in FORBIDDEN_RULES if rx.search(norm_path)]
            if matched_codes:
                suspicious.append({
                    "path": norm_path,
                    "sizeBytes": info.file_size,
                    "rules": matched_codes,
                })

    return {
        "criterion": "TH-10",
        "ref": ref,
        "archiveSizeBytes": len(archive_bytes),
        "totalTrackedFiles": total_files,
        "suspiciousCount": len(suspicious),
        "passed": len(suspicious) == 0,
        "suspiciousFiles": suspicious,
    }


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", default=str(REPO_ROOT))
    parser.add_argument("--ref", default="HEAD")
    parser.add_argument("--out", default="")
    args = parser.parse_args()

    result = inspect_git_archive(Path(args.repo), args.ref)
    out_text = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        p = Path(args.out)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(out_text, encoding="utf-8")
    print(out_text)
    return 0 if result["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
