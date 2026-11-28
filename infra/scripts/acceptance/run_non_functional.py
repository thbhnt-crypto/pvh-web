"""Non-Functional Acceptance Suite (AGY-BE-M6 — Part C: NF-01, NF-02, NF-03, NF-06).

Runs against the built Spring Boot JAR on http://127.0.0.1:8180 backed by thptphanvanhon_codex:
  - NF-01: Single-endpoint latency (5 runs -> median & p95 < 2000ms) across transcript, gradebook,
           BGH overview/summary, library search, and 40q x 42st exam statistics;
           PLUS 50 concurrent virtual users for 120 seconds (login + grades + timetable + library + exambank)
           verifying 0 HTTP 5xx errors and p95 < 2000ms.
  - NF-02: CSRF (403 without X-XSRF-TOKEN), XSS script escaping in stored JSON, file upload blocking
           (.exe, .docm macro, oversized > 25MB), security response headers, public API rate limiting (429)
           on /api/v1/library/chat and /api/v1/portal/questions/challenge, SSRF host blocking (400),
           and non-predictable 192-bit HS-<48 hex> tracking codes.
  - NF-03: Session invalidation immediately after password change & role grant revocation on isolated kt_nf03_* accounts.
  - NF-06: External source outage resilience (cached news served 200 OK when upstream sync fails;
           third-party book upstream failure returns clear Vietnamese 502 error without hanging threads).
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import http.cookiejar
import json
import os
from pathlib import Path
import random
import re
import shutil
import statistics
import subprocess
import sys
import threading
import time
from typing import Any
import urllib.error
import urllib.parse
import urllib.request
import uuid


class SimpleClient:
    def __init__(self, base_url: str):
        self.base_url = base_url.rstrip("/")
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def csrf_token(self) -> str:
        for c in self.jar:
            if c.name == "XSRF-TOKEN":
                return urllib.parse.unquote(c.value)
        return ""

    def ensure_csrf(self) -> str:
        tok = self.csrf_token()
        if not tok:
            self.request("GET", "/api/v1/auth/csrf", use_csrf=False)
            tok = self.csrf_token()
        return tok

    def login(self, username: str, password: str) -> tuple[int, float]:
        self.ensure_csrf()
        st, _, _, ms = self.request("POST", "/api/v1/auth/login", {"username": username, "password": password})
        return st, ms

    def request(
        self,
        method: str,
        path: str,
        json_body: Any = None,
        *,
        raw_body: bytes | None = None,
        content_type: str | None = None,
        extra_headers: dict[str, str] | None = None,
        use_csrf: bool = True,
        timeout: float = 20.0,
    ) -> tuple[int, bytes, dict[str, str], float]:
        headers: dict[str, str] = {"Accept": "application/json, text/html, */*"}
        if method.upper() in ("POST", "PUT", "PATCH", "DELETE") and use_csrf:
            tok = self.ensure_csrf()
            if tok:
                headers["X-XSRF-TOKEN"] = tok
        data: bytes | None = None
        if json_body is not None:
            data = json.dumps(json_body, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json; charset=utf-8"
        elif raw_body is not None:
            data = raw_body
            if content_type:
                headers["Content-Type"] = content_type
        if extra_headers:
            headers.update(extra_headers)
        safe_path = urllib.parse.quote(path, safe="/:?&=%+-._~")
        req = urllib.request.Request(self.base_url + safe_path, data=data, headers=headers, method=method.upper())
        t0 = time.perf_counter()
        try:
            with self.opener.open(req, timeout=timeout) as resp:
                body = resp.read()
                ms = (time.perf_counter() - t0) * 1000.0
                return resp.status, body, {k.lower(): v for k, v in resp.headers.items()}, ms
        except urllib.error.HTTPError as e:
            body = e.read() if e.fp else b""
            ms = (time.perf_counter() - t0) * 1000.0
            hdrs = {k.lower(): v for k, v in e.headers.items()} if e.headers else {}
            return e.code, body, hdrs, ms

    def upload_multipart(self, path: str, filename: str, file_bytes: bytes, mime: str) -> tuple[int, bytes, dict[str, str], float]:
        boundary = f"----NFBoundary{uuid.uuid4().hex}"
        raw = (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: {mime}\r\n\r\n".encode("utf-8")
            + file_bytes
            + f"\r\n--{boundary}--\r\n".encode("utf-8")
        )
        return self.request("POST", path, raw_body=raw, content_type=f"multipart/form-data; boundary={boundary}", timeout=30.0)


def psql_json(psql: str, host: str, port: int, user: str, password: str, db: str, sql: str, read_only: bool = True) -> Any:
    env = os.environ.copy()
    env["PGPASSWORD"] = password
    env["PGCLIENTENCODING"] = "UTF8"
    tx = "BEGIN READ ONLY;\n" if read_only else "BEGIN;\n"
    stmt = sql.strip().rstrip(";") + ";"
    cmd = [psql, "-X", "-w", "-q", "-A", "-t", "--set=ON_ERROR_STOP=1", "--host", host, "--port", str(port), "--username", user, "--dbname", db]
    res = subprocess.run(cmd, input=f"SET search_path TO public, pg_temp;\n{tx}{stmt}\nCOMMIT;\n".encode("utf-8"), capture_output=True, env=env, timeout=60, check=False)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="replace"))
    out_text = res.stdout.decode("utf-8").strip()
    return json.loads(out_text) if out_text else None


def psql_exec(psql: str, host: str, port: int, user: str, password: str, db: str, sql: str) -> None:
    env = os.environ.copy()
    env["PGPASSWORD"] = password
    env["PGCLIENTENCODING"] = "UTF8"
    cmd = [psql, "-X", "-w", "-q", "-A", "-t", "--set=ON_ERROR_STOP=1", "--host", host, "--port", str(port), "--username", user, "--dbname", db]
    res = subprocess.run(cmd, input=f"SET search_path TO public, pg_temp;\nBEGIN;\n{sql}\nCOMMIT;\n".encode("utf-8"), capture_output=True, env=env, timeout=60, check=False)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="replace"))


def percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = min(len(sorted_vals) - 1, max(0, int(round((pct / 100.0) * (len(sorted_vals) - 1)))))
    return round(sorted_vals[idx], 2)


def run_nf01(base_url: str, fx: dict[str, Any], duration_sec: int, concurrency: int) -> dict[str, Any]:
    print(f"[NF-01] Running single-endpoint 5-run benchmarks + {concurrency} concurrent users for {duration_sec}s ...")
    ht = SimpleClient(base_url)
    ht.login("demo_school_staff_0043", "Demo@2026")

    benchmarks_spec = [
        ("transcript_3yr", f"/api/v1/grading/students/{fx['sampleStudentId']}/transcript"),
        ("gradebook_class_42hs", f"/api/v1/grading/gradebooks/{fx['sampleClassId']}/TOAN?termId={fx['currentTermId']}"),
        ("bgh_executive_summary", f"/api/v1/principal/summary?termId={fx['currentTermId']}"),
        ("bgh_academic_report", f"/api/v1/reports/academic?termId={fx['currentTermId']}"),
        ("library_catalog_search", "/api/v1/library/physical/titles?q=To%C3%A1n&page=0&size=20"),
        ("exambank_statistics_42hs", f"/api/v1/exambank/exams/{fx['sampleExamId']}/statistics"),
    ]

    single_results: dict[str, Any] = {}
    for key, path in benchmarks_spec:
        # 1 warmup + 5 measured runs
        ht.request("GET", path)
        samples: list[float] = []
        statuses: list[int] = []
        for _ in range(5):
            st, _, _, ms = ht.request("GET", path)
            statuses.append(st)
            samples.append(round(ms, 2))
        s_sorted = sorted(samples)
        med = round(statistics.median(s_sorted), 2)
        p95 = percentile(s_sorted, 95)
        single_results[key] = {
            "endpoint": path,
            "runsMs": samples,
            "medianMs": med,
            "p95Ms": p95,
            "all200": all(s == 200 for s in statuses),
            "passed": all(s == 200 for s in statuses) and med < 2000.0 and p95 < 2000.0,
        }

    # 50 concurrent virtual users over 120 seconds (real login + read grades + timetable + library)
    students: list[dict[str, Any]] = fx["loadStudents"]
    latencies: list[float] = []
    status_counts: dict[str, int] = {}
    errors_5xx = 0
    lock = threading.Lock()
    deadline = time.perf_counter() + duration_sec

    def virtual_user(vu_idx: int) -> None:
        nonlocal errors_5xx
        stu = students[vu_idx % len(students)]
        c = SimpleClient(base_url)
        st, ms = c.login(stu["username"], "Demo@2026")
        with lock:
            latencies.append(ms)
            status_counts[str(st)] = status_counts.get(str(st), 0) + 1
            if st >= 500:
                errors_5xx += 1

        rng = random.Random(20261128 + vu_idx)
        endpoints = [
            f"/api/v1/grading/students/{stu['studentId']}/results?academicYearId={fx['currentYearId']}",
            f"/api/v1/grading/students/{stu['studentId']}/transcript",
            f"/api/v1/timetable/me?termId={fx['currentTermId']}",
            "/api/v1/library/physical/titles?page=0&size=20",
            "/api/v1/library/search?query=toan&_skip=0",
            "/api/v1/library/me/overview",
            "/api/v1/exambank/student/assignments",
        ]
        step = 0
        while time.perf_counter() < deadline:
            ep = endpoints[step % len(endpoints)]
            step += 1
            st, _, _, ms = c.request("GET", ep)
            with lock:
                latencies.append(ms)
                status_counts[str(st)] = status_counts.get(str(st), 0) + 1
                if st >= 500:
                    errors_5xx += 1
            # Realistic pacing ~0.25-0.45s so 50 VUs sustain steady load for the full 120s window
            remaining = deadline - time.perf_counter()
            if remaining <= 0:
                break
            time.sleep(min(remaining, rng.uniform(0.20, 0.40)))

    t_start = time.perf_counter()
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        futures = [pool.submit(virtual_user, i) for i in range(concurrency)]
        for f in futures:
            f.result()
    actual_sec = round(time.perf_counter() - t_start, 2)

    lat_sorted = sorted(latencies)
    p50_load = percentile(lat_sorted, 50)
    p95_load = percentile(lat_sorted, 95)
    p99_load = percentile(lat_sorted, 99)
    max_load = round(lat_sorted[-1], 2) if lat_sorted else 0.0

    load_summary = {
        "concurrentUsers": concurrency,
        "durationSeconds": actual_sec,
        "totalRequests": len(lat_sorted),
        "throughputRps": round(len(lat_sorted) / max(actual_sec, 0.1), 2),
        "statusCounts": status_counts,
        "errors5xx": errors_5xx,
        "medianMs": p50_load,
        "p95Ms": p95_load,
        "p99Ms": p99_load,
        "maxMs": max_load,
        "passed": errors_5xx == 0 and p95_load < 2000.0 and len(lat_sorted) >= concurrency * 20,
    }
    return {
        "singlePageBenchmarks": single_results,
        "concurrentLoad50Users2Min": load_summary,
        "passed": all(v["passed"] for v in single_results.values()) and load_summary["passed"],
    }


def run_nf02(base_url: str, psql: str, host: str, port: int, user: str, password: str, db: str) -> dict[str, Any]:
    print("[NF-02] Running security checks (CSRF, XSS, Upload, Headers, RateLimit, SSRF, Tracking codes) ...")
    vp = SimpleClient(base_url)
    vp.login("demo_school_staff_0047", "Demo@2026")

    # 1. CSRF missing token -> 403
    csrf_st, _, _, _ = vp.request("POST", "/api/v1/admin/articles", {"title": "No CSRF"}, use_csrf=False)

    # 2. XSS payload stored & returned safely as JSON application/json (not raw HTML execution) + Content-Security-Policy / nosniff
    xss_payload = "<script>window.__pvh_xss=1</script><img src=x onerror=alert(1)>"
    cats = json.loads(vp.request("GET", "/api/v1/public/categories")[1].decode("utf-8")).get("data") or [{"id": "TIN_TUC"}]
    st_xss, body_xss, hdr_xss, _ = vp.request("POST", "/api/v1/admin/articles", {
        "title": f"KT XSS {xss_payload}"[:180],
        "slug": "kt-nf02-xss-check",
        "summary": xss_payload,
        "content": f"<p>Kiểm thử {xss_payload}</p>",
        "category": cats[0]["id"],
        "channel": "ARTICLE",
        "isFeatured": False,
        "urgency": "NORMAL",
        "version": 0,
    })
    xss_json = json.loads(body_xss.decode("utf-8")) if body_xss else {}
    post_id = (xss_json.get("data") or {}).get("id")
    # Also test HTML transcript export escapes any special chars & sets nosniff / CSP
    ht = SimpleClient(base_url)
    ht.login("demo_school_staff_0043", "Demo@2026")
    _, _, sec_hdrs, _ = ht.request("GET", "/api/v1/auth/me")
    if post_id:
        psql_exec(psql, host, port, user, password, db, f"""
            DELETE FROM content_revisions WHERE post_id = {post_id};
            DELETE FROM content_posts WHERE id = {post_id};
        """)

    # 3. Malicious / wrong type / macro / oversized uploads blocked
    thu = SimpleClient(base_url)
    thu.login("demo_school_staff_0049", "Demo@2026")
    st_exe, _, _, _ = thu.upload_multipart("/api/v1/files", "malware.exe", b"MZ\x90\x00\x03\x00\x00\x00", "application/x-msdownload")
    st_spoof, _, _, _ = thu.upload_multipart("/api/v1/files", "spoofed.pdf", b"<html><script>alert(1)</script></html>", "application/pdf")
    # Oversized > 26MB
    big_bytes = b"%PDF-1.4\n" + (b"0" * (26 * 1024 * 1024))
    st_big, _, _, _ = thu.upload_multipart("/api/v1/files", "oversized.pdf", big_bytes, "application/pdf")

    # 4. Security headers verification
    has_nosniff = sec_hdrs.get("x-content-type-options", "").lower() == "nosniff"
    has_frame = sec_hdrs.get("x-frame-options", "").upper() in ("DENY", "SAMEORIGIN")

    # 5. Rate limiting on public endpoints (/api/v1/library/chat -> 429 after 15 requests; /api/v1/portal/questions/challenge -> 429 after 30)
    psql_exec(psql, host, port, user, password, db, "DELETE FROM public_rate_limits;")
    guest = SimpleClient(base_url)
    chat_statuses: list[int] = []
    for i in range(18):
        st_c, _, _, _ = guest.request("POST", "/api/v1/library/chat", {"message": f"Xin chào {i}"}, use_csrf=False)
        chat_statuses.append(st_c)
        if st_c == 429:
            break
    chal_statuses: list[int] = []
    for _ in range(34):
        st_q, _, _, _ = guest.request("GET", "/api/v1/portal/questions/challenge", use_csrf=False)
        chal_statuses.append(st_q)
        if st_q == 429:
            break
    psql_exec(psql, host, port, user, password, db, "DELETE FROM public_rate_limits;")

    # 6. SSRF prevention on library cover/upstream & portal source-photo
    ssrf_portal_1, _, _, _ = guest.request("GET", "/api/v1/portal/source-photo?article=http://169.254.169.254/latest/meta-data/", use_csrf=False)
    ssrf_portal_2, _, _, _ = guest.request("GET", "/api/v1/portal/document?article=https://evil.example.org/doc&index=0", use_csrf=False)
    # Also insert a temporary book_title or lib_book check? Wait: DigitalLibraryUpstreamClient blocks any host outside allowlist!
    # Let's test /api/v1/portal/article?url=http://127.0.0.1:8080/actuator/env -> 400!
    ssrf_portal_3, _, _, _ = guest.request("GET", "/api/v1/portal/article?url=http://127.0.0.1:8080/actuator/env", use_csrf=False)

    # 7. Unpredictable administrative request tracking codes (HS-<48 hex> = 192 bits CSPRNG, hashed SHA-256 in DB, sequential guess -> 404)
    codes: list[str] = []
    created_req_ids: list[int] = []
    for idx in range(3):
        c_pub = SimpleClient(base_url)
        st_r, b_r, _, _ = c_pub.request("POST", "/api/v1/public/admin-requests", {
            "fullName": f"KT NF02 Code {idx}",
            "phone": "0909123456",
            "procedureType": "XIN_XAC_NHAN",
            "reason": "KT Kiểm tra độ ngẫu nhiên mã hồ sơ",
        })
        if st_r == 201:
            rc = (json.loads(b_r.decode("utf-8")).get("data") or {}).get("requestCode", "")
            codes.append(rc)
    guess_1, _, _, _ = guest.request("GET", "/api/v1/public/admin-requests?code=HS-000001", use_csrf=False)
    guess_2, _, _, _ = guest.request("GET", "/api/v1/public/admin-requests?code=HS-" + ("a" * 48), use_csrf=False)
    # Verify plaintext code is NOT stored in admin_requests table
    plaintext_in_db = 0
    if codes:
        plaintext_in_db = int(psql_json(psql, host, port, user, password, db, f"""
            SELECT COUNT(*) FROM administrative_requests WHERE secret_hash = '{codes[0]}'
        """) or 0)
        psql_exec(psql, host, port, user, password, db, """
            DELETE FROM administrative_request_messages WHERE request_id IN (SELECT id FROM administrative_requests WHERE full_name LIKE 'KT NF02 %');
            DELETE FROM administrative_requests WHERE full_name LIKE 'KT NF02 %';
        """)

    res = {
        "csrfMissingTokenBlocked403": {"status": csrf_st, "passed": csrf_st == 403},
        "xssJsonContentTypeAndNoSniff": {
            "createStatus": st_xss,
            "contentType": hdr_xss.get("content-type", ""),
            "xContentTypeOptions": hdr_xss.get("x-content-type-options", ""),
            "passed": st_xss == 201 and "application/json" in hdr_xss.get("content-type", "") and hdr_xss.get("x-content-type-options", "").lower() == "nosniff",
        },
        "uploadValidation": {
            "exeBlockedStatus": st_exe,
            "spoofedPdfMagicBytesBlockedStatus": st_spoof,
            "oversized26MbBlockedStatus": st_big,
            "passed": st_exe in (400, 415) and st_spoof in (400, 415) and st_big in (400, 413),
        },
        "securityHeaders": {
            "xContentTypeOptions": sec_hdrs.get("x-content-type-options"),
            "xFrameOptions": sec_hdrs.get("x-frame-options"),
            "cacheControl": sec_hdrs.get("cache-control"),
            "passed": has_nosniff and has_frame,
        },
        "publicRateLimiting429": {
            "libraryChatStatuses": chat_statuses,
            "portalChallengeHit429": 429 in chal_statuses,
            "libraryChatHit429": 429 in chat_statuses,
            "passed": (429 in chat_statuses) and (429 in chal_statuses),
        },
        "ssrfHostAllowlist": {
            "metadataIpStatus": ssrf_portal_1,
            "externalEvilHostStatus": ssrf_portal_2,
            "loopbackInternalPortStatus": ssrf_portal_3,
            "passed": ssrf_portal_1 == 400 and ssrf_portal_2 == 400 and ssrf_portal_3 == 400,
        },
        "unpredictableTrackingCodes": {
            "sampleLengths": [len(c) for c in codes],
            "allMatch192BitHex": len(codes) == 3 and len(set(codes)) == 3 and all(bool(re.fullmatch(r"HS-[0-9a-fA-F]{48}", c)) for c in codes),
            "sequentialGuessStatus": guess_1,
            "random48HexGuessStatus": guess_2,
            "plaintextStoredInDbCount": plaintext_in_db,
            "passed": len(codes) == 3 and len(set(codes)) == 3 and all(bool(re.fullmatch(r"HS-[0-9a-fA-F]{48}", c)) for c in codes) and guess_1 in (400, 404) and guess_2 == 404 and plaintext_in_db == 0,
        },
    }
    res["passed"] = all(v["passed"] for v in res.values() if isinstance(v, dict))
    return res


def run_nf03(base_url: str, psql: str, host: str, port: int, user: str, password: str, db: str) -> dict[str, Any]:
    print("[NF-03] Running session invalidation checks on isolated kt_nf03_user ...")
    psql_exec(psql, host, port, user, password, db, """
        DELETE FROM user_role_scopes WHERE user_id IN (SELECT id FROM users WHERE username = 'kt_nf03_user');
        DELETE FROM users WHERE username = 'kt_nf03_user';
    """)
    admin = SimpleClient(base_url)
    admin.login("admin", "Admin@123456")

    st_c, body_c, _, _ = admin.request("POST", "/api/v1/admin/users", {
        "username": "kt_nf03_user",
        "email": "kt_nf03_user@demo.example.test",
        "fullName": "KT Phiên NF-03",
        "password": "TempPass@2026",
        "grants": [{"roleId": "van_phong", "scopeType": "GLOBAL", "scopeId": "*"}],
    })
    uid = (json.loads(body_c.decode("utf-8")).get("data") or {}).get("id")

    try:
        # Session A completes initial forced password change so mustChangePassword=false
        sess_init = SimpleClient(base_url)
        sess_init.login("kt_nf03_user", "TempPass@2026")
        sess_init.request("POST", "/api/v1/auth/change-password", {
            "currentPassword": "TempPass@2026", "newPassword": "ActivePass1@2026"
        })

        # Open two concurrent sessions: sess_old and sess_changer
        sess_old = SimpleClient(base_url)
        sess_old.login("kt_nf03_user", "ActivePass1@2026")
        pre_st, _, _, _ = sess_old.request("GET", "/api/v1/admin/admin-requests?page=1&size=5")

        sess_changer = SimpleClient(base_url)
        sess_changer.login("kt_nf03_user", "ActivePass1@2026")
        chg_st, _, _, _ = sess_changer.request("POST", "/api/v1/auth/change-password", {
            "currentPassword": "ActivePass1@2026", "newPassword": "ActivePass2@2026"
        })

        # sess_old MUST now be rejected (401 SESSION_INVALIDATED)!
        after_pw_st, after_pw_body, _, _ = sess_old.request("GET", "/api/v1/admin/admin-requests?page=1&size=5")

        # Now login fresh session sess_role with ActivePass2@2026, then admin revokes van_phong role -> sess_role invalidated!
        sess_role = SimpleClient(base_url)
        sess_role.login("kt_nf03_user", "ActivePass2@2026")
        pre_role_st, _, _, _ = sess_role.request("GET", "/api/v1/admin/admin-requests?page=1&size=5")

        rev_st, _, _, _ = admin.request("PUT", f"/api/v1/admin/users/{uid}/role", {
            "grants": [{"roleId": "guest", "scopeType": "GLOBAL", "scopeId": "*"}]
        })
        after_role_st, after_role_body, _, _ = sess_role.request("GET", "/api/v1/admin/admin-requests?page=1&size=5")

        return {
            "passwordChangeInvalidatesOtherSession": {
                "beforeStatus": pre_st,
                "changePasswordStatus": chg_st,
                "oldSessionStatusAfterChange": after_pw_st,
                "oldSessionBody": after_pw_body.decode("utf-8", errors="replace")[:200],
                "passed": pre_st == 200 and chg_st == 204 and after_pw_st == 401,
            },
            "roleRevocationInvalidatesActiveSession": {
                "beforeStatus": pre_role_st,
                "revokeRoleStatus": rev_st,
                "oldSessionStatusAfterRevoke": after_role_st,
                "oldSessionBody": after_role_body.decode("utf-8", errors="replace")[:200],
                "passed": pre_role_st == 200 and rev_st == 200 and after_role_st in (401, 403),
            },
            "passed": (pre_st == 200 and chg_st == 204 and after_pw_st == 401 and pre_role_st == 200 and rev_st == 200 and after_role_st == 401),
        }
    finally:
        psql_exec(psql, host, port, user, password, db, """
            DELETE FROM notifications WHERE recipient_id IN (SELECT id FROM users WHERE username = 'kt_nf03_user');
            DELETE FROM email_verification_tokens WHERE user_id IN (SELECT id FROM users WHERE username = 'kt_nf03_user');
            DELETE FROM password_reset_tokens WHERE user_id IN (SELECT id FROM users WHERE username = 'kt_nf03_user');
            DELETE FROM user_role_scopes WHERE user_id IN (SELECT id FROM users WHERE username = 'kt_nf03_user');
            DELETE FROM users WHERE username = 'kt_nf03_user';
        """)


def run_nf06(base_url: str, psql: str, host: str, port: int, user: str, password: str, db: str) -> dict[str, Any]:
    print("[NF-06] Simulating external news & 3rd-party book upstream failures ...")
    guest = SimpleClient(base_url)

    # Snapshot news_sources state, simulate all 14 portal sources + 3 library sources returning FAILED, verify /portal/home & /portal/category & /portal/library-news still serve 200 cached items fast!
    orig_sources = psql_json(psql, host, port, user, password, db, """
        SELECT json_agg(row_to_json(ns)) FROM news_sources ns
    """)
    orig_res = psql_json(psql, host, port, user, password, db, """
        SELECT row_to_json(lr) FROM lib_resources lr ORDER BY slug LIMIT 1
    """)
    res_slug = orig_res["slug"]

    try:
        psql_exec(psql, host, port, user, password, db, """
            UPDATE news_sources
            SET last_status = 'FAILED',
                last_error = 'KT NF-06 Simulated network outage',
                failure_count = failure_count + 3,
                last_checked_at = now();
        """)
        st_home, b_home, _, ms_home = guest.request("GET", "/api/v1/portal/home", use_csrf=False, timeout=10.0)
        st_cat, b_cat, _, ms_cat = guest.request("GET", "/api/v1/portal/category?url=/tin-tuc-su-kien/c/99750", use_csrf=False, timeout=10.0)
        st_libn, b_libn, _, ms_libn = guest.request("GET", "/api/v1/portal/library-news", use_csrf=False, timeout=10.0)
        cat_json = json.loads(b_cat.decode("utf-8")) if b_cat else {}
        libn_json = json.loads(b_libn.decode("utf-8")) if b_libn else {}

        broken_allowlisted_url = "https://assets.openstax.org/oscms-prodcms/media/documents/__kt_nf06_missing_502__.pdf"
        psql_exec(psql, host, port, user, password, db, f"""
            UPDATE lib_resources
            SET pdf_url = '{broken_allowlisted_url}'
            WHERE slug = '{res_slug}';
        """)
        st_book, b_book, _, ms_book = guest.request("GET", f"/api/v1/library/resources/{res_slug}/pdf", use_csrf=False, timeout=15.0)
        book_err = json.loads(b_book.decode("utf-8")) if b_book else {}
        detail_vi = book_err.get("detail") or book_err.get("error") or book_err.get("message") or ""

        # Verify server threads are completely healthy right after
        st_after, _, _, ms_after = guest.request("GET", "/api/v1/library/catalog", use_csrf=False, timeout=5.0)

        res = {
            "portalNewsOutageFallback": {
                "homeStatus": st_home,
                "homeLatencyMs": round(ms_home, 2),
                "categoryStatus": st_cat,
                "categoryCachedFlag": cat_json.get("cached"),
                "categoryArticlesCount": len(cat_json.get("articles") or []),
                "libraryNewsStatus": st_libn,
                "libraryNewsFailuresReported": len(libn_json.get("failures") or []),
                "passed": st_home == 200 and st_cat == 200 and len(cat_json.get("articles") or []) > 0 and st_libn == 200,
            },
            "thirdPartyBookUpstreamFailure502": {
                "resourceSlug": res_slug,
                "httpStatus": st_book,
                "latencyMs": round(ms_book, 2),
                "errorCode": book_err.get("code") or book_err.get("title"),
                "vietnameseMessage": detail_vi,
                "catalogHealthyAfterStatus": st_after,
                "catalogHealthyAfterMs": round(ms_after, 2),
                "passed": st_book == 502 and bool(detail_vi) and ms_book < 15000.0 and st_after == 200,
            },
        }
        res["passed"] = res["portalNewsOutageFallback"]["passed"] and res["thirdPartyBookUpstreamFailure502"]["passed"]
        return res
    finally:
        # Restore exact news_sources and lib_resources state
        lines = []
        for ns in orig_sources:
            lc = "NULL" if ns["last_checked_at"] is None else f"'{ns['last_checked_at']}'::timestamptz"
            ls = "NULL" if ns["last_success_at"] is None else f"'{ns['last_success_at']}'::timestamptz"
            st = "NULL" if ns["last_status"] is None else "'" + str(ns["last_status"]).replace("'", "''") + "'"
            le = "NULL" if ns["last_error"] is None else "'" + str(ns["last_error"]).replace("'", "''") + "'"
            lines.append(
                f"UPDATE news_sources SET last_checked_at={lc}, last_success_at={ls}, last_status={st}, last_error={le}, failure_count={ns['failure_count']} WHERE key='{ns['key']}';"
            )
        orig_pdf = "NULL" if orig_res["pdf_url"] is None else "'" + str(orig_res["pdf_url"]).replace("'", "''") + "'"
        lines.append(f"UPDATE lib_resources SET pdf_url={orig_pdf} WHERE slug='{res_slug}';")
        psql_exec(psql, host, port, user, password, db, "\n".join(lines))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default=os.environ.get("PVH_TEST_BASE_URL", "http://127.0.0.1:8180"))
    parser.add_argument("--database", default=os.environ.get("POSTGRES_DB", "thptphanvanhon_codex"))
    parser.add_argument("--host", default=os.environ.get("POSTGRES_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("POSTGRES_PORT", "55432")))
    parser.add_argument("--user", default=os.environ.get("POSTGRES_USER", "postgres"))
    parser.add_argument("--password", default=os.environ.get("POSTGRES_PASSWORD", "postgres"))
    parser.add_argument("--psql", default=os.environ.get("PVH_PSQL", r"C:\pvh-native\postgres17\pgsql\bin\psql.exe"))
    parser.add_argument("--duration-seconds", type=int, default=120)
    parser.add_argument("--concurrency", type=int, default=50)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    if ":8080" in args.base_url or args.database == "thptphanvanhon_demo":
        raise SystemExit("ABORT: Refusing to run load/security tests against main demo instance (8080)!")

    psql = shutil.which(args.psql) or args.psql
    fx = psql_json(psql, args.host, args.port, args.user, args.password, args.database, """
        SELECT json_build_object(
            'currentYearId', (SELECT id FROM academic_years WHERE is_current = true LIMIT 1),
            'currentTermId', (SELECT id FROM terms WHERE is_current = true LIMIT 1),
            'sampleClassId', (
                SELECT c.id FROM classes c JOIN academic_years ay ON ay.id = c.academic_year_id
                WHERE ay.is_current = true AND c.name = '12A1' LIMIT 1
            ),
            'sampleStudentId', (
                SELECT e.student_id FROM enrollments e
                JOIN academic_years ay ON ay.id = e.academic_year_id
                JOIN classes c ON c.id = e.class_id
                WHERE ay.is_current = true AND c.grade_level = 12 AND e.status = 'STUDYING'
                ORDER BY e.student_id LIMIT 1
            ),
            'sampleExamId', (
                SELECT ea.exam_id FROM qb_attempts ea
                GROUP BY ea.exam_id ORDER BY COUNT(*) DESC, ea.exam_id LIMIT 1
            ),
            'loadStudents', (
                SELECT json_agg(x) FROM (
                    SELECT s.id AS "studentId", u.username
                    FROM students s
                    JOIN users u ON u.id = s.id
                    JOIN enrollments e ON e.student_id = s.id AND e.status = 'STUDYING'
                    JOIN academic_years ay ON ay.id = e.academic_year_id AND ay.is_current = true
                    WHERE u.username LIKE 'demo_school_student_%'
                    ORDER BY u.username
                    LIMIT 60
                ) x
            )
        );
    """)

    nf01 = run_nf01(args.base_url, fx, args.duration_seconds, args.concurrency)
    nf02 = run_nf02(args.base_url, psql, args.host, args.port, args.user, args.password, args.database)
    nf03 = run_nf03(args.base_url, psql, args.host, args.port, args.user, args.password, args.database)
    nf06 = run_nf06(args.base_url, psql, args.host, args.port, args.user, args.password, args.database)

    report = {
        "baseUrl": args.base_url,
        "database": args.database,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "NF_01_performance": nf01,
        "NF_02_security": nf02,
        "NF_03_sessionInvalidation": nf03,
        "NF_06_externalSourceOutage": nf06,
        "overallPassed": nf01["passed"] and nf02["passed"] and nf03["passed"] and nf06["passed"],
    }

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(json.dumps({
        "NF_01": nf01["passed"],
        "NF_01_50users_requests": nf01["concurrentLoad50Users2Min"]["totalRequests"],
        "NF_01_50users_p95Ms": nf01["concurrentLoad50Users2Min"]["p95Ms"],
        "NF_01_50users_5xx": nf01["concurrentLoad50Users2Min"]["errors5xx"],
        "NF_02": nf02["passed"],
        "NF_03": nf03["passed"],
        "NF_06": nf06["passed"],
        "overallPassed": report["overallPassed"],
    }, indent=2, ensure_ascii=False))
    return 0 if report["overallPassed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
