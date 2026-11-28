"""PostgreSQL helpers for the offline demo bundle. No web endpoints are used."""

from __future__ import annotations

from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import uuid

from bundle_vnhsge import MASK


SOURCE_DB = "thptphanvanhon_demo"
TEST_DB = "thptphanvanhon_bundletest_demo"
RUNTIME_TABLES = {
    "audit_logs", "spring_session", "spring_session_attributes", "public_question_challenges",
    "email_verification_tokens", "password_reset_tokens", "parent_registration_otps",
}
# Other tables link to these rows, so retain the IDs and remove sensitive fields.
PRIVATE_FIELDS = {
    "mail_deliveries": (
        "'encrypted_body', '', 'last_error', NULL, 'status', "
        "CASE WHEN r.status IN ('SENT', 'DEAD', 'EXPIRED') THEN r.status ELSE 'DEAD' END"
    ),
    "administrative_requests": "'secret_hash', 'bundle-redacted:' || r.id::text",
    "year_rollover_runs": "'preview_token', NULL",
}


def read_env(path: Path):
    settings = {}
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        name, sep, value = line.partition("=")
        if not sep or not re.fullmatch(r"[A-Za-z_]\w*", name.strip(), re.ASCII):
            raise ValueError("Có dòng cấu hình .env không hợp lệ.")
        value = value.strip()
        if len(value) >= 2 and value[0] in "\"'" and value[0] == value[-1]:
            value = value[1:-1]
        settings[name.strip()] = value
    return settings


def absolute_from(root, path):
    return (root / path).resolve()


def sql_id(identifier):
    return '"' + identifier.replace('"', '""') + '"'


def sql_value(value):
    return "'" + value.replace("'", "''") + "'"


def git(root, *args):
    result = subprocess.run(["git", "-C", str(root), *args], capture_output=True, check=False, timeout=120)
    if result.returncode:
        raise ValueError(f"Git không chạy được lệnh {args[0]} tại {root}.")
    return result.stdout.decode("utf-8")


class Postgres:
    def __init__(self, config):
        self.host = config.get("POSTGRES_HOST") or "127.0.0.1"
        if self.host not in ("127.0.0.1", "localhost", "::1"):
            raise ValueError("Chỉ hỗ trợ PostgreSQL demo trên loopback.")
        self.port = int(config.get("POSTGRES_PORT") or 55432)
        if not 1 <= self.port <= 65535:
            raise ValueError("POSTGRES_PORT không hợp lệ.")
        self.user = config.get("POSTGRES_USER") or "postgres"
        configured = config.get("NATIVE_PG_BIN")
        from_path = shutil.which("psql.exe")
        candidates = [configured, "C:/pvh-native/postgres17/pgsql/bin", "D:/pvh-native/postgres17/pgsql/bin"]
        if from_path:
            candidates.append(str(Path(from_path).parent))
        self.bin = next((Path(path).resolve() for path in candidates
                         if path and (Path(path) / "psql.exe").is_file()), None)
        if not self.bin:
            raise ValueError("Không tìm thấy psql.exe. Hãy đặt NATIVE_PG_BIN trong .env.")
        self.env = {key: value for key, value in os.environ.items() if not key.upper().startswith("PG")}
        self.env.update(PGCLIENTENCODING="UTF8", PGCONNECT_TIMEOUT="8")
        if config.get("POSTGRES_PASSWORD"):
            self.env["PGPASSWORD"] = config["POSTGRES_PASSWORD"]

    def command(self, tool, *args):
        return [str(self.bin / f"{tool}.exe"), *args]

    def connected(self, tool, database, *args):
        return self.command(tool, "-w", "-h", self.host, "-p", str(self.port), "-U", self.user, "-d", database, *args)

    def run(self, args, *, sql=None, cwd=None, stdout=subprocess.PIPE):
        if isinstance(sql, str):
            sql = sql.encode("utf-8")
        result = subprocess.run(args, input=sql, cwd=cwd, env=self.env, stdout=stdout,
                                stderr=subprocess.PIPE, check=False, timeout=600)
        if result.returncode:
            # Native COPY/restore errors can include row values. Keep error output to codes.
            codes = re.findall(r"(?:ERROR|FATAL):\s+([0-9A-Z]{5})(?:\s|$)",
                               result.stderr.decode("utf-8", errors="replace"))
            suffix = f", SQLSTATE {', '.join(sorted(set(codes)))}" if codes else ""
            raise ValueError(f"{Path(args[0]).name} lỗi (mã {result.returncode}{suffix}).")
        return result.stdout.decode("utf-8").strip() if result.stdout is not None else ""

    def psql_args(self, database):
        return self.connected("psql", database, "-X", "-A", "-t", "-q",
                              "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=sqlstate")

    def sql(self, database, sql, *, stdout=subprocess.PIPE):
        return self.run(self.psql_args(database), sql=sql, stdout=stdout)

    @contextmanager
    def session(self, database, first_sql):
        with subprocess.Popen(self.psql_args(database), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                              stderr=subprocess.PIPE, env=self.env) as process:
            try:
                process.stdin.write((first_sql + "\n").encode("utf-8"))
                process.stdin.flush()
                value = process.stdout.readline().decode("utf-8").strip()
                if not value:
                    raise ValueError("Không mở được phiên PostgreSQL chuyên dụng.")
                yield value
            finally:
                process.stdin.close()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()

    def snapshot(self, database):
        return self.session(database, "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT pg_export_snapshot();")

    def dump(self, database, directory, filename, *, snapshot=None, exclude=()):
        args = ["--format=custom", "--no-owner", "--no-privileges", "--no-tablespaces", f"--file={filename}"]
        if snapshot:
            args.append(f"--snapshot={snapshot}")
        args.extend(f"--exclude-table-data=public.{sql_id(table)}" for table in exclude)
        self.run(self.connected("pg_dump", database, *args), cwd=directory)

    def restore(self, database, archive, section=None):
        args = ["--exit-on-error", "--single-transaction", "--no-owner", "--no-privileges", "--no-tablespaces"]
        if section:
            args.append(f"--section={section}")
        self.run(self.connected("pg_restore", database, *args, archive.name), cwd=archive.parent)

    def exists(self, database):
        return self.sql("postgres", f"SELECT EXISTS (SELECT FROM pg_database WHERE datname = {sql_value(database)});") == "t"

    def drop(self, database):
        self.sql("postgres", f"DROP DATABASE IF EXISTS {sql_id(database)};")

    @contextmanager
    def staging(self):
        database = f"pvh_bundle_stage_{uuid.uuid4().hex[:16]}_demo"
        self.sql("postgres", f"CREATE DATABASE {sql_id(database)} TEMPLATE template0 ENCODING 'UTF8';")
        try:
            yield database
        finally:
            self.drop(database)

    def rename_pair(self, first, second, *, replace=None):
        old = f"ALTER DATABASE {sql_id(second)} RENAME TO {sql_id(replace)};" if replace else ""
        self.sql("postgres", f"BEGIN; {old} ALTER DATABASE {sql_id(first)} RENAME TO {sql_id(second)}; COMMIT;")


def snapshot_query(snapshot, sql):
    first = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n"
    if snapshot:
        first += f"SET TRANSACTION SNAPSHOT {sql_value(snapshot)};\n"
    return first + sql + "\nCOMMIT;\n"


def table_inventory(pg, database, snapshot):
    sql = """
SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition
ORDER BY c.relname COLLATE "C";
"""
    return pg.sql(database, snapshot_query(snapshot, sql)).splitlines()


def runtime_table(name):
    if name == "account_activation_tokens":
        return False
    return name in RUNTIME_TABLES or bool(re.search(
        r"(?:^|_)(?:activation_(?:tokens?|codes?)|otp_(?:tokens?|codes?|challenges?)|refresh_tokens)(?:_|$)", name
    ))


def release_filter(table):
    if table != "account_activation_tokens":
        return ""
    # Only the ten deterministic seed fixtures are portable. Live one-time credentials stay local.
    return """
    WHERE r.channel = 'HANDOVER' AND r.used_at IS NULL
      AND r.created_at = TIMESTAMPTZ '2026-09-05 08:00:00+07'
      AND r.expires_at = TIMESTAMPTZ '2027-05-31 23:59:59+07'
      AND r.token_hash = encode(sha256(convert_to(r.short_code, 'UTF8')), 'hex')
      AND EXISTS (SELECT FROM public.users u WHERE u.id = r.user_id
           AND u.code LIKE 'DS-demo_school_%'
           AND ((r.short_code ~ '^KH-M13S-08(3[5-9]|40)$' AND u.username = 'DS-HS-' || right(r.short_code, 4))
             OR (r.short_code ~ '^KH-M13P-083[5-8]$' AND u.username = '09000' || right(r.short_code, 3) || '01')))
    """


def privacy_projection(table):
    if table in PRIVATE_FIELDS:
        return f"to_jsonb(r) || jsonb_build_object({PRIVATE_FIELDS[table]})"
    return "to_jsonb(r)"


def release_projection(table):
    content = privacy_projection(table)
    marker = sql_value(MASK)
    if table == "qb_questions":
        return (f"{content} || CASE WHEN r.source = 'VNHSGE' THEN jsonb_build_object("
                f"'content', {marker}, 'answer_key', NULL, 'explanation', NULL) ELSE '{{}}'::jsonb END")
    if table == "qb_options":
        return (f"{content} || CASE WHEN EXISTS (SELECT FROM public.qb_questions q "
                f"WHERE q.id = r.question_id AND q.source = 'VNHSGE') THEN jsonb_build_object("
                f"'content', {marker}, 'is_correct', false) ELSE '{{}}'::jsonb END")
    return content


FINGERPRINT_SETTINGS = """
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO, YMD';
SET LOCAL IntervalStyle = 'iso_8601';
SET LOCAL bytea_output = 'hex';
SET LOCAL extra_float_digits = 3;
"""


def fingerprint(pg, database, snapshot=None):
    tables = table_inventory(pg, database, snapshot)
    queries = []
    for table in tables:
        if runtime_table(table):
            continue
        qualified = f"public.{sql_id(table)}"
        queries.append(f"""
SELECT json_build_object('table', {sql_value(table)}, 'rows', count(*), 'sha256',
  encode(sha256(convert_to(coalesce(string_agg(h, '' ORDER BY h COLLATE "C"), ''), 'UTF8')), 'hex'))
FROM (SELECT encode(sha256(convert_to(({privacy_projection(table)})::text, 'UTF8')), 'hex') AS h
      FROM {qualified} r {release_filter(table)}) t;
""")
    results = pg.sql(database, snapshot_query(snapshot, FINGERPRINT_SETTINGS + "\n".join(queries)))
    return [json.loads(line) for line in results.splitlines()]


def flyway_version(pg, database, snapshot=None):
    version = pg.sql(database, snapshot_query(snapshot, """
SELECT version FROM public.flyway_schema_history
WHERE success AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1;
"""))
    if not re.fullmatch(r"\d+(?:\.\d+)*", version):
        raise ValueError("Không xác định được phiên bản Flyway.")
    return version


def verify_demo(pg, database, repo):
    script = repo / "infra/scripts/seed-demo-school/seed_demo_school.py"
    process = subprocess.run(
        ["py", "-3.12", "-I", "-B", str(script), "--verify", "--database", database,
         "--host", pg.host, "--port", str(pg.port), "--user", pg.user, "--psql", str(pg.bin / "psql.exe")],
        env={**pg.env, "SPRING_PROFILES_ACTIVE": "demo"}, capture_output=True, timeout=300, check=False,
    )
    try:
        report = json.loads(process.stdout.decode("utf-8"))
        checks = report["checks"]
    except (UnicodeError, ValueError, KeyError):
        checks = {}
    failures = [name for name, value in checks.items() if value is not True]
    if process.returncode or not checks or failures:
        raise ValueError(f"seed_demo_school.py --verify lỗi (mã {process.returncode}). "
                         f"Tiêu chí chưa đạt: {', '.join(failures) or 'không có báo cáo DL'}")
    return len(checks)
