"""Redacted release scanning for the checkout, Git index/history and handover."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import ssl
import subprocess
import tempfile

from bundle_db import Postgres, git
from release_bundle import (BUNDLE_NAME, DUMP, MANIFEST, REPO, blocked_path, extract_checksums,
                            outside_worktrees, read_bundle, reparse, settings, sha256)


# Exact evidence lines. The two preview tokens are examples in the API contract;
# the public math challenge from 27/11/2026 expired after 10 minutes (PortalQuestions.java).
KNOWN_DEMO_EXAMPLES = {
    ("docs/coordination/2026-11-27/contracts/IMPORT-EXPORT-API.md", 88): (
        "3934a36f6d9668910f6abb5114baf48abcf12b7d",
        "785f99b1e6cd146a14bbc4175dfb692416027f801f4e4c9f9afd923d3a4c6a25",
    ),
    ("docs/coordination/2026-11-27/contracts/IMPORT-EXPORT-API.md", 219): (
        "3934a36f6d9668910f6abb5114baf48abcf12b7d",
        "566022f044e1a29490b67367c21a2339fe6b23deb4abb1d99c46e6ea74c53bcd",
    ),
    ("docs/baseline/2026-11-27/api/portal--api-questions-challenge.json", 21): (
        "16281eff575e16fac874a5a4fab5b3b924b2d617",
        "f51cc82732a5be95b09fb11b39496c0477619399cfb2af07a816759af49857ab",
    ),
}


PUBLIC_CERTIFICATE = "backend/src/main/resources/portal/tls/sectigo-dv-r36.pem"
PUBLIC_CERTIFICATE_SHA256 = "8c54c334b66ba4e426772af4a3f9136c19a1aec729fdb28c535c07a5a4ef22e0"


def is_public_certificate(contents):
    if not re.fullmatch(r"-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----\s*", contents):
        return False
    try:
        der = ssl.PEM_cert_to_DER_cert(contents.strip())
    except ValueError:
        return False
    return hashlib.sha256(der).hexdigest() == PUBLIC_CERTIFICATE_SHA256


def check_certificate_in_git():
    commits = git(REPO, "log", "HEAD", "--format=%H", "--diff-filter=AMCR", "--", PUBLIC_CERTIFICATE).splitlines()
    return bool(commits) and all(
        is_public_certificate(git(REPO, "show", f"{commit}:{PUBLIC_CERTIFICATE}"))
        for commit in commits
    )


def find_gitleaks(explicit):
    if explicit:
        paths = [explicit]
    else:
        paths = [shutil.which("gitleaks.exe"), "D:/DICH/re-toolkit/apps/gitleaks/8.30.1/gitleaks.exe"]
    for path in paths:
        if path and Path(path).is_file():
            return Path(path).resolve()
    raise ValueError("Cần Gitleaks 8.30+ trong PATH hoặc tham số -Gitleaks.")


def demo_example(item, snapshot):
    name = item["File"].replace("\\", "/").removeprefix("./")
    if snapshot:
        name = Path(name).as_posix()
        if Path(name).is_absolute():
            try:
                name = Path(name).relative_to(snapshot).as_posix()
            except ValueError:
                return False
    number = item["StartLine"]
    known = KNOWN_DEMO_EXAMPLES.get((name, number))
    if not known or item["RuleID"] != "generic-api-key":
        return False
    if item.get("Commit"):
        if item["Commit"] != known[0]:
            return False
        contents = git(REPO, "show", f"{item['Commit']}:{name}")
    else:
        contents = ((snapshot or REPO) / name).read_text(encoding="utf-8-sig")
    lines = contents.splitlines()
    return number <= len(lines) and hashlib.sha256(lines[number - 1].encode("utf-8")).hexdigest() == known[1]


def scan(checker, scope, label, *, snapshot=None, allow_demo_examples=False):
    with tempfile.TemporaryDirectory(prefix="pvh-scan-") as tmp:
        work = Path(tmp)
        report = work / "report.json"
        config = work / "config.toml"
        ignore = work / ".gitleaksignore"
        config.write_text("[extend]\nuseDefault = true\n", encoding="ascii")
        ignore.touch()
        command = [str(checker), *scope, "--no-banner", "--redact=100", "--ignore-gitleaks-allow",
                   "--config", str(config), "--gitleaks-ignore-path", str(ignore),
                   "--report-format=json", "--report-path", str(report), "--exit-code=21"]
        result = subprocess.run(command, capture_output=True, cwd=REPO, timeout=300, check=False)
        if result.returncode not in (0, 21) or not report.is_file():
            raise ValueError(f"Gitleaks chưa hoàn tất phần {label} (mã {result.returncode}).")
        findings = json.loads(report.read_text(encoding="utf-8")) or []
    remaining = [item for item in findings if not (allow_demo_examples and demo_example(item, snapshot))]
    for item in remaining[:20]:
        commit = f" ({item['Commit'][:10]})" if item.get("Commit") else ""
        print(f"{label}: {item['File']}:{item['StartLine']} [{item['RuleID']}]{commit}")
    print(f"{label}: {len(remaining)} phát hiện cần xử lý, {len(findings) - len(remaining)} mẫu demo đã đối chiếu.")
    return len(remaining)


def scan_delivery(checker, pg, root, work):
    summary = scan(checker, ["dir", str(root), "--max-archive-depth=1"], "Nội dung gói")
    with tempfile.TemporaryDirectory(prefix="pvh-dump-scan-", dir=work) as temp:
        scratch = Path(temp)
        shutil.copyfile(root / DUMP, scratch / "source.dump")
        pg.run(pg.command("pg_restore", "--no-owner", "--no-privileges",
                          "--file=source.sql", "source.dump"), cwd=scratch)
        summary += scan(checker, ["dir", str(scratch / "source.sql")], "Nội dung PostgreSQL")
    if summary:
        raise ValueError(f"Nội dung bàn giao có {summary} phát hiện cần xử lý.")


def check_ignore():
    probes = (("probe.zip", True), ("outer/probe.dump", True),
              ("outer/.env", True), ("outer/.env-dev", True), ("outer/.env.local", True),
              ("outer/.env.local.example", True), ("outer/.env.example", False),
              ("outer/resource-cache/probe.json", True), ("outer/library-admin-access.txt", True),
              ("outer/mailpit.db", True), ("outer/probe.sqlite3", True))
    for name, expected_ignored in probes:
        result = subprocess.run(["git", "check-ignore", "--no-index", "-q", "--", name],
                                cwd=REPO, capture_output=True, check=False)
        if result.returncode not in (0, 1) or (result.returncode == 0) != expected_ignored:
            raise ValueError(f".gitignore không đạt kiểm tra: {name}")
    print(f".gitignore: {len(probes)}/{len(probes)}.")


def git_names(*args):
    return sorted(set(part.strip("\n") for part in git(REPO, *args).split("\0") if part.strip("\n")))


def check_sources(checker, work):
    working_names = git_names("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    historical = git_names("log", "HEAD", "--format=", "--name-only", "-z", "--diff-filter=AMCR")
    live_forbidden = [name for name in working_names if blocked_path(name, source=True)]
    old_forbidden = [name for name in historical if blocked_path(name, source=True)
                     and "resource-cache" not in name.lower().split("/")]
    if PUBLIC_CERTIFICATE in live_forbidden:
        cert = REPO / PUBLIC_CERTIFICATE
        if cert.is_file() and is_public_certificate(cert.read_text(encoding="ascii")):
            live_forbidden.remove(PUBLIC_CERTIFICATE)
    if PUBLIC_CERTIFICATE in old_forbidden and check_certificate_in_git():
        old_forbidden.remove(PUBLIC_CERTIFICATE)
    old_caches = [name for name in historical if "resource-cache" in name.lower().split("/")]
    for name in live_forbidden:
        print(f"Đường dẫn cần loại khỏi Git/working tree: {name}")
    for name in old_forbidden:
        print(f"Đường dẫn nhạy cảm trong lịch sử HEAD: {name}")
    if old_caches:
        print(f"Lịch sử HEAD có {len(old_caches)} đường dẫn resource-cache đã xóa khỏi snapshot hiện hành.")

    working = work / "working"
    index = work / "index"
    working.mkdir()
    index.mkdir()
    for name in working_names:
        source = REPO / name
        if (source.exists() or source.is_symlink()) and reparse(source):
            raise ValueError(f"Không quét được liên kết trong source: {name}")
        if source.is_file():
            dest = working / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, dest)
    git(REPO, "checkout-index", "--all", f"--prefix={index.as_posix()}/")
    index_cert = index / PUBLIC_CERTIFICATE
    if index_cert.is_file() and not is_public_certificate(index_cert.read_text(encoding="ascii")):
        live_forbidden.append(PUBLIC_CERTIFICATE)
        print(f"PEM ở Git index khác chứng chỉ CA công khai đã xác minh: {PUBLIC_CERTIFICATE}")
    total = len(live_forbidden) + len(old_forbidden)
    total += scan(checker, ["dir", str(working), "--max-archive-depth=1"], "Working tree",
                  snapshot=working, allow_demo_examples=True)
    total += scan(checker, ["dir", str(index), "--max-archive-depth=1"], "Git index",
                  snapshot=index, allow_demo_examples=True)
    total += scan(checker, ["git", ".", "--log-opts=HEAD"], "Lịch sử HEAD", allow_demo_examples=True)
    return total


def release_check(args):
    directory = Path(args.handover_directory).resolve()
    outside_worktrees(directory)
    check_ignore()
    checker = find_gitleaks(args.gitleaks)
    _, config = settings(REPO, args.env_file)
    pg = Postgres(config)
    manifest = extract_checksums((directory / MANIFEST).read_text(encoding="utf-8-sig"))
    for name, digest in manifest.items():
        path = directory / name
        if not path.is_file() or not path.resolve().is_relative_to(directory) or sha256(path) != digest:
            raise ValueError(f"SHA256SUMS.txt sai hoặc thiếu tệp: {name}")
    with tempfile.TemporaryDirectory(prefix="pvh-release-check-") as temp:
        work = Path(temp)
        findings = check_sources(checker, work)
        handover = work / "handover"
        handover.mkdir()
        count = 0
        for root, dirs, names in os.walk(directory):
            for name in dirs + names:
                original = Path(root) / name
                relative = original.relative_to(directory).as_posix()
                if reparse(original):
                    raise ValueError(f"Thư mục bàn giao chứa liên kết: {relative}")
                if name in dirs:
                    if blocked_path(relative):
                        raise ValueError(f"Thư mục bị cấm trong bàn giao: {relative}")
                    continue
                if relative == name and BUNDLE_NAME.fullmatch(name) and name in manifest:
                    with read_bundle(original) as (bundle, _):
                        scan_delivery(checker, pg, bundle, work)
                    count += 1
                    continue
                if blocked_path(relative):
                    raise ValueError(f"Tệp bị cấm trong bàn giao: {relative}")
                with original.open("rb") as stream:
                    if stream.read(16) == b"SQLite format 3\0":
                        raise ValueError(f"SQLite trong bàn giao: {relative}")
                copy = handover / relative
                copy.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(original, copy)
        if not count:
            raise ValueError("Thiếu ZIP dữ liệu có checksum trong thư mục bàn giao.")
        findings += scan(checker, ["dir", str(handover), "--max-archive-depth=1"], "Tài liệu bàn giao")
        if findings:
            raise ValueError(f"Còn {findings} phát hiện cần xử lý.")
        print(f"RELEASE_CHECK=PASS (0 phát hiện cần xử lý; {count} ZIP hợp lệ).")
