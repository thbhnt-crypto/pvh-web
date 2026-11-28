"""Build, restore and check the PostgreSQL demo release for Windows."""

from __future__ import annotations

import argparse
from contextlib import contextmanager
from datetime import datetime
import hashlib
import json
import os
from pathlib import Path, PureWindowsPath
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import uuid
import zipfile

# PowerShell launches Python in isolated mode to avoid user/site modules.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bundle_db import (SOURCE_DB, TEST_DB, PRIVATE_FIELDS, Postgres, absolute_from, fingerprint,
                       flyway_version, git, read_env, release_filter, release_projection, runtime_table,
                       snapshot_query, sql_id, sql_value, table_inventory, verify_demo)
from bundle_vnhsge import CATALOG_MATCH, CATALOG_TEMPS, DATA_DIR, PAPER, REHYDRATE, UPSTREAM, rehydrate_sql

REPO = Path(__file__).resolve().parents[3]
DUMP = f"db/{SOURCE_DB}.dump"
FINGERPRINT = "db/fingerprint.json"
DATASET_DIR = "datasets/vnhsge"
DATASET_SUMS = f"{DATASET_DIR}/SHA256SUMS.txt"
DATASET_GUIDE = f"{DATASET_DIR}/README.md"
RESTORE = "restore-bundle.ps1"
MANIFEST = "SHA256SUMS.txt"
FIXED_MEMBERS = {DUMP, FINGERPRINT, DATASET_SUMS, DATASET_GUIDE, RESTORE, "README.md"}
BUNDLE_NAME = re.compile(r"pvh-data-bundle-\d{8}-\d{4}\.zip\Z")
VERSION = 1


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def reparse(path):
    return bool(path.lstat().st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def blocked_path(path, *, source=False):
    parts = path.replace("\\", "/").rstrip("/").lower().split("/")
    name = parts[-1]
    storage_dirs = {"resource-cache", "logs", "mailpit", "library-books", "book-content", "sqlite", ".git"}
    return (
        bool(storage_dirs.intersection(parts))
        or any(part.startswith(".env") and not (source and i == len(parts) - 1 and part == ".env.example")
               for i, part in enumerate(parts))
        or name in {"library-admin-access.txt", ".pgpass"}
        or bool(re.fullmatch(r"qa-.+-access\.txt", name))
        or bool(re.search(r"\.(zip|dump|db|sqlite3?|pem|key|pfx|p12|log)(-(wal|shm|journal))?$", name))
        or name in {"id_rsa", "id_ed25519"}
    )


def valid_member(name):
    parts = name.rstrip("/").split("/")
    return (not any(part in ("", ".", "..") or part.rstrip(" .") != part or PureWindowsPath(part).is_reserved()
                    for part in parts)
            and not re.search(r'[\\:<>"|?*\x00-\x1f]', name))


def file_tree(root):
    def walk_error(error):
        raise error
    for base, dirs, files in os.walk(root, onerror=walk_error):
        parent = Path(base)
        dirs[:] = sorted(name for name in dirs
                         if not blocked_path((parent / name).relative_to(root).as_posix())
                         and not reparse(parent / name))
        for name in sorted(files):
            path = parent / name
            relative = path.relative_to(root).as_posix()
            if blocked_path(relative):
                continue
            if not valid_member(relative) or reparse(path) or not path.is_file():
                raise ValueError(f"Tệp kho lưu trữ không hợp lệ: {relative}")
            with path.open("rb") as stream:
                if stream.read(16) == b"SQLite format 3\0":
                    continue
            yield relative, path


def settings(root, explicit):
    env_file = Path(explicit).resolve() if explicit else root / ".env"
    return env_file, read_env(env_file)


def storage_root(root, config):
    if config.get("STORAGE_PROVIDER", "local") != "local":
        raise ValueError("Bundle chỉ hỗ trợ STORAGE_PROVIDER=local.")
    path = absolute_from(root, config.get("STORAGE_LOCAL_ROOT") or "data/uploads")
    if root.is_relative_to(path):
        raise ValueError("STORAGE_LOCAL_ROOT phải trỏ đến một thư mục kho tệp riêng.")
    return path


def dataset_root(root, config):
    return absolute_from(root, config.get("EXAMBANK_VNHSGE_DIR") or "C:/pvh-native/datasets/vnhsge")


def extract_checksums(text):
    checksums = {}
    for line in text.splitlines():
        digest, sep, name = line.partition("  ")
        if not sep or not re.fullmatch(r"[a-f0-9]{64}", digest) or not valid_member(name) or name in checksums:
            raise ValueError("Danh sách SHA-256 không hợp lệ.")
        checksums[name] = digest
    return checksums


def write_checksums(path, entries):
    path.write_text("".join(f"{digest}  {name}\n" for name, digest in sorted(entries.items())), encoding="utf-8", newline="\n")


def dataset_manifest(root, output):
    if git(root, "status", "--porcelain=v1", "--", DATA_DIR).strip():
        raise ValueError("VNHSGE có sửa đổi cục bộ. Dùng bản nguồn sạch để tạo checksum.")
    revision = git(root, "rev-parse", "HEAD").strip()
    names = git(root, "ls-files", "-z", "--", DATA_DIR).rstrip("\0").split("\0")
    if not names or not all(name.startswith(DATA_DIR + "/") and valid_member(name) for name in names):
        raise ValueError("Không tìm thấy nội dung VNHSGE trong Git.")
    write_checksums(output, {name: sha256(root / name) for name in names})
    return revision


def verify_dataset(root, sums_path):
    entries = extract_checksums(sums_path.read_text(encoding="utf-8"))
    if not entries or any(not name.startswith(DATA_DIR + "/") for name in entries):
        raise ValueError("Manifest VNHSGE thiếu tệp nguồn hợp lệ.")
    for name, digest in entries.items():
        path = root / name
        if not path.is_file() or sha256(path) != digest:
            raise ValueError(f"VNHSGE chưa đúng bản nguồn. Kiểm tra datasets/vnhsge/README.md và tệp {name}.")


def checkout_version():
    versions = []
    for path in (REPO / "backend/src/main/resources/db/migration").glob("V*__*.sql"):
        value = path.name[1:].split("__", 1)[0].replace("_", ".")
        if re.fullmatch(r"\d+(?:\.\d+)*", value):
            versions.append(value)
    return max(versions, key=lambda value: tuple(map(int, value.split("."))))


def outside_worktrees(path):
    raw = git(REPO, "worktree", "list", "--porcelain", "-z")
    roots = [Path(line.removeprefix("worktree ")).resolve()
             for line in raw.split("\0") if line.startswith("worktree ")]
    if any(path.is_relative_to(root) for root in roots):
        raise ValueError("Thư mục bàn giao phải nằm ngoài mọi Git worktree.")


def staging_dump(pg, source, catalog, stage, work, dest):
    with pg.snapshot(source) as snapshot:
        version = flyway_version(pg, source, snapshot)
        if version != checkout_version():
            raise ValueError(f"DB nguồn Flyway V{version} khác mã nguồn V{checkout_version()}.")
        valid_accounts = pg.sql(source, snapshot_query(snapshot, """
SELECT count(*) FILTER (WHERE code LIKE 'DS-demo_school_%') > 500
    AND count(*) FILTER (WHERE email IS NULL OR email !~* '@demo\\.(example\\.test|invalid)$') = 0
FROM public.users;
"""))
        if valid_accounts != "t":
            raise ValueError("DB nguồn thiếu tài khoản demo hoặc phát hiện email ngoài miền demo.")
        tables = table_inventory(pg, source, snapshot)
        canonical = fingerprint(pg, source, snapshot)
        parser = None
        for candidate in ("java", "python"):
            copy_sql = rehydrate_sql(REPO, catalog, candidate).decode("utf-8")
            sql = CATALOG_TEMPS + snapshot_query(snapshot, copy_sql + CATALOG_MATCH).encode("utf-8")
            if pg.sql(source, sql) == "t":
                parser = candidate
                break
        if not parser:
            raise ValueError("Nội dung ngân hàng đề trong DB khác bản VNHSGE nguồn. Kiểm tra lại dataset trước khi đóng gói.")
        projections = sorted((set(PRIVATE_FIELDS) | {"qb_questions", "qb_options", "account_activation_tokens"}).intersection(tables))
        excluded = sorted(set(projections) | {name for name in tables if runtime_table(name)})
        pg.dump(source, work, "snapshot.dump", snapshot=snapshot, exclude=excluded)
        for table in projections:
            ident = f"public.{sql_id(table)}"
            projection = release_projection(table)
            with (work / f"{table}.csv").open("wb") as output:
                pg.sql(source, snapshot_query(snapshot, f"""
COPY (SELECT (jsonb_populate_record(NULL::{ident}, {projection})).* FROM {ident} r {release_filter(table)})
TO STDOUT WITH (FORMAT csv);
"""), stdout=output)

    source_dump = work / "snapshot.dump"
    pg.restore(stage, source_dump, "pre-data")
    pg.restore(stage, source_dump, "data")
    for table in projections:
        # psql reads the CSV through stdin, avoiding local-encoding path arguments.
        command = f"COPY public.{sql_id(table)} FROM STDIN WITH (FORMAT csv);\n".encode("ascii")
        pg.sql(stage, command + (work / f"{table}.csv").read_bytes() + b"\\.\n")
    pg.restore(stage, source_dump, "post-data")
    pg.dump(stage, dest.parent, dest.name)
    return version, canonical, parser, sorted(name for name in tables if runtime_table(name))


def write_guides(root, commit, version, revision):
    (root / DATASET_GUIDE).write_text(f"""# VNHSGE

Nguồn bộ câu hỏi: [Xdao85/VNHSGE]({UPSTREAM.removesuffix('.git')}), bản {revision}.
Trích dẫn Dao và cộng sự, [arXiv:2305.12199]({PAPER}). README của nguồn mời
sử dụng cho nghiên cứu có trích dẫn. Quyền phân phối lại chưa được xác nhận.
Gói cung cấp hướng dẫn và SHA-256. Script phục hồi đọc nội dung ngân hàng đề
từ bản nguồn tương ứng trên máy nhận.

Nếu đã có dataset, checkout bản trên tại đường dẫn EXAMBANK_VNHSGE_DIR.
Nếu cài mới, tải trực tiếp từ kho của tác giả:

    git clone {UPSTREAM} C:/pvh-native/datasets/vnhsge
    git -C C:/pvh-native/datasets/vnhsge checkout --detach {revision}

Đường dẫn này phải trùng EXAMBANK_VNHSGE_DIR trong .env. Script đối chiếu
SHA256SUMS.txt trước khi nạp câu hỏi và giữ nguyên ID liên kết bài thi/lượt làm bài.
""", encoding="utf-8", newline="\n")
    (root / "README.md").write_text(f"""# Gói dữ liệu demo THPT Phan Văn Hớn

- Commit ứng dụng và script đóng gói: {commit}
- Flyway: V{version}
- Dữ liệu hồ sơ, tài khoản và nghiệp vụ trong gói là **100% dữ liệu mô phỏng**.
  Ngân hàng đề VNHSGE lấy từ tác giả theo datasets/vnhsge/README.md.
- Số dòng và SHA-256 từng bảng chuẩn ở db/fingerprint.json. Tệp dump và tệp tải lên
  có SHA-256 riêng. Phiên đăng nhập, token ngắn hạn và log vận hành được loại trừ.
  Biên nhận thư mô phỏng giữ ID liên kết và bỏ nội dung mã hóa.
  V50 giữ các mã kích hoạt do seed tạo lại cho ca demo.
- Kiểm SHA256SUMS.txt đi kèm ZIP. Sau setup-new-machine.ps1, chạy từ gốc mã nguồn
  cùng commit: powershell -NoProfile -ExecutionPolicy Bypass -File
  .\\infra\\scripts\\release\\restore-bundle.ps1 -BundlePath <đường-dẫn-ZIP>
- Tài khoản mô phỏng dùng mật khẩu Demo@2026: học sinh demo_school_student_0337,
  phụ huynh demo_school_guardian_0337, giáo vụ demo_school_staff_0046.
  Với M13 (V50), có thể đăng nhập bằng DS-HS-0337 hoặc số phụ huynh mô phỏng
  0900033701. Xem các vai trò khác tại docs/handover/DANH-SACH-TAI-KHOAN-DEMO.md.
""", encoding="utf-8", newline="\n")


def build(args):
    from bundle_checks import find_gitleaks, scan_delivery

    source = Path(args.source_root).resolve() if args.source_root else REPO
    _, config = settings(source, args.env_file)
    if config.get("POSTGRES_DB") != SOURCE_DB:
        raise ValueError(f".env nguồn phải chọn {SOURCE_DB}. Dùng -SourceRoot để chọn worktree đang chạy demo.")
    common = Path(git(REPO, "rev-parse", "--path-format=absolute", "--git-common-dir").strip()).resolve()
    now = datetime.now().astimezone()
    output = (Path(args.output_directory).resolve() if args.output_directory else
              common.parent.parent / f"BAN-GIAO-{now:%Y%m%d}")
    outside_worktrees(output)
    output.mkdir(parents=True, exist_ok=True)
    dest = output / f"pvh-data-bundle-{now:%Y%m%d-%H%M}.zip"
    if dest.exists():
        raise ValueError(f"Đã có gói trong cùng phút: {dest}")
    commit = git(REPO, "rev-parse", "HEAD").strip()
    pg = Postgres(config)
    checker = find_gitleaks(args.gitleaks)
    dataset = dataset_root(source, config)
    uploads = storage_root(source, config)
    with tempfile.TemporaryDirectory(prefix="pvh-build-") as temp:
        work = Path(temp)
        root = work / "bundle"
        for name in ("db", DATASET_DIR, "files"):
            (root / name).mkdir(parents=True, exist_ok=True)
        revision = dataset_manifest(dataset, root / DATASET_SUMS)
        with pg.staging() as stage:
            version, canonical, parser, excluded = staging_dump(pg, SOURCE_DB, dataset, stage, work, root / DUMP)

        files = {}
        if uploads.is_dir():
            for relative, original in file_tree(uploads):
                target = root / "files" / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(original, target)
                files[relative] = sha256(target)
        restore = root / RESTORE
        shutil.copyfile(Path(__file__).with_name(RESTORE), restore)
        write_guides(root, commit, version, revision)
        data = dict(
            formatVersion=VERSION, commit=commit, sourceDb=SOURCE_DB, flywayVersion=version,
            createdAt=now.isoformat(), dataset=dict(revision=revision, parser=parser, sha256=sha256(root / DATASET_SUMS)),
            dumpSha256=sha256(root / DUMP), restoreSha256=sha256(restore), files=files,
            excludedRuntimeTables=excluded, tables=canonical,
        )
        (root / FINGERPRINT).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        scan_delivery(checker, pg, root, work)
        with tempfile.NamedTemporaryFile(prefix=".pvh-bundle-", suffix=".tmp", dir=output, delete=False) as temp_zip:
            candidate_zip = Path(temp_zip.name)
        try:
            with zipfile.ZipFile(candidate_zip, "w", compression=zipfile.ZIP_DEFLATED) as archive:
                archive.write(root / "files", "files/")
                for path in sorted(root.rglob("*")):
                    if path.is_file():
                        archive.write(path, path.relative_to(root).as_posix())
            digest = sha256(candidate_zip)
            manifest = output / MANIFEST
            checksums = extract_checksums(manifest.read_text(encoding="utf-8-sig")) if manifest.exists() else {}
            checksums[dest.name] = digest
            temporary_manifest = output / f".{MANIFEST}.{uuid.uuid4().hex}.tmp"
            try:
                write_checksums(temporary_manifest, checksums)
                os.rename(candidate_zip, dest)
                try:
                    temporary_manifest.replace(manifest)
                except OSError:
                    dest.unlink()
                    raise
            finally:
                temporary_manifest.unlink(missing_ok=True)
        finally:
            candidate_zip.unlink(missing_ok=True)
    print(f"ZIP={dest}\nSHA256={digest}\nCOMMIT={commit}\nFLYWAY=V{version}\nTABLES={len(canonical)}\nFILES={len(files)}")


def scan_member_names(names, expected):
    actual = set()
    folded = set()
    for name in names:
        normalized = name.rstrip("/")
        if not valid_member(name) or normalized.casefold() in folded:
            raise ValueError(f"Đường dẫn trùng hoặc không hợp lệ trong ZIP: {name}")
        folded.add(normalized.casefold())
        if name.endswith("/"):
            if normalized != "files" and not any(item.startswith(name) for item in expected):
                raise ValueError(f"Thư mục ngoài manifest: {name}")
            continue
        if name not in expected or (name != DUMP and blocked_path(name)):
            raise ValueError(f"Tệp ngoài manifest hoặc bị cấm trong ZIP: {name}")
        actual.add(name)
    if actual != expected:
        raise ValueError("Danh sách tệp trong ZIP không khớp manifest.")


@contextmanager
def read_bundle(path):
    with tempfile.TemporaryDirectory(prefix="pvh-restore-") as temp:
        root = Path(temp)
        if path.is_file():
            with zipfile.ZipFile(path) as archive:
                info = archive.infolist()
                if any(stat.S_ISLNK(item.external_attr >> 16) for item in info):
                    raise ValueError("ZIP chứa liên kết tệp.")
                data = json.loads(archive.read(FINGERPRINT))
                expected = FIXED_MEMBERS | {f"files/{name}" for name in data["files"]}
                scan_member_names((item.filename for item in info), expected)
                archive.extractall(root)
        else:
            data = json.loads((path / FINGERPRINT).read_text(encoding="utf-8-sig"))
            expected = FIXED_MEMBERS | {f"files/{name}" for name in data["files"]}
            # Walk the extracted bundle without following junctions/symlinks.
            members = []
            for base, dirs, files in os.walk(path):
                for name in dirs + files:
                    entry = Path(base) / name
                    if reparse(entry):
                        raise ValueError("Thư mục giải nén chứa liên kết tệp.")
                    members.append(entry.relative_to(path).as_posix() + ("/" if name in dirs else ""))
            scan_member_names(members, expected)
            for name in expected:
                output = root / name
                output.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path / name, output)
        (root / "files").mkdir(exist_ok=True)
        for name, digest in [(DUMP, data["dumpSha256"]), (RESTORE, data["restoreSha256"]),
                             (DATASET_SUMS, data["dataset"]["sha256"]),
                             *((f"files/{name}", value) for name, value in data["files"].items())]:
            if sha256(root / name) != digest:
                raise ValueError(f"SHA-256 sai: {name}")
        if data["formatVersion"] != VERSION or data["sourceDb"] != SOURCE_DB:
            raise ValueError("Định dạng bundle chưa được hỗ trợ.")
        yield root, data


def change_stack(shell, env_file, action):
    script = REPO / "infra/scripts/native-demo.ps1"
    args = [shell, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(script),
            "-Action", action, "-EnvFile", str(env_file)]
    if action == "Start":
        args.append("-SkipBuild")
    subprocess.run(args, cwd=REPO, check=True, timeout=240)


@contextmanager
def prepare_files(bundle, uploads, skip):
    if skip:
        yield None, None
        return
    uploads.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".pvh-uploads-", dir=uploads.parent) as tmp:
        fresh = Path(tmp) / "ready"
        shutil.copytree(bundle / "files", fresh)
        backup = uploads.with_name(f"{uploads.name}.pre-bundle-{uuid.uuid4().hex[:10]}")
        yield fresh, backup


def activate_restored(pg, stage, target, bundle, args, env_file, uploads):
    lock_key = sql_value(f"pvh-bundle-restore:{target}")
    with pg.session("postgres", f"SELECT pg_try_advisory_lock(hashtextextended({lock_key}, 0));") as locked:
        if locked != "t":
            raise ValueError("Đang có một lần khôi phục khác cho DB đích.")
        existing = pg.exists(target)
        previous = f"pvh_bundle_previous_{uuid.uuid4().hex[:16]}_demo" if existing else None
        restart = not args.skip_stack_restart
        with prepare_files(bundle, uploads, args.skip_stack_restart or args.skip_file_copy) as (fresh, backup):
            if restart:
                change_stack(args.stack_shell, env_file, "Stop")
            renamed = moved_old_files = installed_files = False
            try:
                pg.rename_pair(stage, target, replace=previous)
                renamed = True
                if fresh:
                    if uploads.exists():
                        uploads.rename(backup)
                        moved_old_files = True
                    fresh.rename(uploads)
                    installed_files = True
                if restart:
                    change_stack(args.stack_shell, env_file, "Start")
            except (OSError, ValueError, subprocess.SubprocessError):
                if installed_files:
                    uploads.rename(fresh)
                if moved_old_files:
                    backup.rename(uploads)
                if renamed and previous:
                    pg.rename_pair(previous, target, replace=stage)
                elif renamed:
                    pg.rename_pair(target, stage)
                raise
            if previous:
                pg.drop(previous)
            if moved_old_files:
                print(f"Kho tệp trước restore được giữ tại: {backup}")


def restore(args):
    env_file, config = settings(REPO, args.env_file)
    configured = config.get("POSTGRES_DB")
    target = args.target_db or configured
    if args.skip_stack_restart:
        if target != TEST_DB or target == configured:
            raise ValueError(f"-SkipStackRestart yêu cầu -TargetDb {TEST_DB} và DB cấu hình khác DB đích.")
    elif target != SOURCE_DB or configured != SOURCE_DB:
        raise ValueError(f"Khôi phục stack yêu cầu POSTGRES_DB={SOURCE_DB} trong .env.")

    pg = Postgres(config)
    with read_bundle(Path(args.bundle_path).resolve()) as (root, data):
        commit = data["commit"]
        if (not re.fullmatch(r"[a-f0-9]{40}", commit)
                or git(REPO, "rev-parse", "HEAD").strip() != commit):
            raise ValueError(f"Checkout đúng commit trong fingerprint.json trước khi restore: {commit}")
        version = data["flywayVersion"]
        if version != checkout_version():
            raise ValueError(f"Schema trong gói V{version} khác phiên bản source.")
        dataset = dataset_root(REPO, config)
        verify_dataset(dataset, root / DATASET_SUMS)
        with pg.staging() as stage:
            pg.restore(stage, root / DUMP)
            catalog = rehydrate_sql(REPO, dataset, data["dataset"]["parser"])
            pg.sql(stage, b"BEGIN;\n" + CATALOG_TEMPS + catalog + REHYDRATE.encode("utf-8") + b"\nCOMMIT;")
            actual = fingerprint(pg, stage)
            expected = data["tables"]
            if flyway_version(pg, stage) != version or actual != expected:
                actual_by_name = {item["table"]: item for item in actual}
                mismatches = [item["table"] for item in expected if actual_by_name.get(item["table"]) != item]
                raise ValueError(f"Fingerprint không khớp (Flyway, danh sách hoặc dữ liệu bảng): {', '.join(mismatches)}")
            checks = verify_demo(pg, stage, REPO)
            activate_restored(pg, stage, target, root, args, env_file, storage_root(REPO, config))
    print(f"DATABASE={target}\nFLYWAY=V{version}\nFINGERPRINT={len(actual)}/{len(expected)} (100%)\nDL={checks}/{checks}")


def main():
    from bundle_checks import release_check

    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="mode", required=True)
    build_args = sub.add_parser("build")
    build_args.add_argument("--source-root")
    build_args.add_argument("--output-directory")
    build_args.add_argument("--env-file")
    build_args.add_argument("--gitleaks")
    restore_args = sub.add_parser("restore")
    restore_args.add_argument("--bundle-path", required=True)
    restore_args.add_argument("--stack-shell", required=True)
    restore_args.add_argument("--env-file")
    restore_args.add_argument("--target-db")
    restore_args.add_argument("--skip-stack-restart", action="store_true")
    restore_args.add_argument("--skip-file-copy", action="store_true")
    check_args = sub.add_parser("check")
    check_args.add_argument("--handover-directory", required=True)
    check_args.add_argument("--env-file")
    check_args.add_argument("--gitleaks")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        {"build": build, "restore": restore, "check": release_check}[args.mode](args)
    except (OSError, ValueError, KeyError, subprocess.SubprocessError, zipfile.BadZipFile) as error:
        print(f"Dừng: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.modules["release_bundle"] = sys.modules[__name__]
    raise SystemExit(main())
