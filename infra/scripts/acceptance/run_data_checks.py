"""Execute verify-demo-school.sql (DL-01..18) + independent data-checks.sql (QC-01..07) in READ ONLY mode."""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
SEED_DIR = HERE.parent / "seed-demo-school"
REPO_ROOT = HERE.parent.parent.parent


def run_psql_json(psql: str, host: str, port: int, user: str, db: str, sql_body: str, env: dict[str, str]) -> dict:
    full_sql = f"SET search_path TO public, pg_temp;\nBEGIN READ ONLY;\n{sql_body}\nCOMMIT;\n"
    cmd = [
        psql, "-X", "-w", "-q", "-A", "-t", "--set=ON_ERROR_STOP=1",
        "--host", host, "--port", str(port), "--username", user, "--dbname", db,
    ]
    res = subprocess.run(cmd, input=full_sql.encode("utf-8"), capture_output=True, env=env, timeout=120, check=False)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="replace"))
    lines = [ln.strip() for ln in res.stdout.decode("utf-8").splitlines() if ln.strip().startswith("{")]
    if not lines:
        raise RuntimeError("No JSON returned from psql:\n" + res.stdout.decode("utf-8", errors="replace"))
    return json.loads(lines[-1])


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", default=os.environ.get("POSTGRES_DB", "thptphanvanhon_codex"))
    parser.add_argument("--host", default=os.environ.get("POSTGRES_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("POSTGRES_PORT", "55432")))
    parser.add_argument("--user", default=os.environ.get("POSTGRES_USER", "postgres"))
    parser.add_argument("--password", default=os.environ.get("POSTGRES_PASSWORD", "postgres"))
    parser.add_argument("--psql", default=os.environ.get("PVH_PSQL", r"C:\pvh-native\postgres17\pgsql\bin\psql.exe"))
    parser.add_argument("--out", default="")
    args = parser.parse_args()

    psql = shutil.which(args.psql) or args.psql
    env = os.environ.copy()
    env["PGCLIENTENCODING"] = "UTF8"
    if "PGPASSWORD" not in env:
        env["PGPASSWORD"] = args.password

    dl_sql = (SEED_DIR / "verify-demo-school.sql").read_text(encoding="utf-8")
    qc_sql = (HERE / "data-checks.sql").read_text(encoding="utf-8")

    dl_res = run_psql_json(psql, args.host, args.port, args.user, args.database, dl_sql, env)
    qc_res = run_psql_json(psql, args.host, args.port, args.user, args.database, qc_sql, env)

    all_dl_passed = all(dl_res["checks"].values())
    all_qc_passed = bool(qc_res.get("allIndependentQcPassed"))

    report = {
        "database": args.database,
        "allDlPassed": all_dl_passed,
        "dlChecksCount": len(dl_res["checks"]),
        "dlChecks": dl_res["checks"],
        "canonicalTableCount": len(dl_res["tables"]),
        "canonicalTables": dl_res["tables"],
        "allIndependentQcPassed": all_qc_passed,
        "independentQc": qc_res,
        "overallPassed": all_dl_passed and all_qc_passed,
    }

    text = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(text, encoding="utf-8")

    print(json.dumps({
        "database": args.database,
        "allDlPassed": all_dl_passed,
        "dlChecksCount": len(dl_res["checks"]),
        "canonicalTableCount": len(dl_res["tables"]),
        "allIndependentQcPassed": all_qc_passed,
        "overallPassed": report["overallPassed"],
        "qcSummary": {k: v for k, v in qc_res.items() if k != "allIndependentQcPassed"},
    }, indent=2, ensure_ascii=False))
    return 0 if report["overallPassed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
