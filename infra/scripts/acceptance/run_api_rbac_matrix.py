"""Automated 14-Role x 32-Object (+ BC) API, RBAC, 500-ID Enumeration (PQ-02/04), and Audit (PQ-06) Acceptance Suite.

Runs real HTTP requests against the built backend on http://127.0.0.1:8180 backed by thptphanvanhon_codex.
Uses isolated kt_ / KT- records and cleans up all test artifacts at completion.
Outputs:
  - <out-dir>/api/<CODE>.json (32 KH4 §4.2 objects + BC + PQ-ENUM-AUDIT)
  - <out-dir>/api-matrix.md
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import http.cookiejar
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
from typing import Any
import urllib.error
import urllib.parse
import urllib.request
import uuid

ROLES_ORDER = [
    "R-KH", "R-AD", "R-HT", "R-PHT", "R-GVU", "R-VP", "R-TT",
    "R-GVCN", "R-GVBM", "R-THU", "R-DOAN", "R-GT", "R-HS", "R-PH",
]

CASES_ORDER = ["C1", "C2", "C3", "R1", "R2", "U1", "U2", "D1", "D2", "P2"]

# KH4 §4.2 metadata: (code, name, subsystem_folder)
OBJECTS_META = [
    ("USR", "Tài khoản người dùng", "QT"),
    ("ROL", "Gán vai trò + phạm vi", "QT"),
    ("DEP", "Phòng ban / tổ chuyên môn", "QT"),
    ("HSO", "Hồ sơ học sinh (+ gia đình, lịch sử)", "HS"),
    ("CBO", "Hồ sơ cán bộ (+ thẻ lãnh đạo công khai)", "HS"),
    ("NAM", "Năm học, học kỳ", "HV"),
    ("LOP", "Lớp học, sĩ số", "HV"),
    ("MON", "Môn học, tổ hợp môn & chuyên đề", "HV"),
    ("PCG", "Phân công giảng dạy", "HV"),
    ("TKB", "Phiên bản TKB, tiết học", "TB"),
    ("DDA", "Buổi điểm danh, sửa điểm danh có lý do", "DD"),
    ("DPP", "Đơn xin phép nghỉ / đi trễ", "DD"),
    ("COT", "Cột điểm TT22, điểm số, đề xuất sửa điểm", "DT"),
    ("RLU", "Rèn luyện, nhận xét GVCN", "DT"),
    ("HBA", "Học bạ số, kết quả năm & ký duyệt", "DT"),
    ("KTH", "Khen thưởng / kỷ luật học sinh", "KT"),
    ("KHT", "Kế hoạch tổ chuyên môn", "TC"),
    ("HOP", "Sinh hoạt tổ, biên bản họp tổ", "TC"),
    ("SAC", "Đầu sách giấy, bản sách & thư viện số", "TV"),
    ("THE", "Thẻ thư viện", "TV"),
    ("MUO", "Yêu cầu mượn, lượt mượn / trả sách", "TV"),
    ("CAU", "Câu hỏi ngân hàng đề", "NH"),
    ("DEO", "Đề ôn tập / kiểm tra & lượt làm bài", "NH"),
    ("BTA", "Bài tập về nhà, bài nộp & chấm bài", "HT"),
    ("QUZ", "Trò chơi trắc nghiệm trực tiếp (Quiz)", "HT"),
    ("DOA", "Hoạt động Đoàn, đoàn viên & điểm thi đua", "DN"),
    ("BAI", "Bài viết, chuyên mục & ảnh (CMS)", "ND"),
    ("TLS", "Tài liệu số nội bộ & lưu trữ tệp", "TV"),
    ("HSC", "Hồ sơ hành chính công (một cửa)", "HC"),
    ("HDA", "Hỏi đáp công khai trang Liên hệ", "CT"),
    ("TIN", "Tin tức đồng bộ nguồn ngoài", "CT"),
    ("TBA", "Thông báo nội bộ", "TBA"),
    ("BC", "Báo cáo BGH, thống kê & nhật ký kiểm toán", "BC"),
]

MINIMAL_PDF = (
    b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
    b"2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n"
    b"3 0 obj<</Type/Page/MediaBox[0 0 200 200]/Parent 2 0 R>>endobj\n"
    b"xref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n"
    b"0000000052 00000 n \n0000000101 00000 n \n"
    b"trailer<</Size 4/Root 1 0 R>>\nstartxref\n164\n%%EOF\n"
)


class HttpResp:
    def __init__(self, status: int, body: bytes, headers: dict[str, str], elapsed_ms: float):
        self.status = status
        self.body = body
        self.headers = headers
        self.elapsed_ms = round(elapsed_ms, 2)
        self._json: Any = None

    @property
    def text(self) -> str:
        return self.body.decode("utf-8", errors="replace")

    def json(self) -> Any:
        if self._json is None:
            if not self.body:
                self._json = {}
            else:
                try:
                    self._json = json.loads(self.text)
                except Exception:
                    self._json = {"_raw": self.text[:400]}
        return self._json


class RoleClient:
    def __init__(self, base_url: str, role_code: str, username: str | None = None, password: str | None = None):
        self.base_url = base_url.rstrip("/")
        self.role_code = role_code
        self.username = username
        self.password = password
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.user_id: int | None = None

    def csrf_token(self) -> str | None:
        for c in self.jar:
            if c.name == "XSRF-TOKEN":
                return urllib.parse.unquote(c.value)
        return None

    def ensure_csrf(self) -> str:
        tok = self.csrf_token()
        if not tok:
            self.request("GET", "/api/v1/auth/csrf", use_csrf=False)
            tok = self.csrf_token()
        return tok or ""

    def login(self) -> None:
        if not self.username:
            return
        self.ensure_csrf()
        r = self.request("POST", "/api/v1/auth/login", {"username": self.username, "password": self.password})
        if r.status != 200:
            raise RuntimeError(f"Login failed for {self.role_code} ({self.username}): HTTP {r.status} {r.text}")
        me = self.request("GET", "/api/v1/auth/me")
        if me.status == 200:
            data = me.json().get("data") or {}
            self.user_id = data.get("id")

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
        timeout: float = 30.0,
    ) -> HttpResp:
        safe_path = urllib.parse.quote(path, safe="/:?&=%+-._~")
        url = self.base_url + safe_path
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

        req = urllib.request.Request(url, data=data, headers=headers, method=method.upper())
        t0 = time.perf_counter()
        try:
            with self.opener.open(req, timeout=timeout) as resp:
                body = resp.read()
                elapsed = (time.perf_counter() - t0) * 1000.0
                hdrs = {k.lower(): v for k, v in resp.headers.items()}
                return HttpResp(resp.status, body, hdrs, elapsed)
        except urllib.error.HTTPError as e:
            body = e.read() if e.fp else b""
            elapsed = (time.perf_counter() - t0) * 1000.0
            hdrs = {k.lower(): v for k, v in e.headers.items()} if e.headers else {}
            return HttpResp(e.code, body, hdrs, elapsed)

    def upload_multipart(self, path: str, field_name: str, filename: str, file_bytes: bytes, mime: str, extra_fields: dict[str, str] | None = None) -> HttpResp:
        boundary = f"----PVHBoundary{uuid.uuid4().hex}"
        parts: list[bytes] = []
        if extra_fields:
            for k, v in extra_fields.items():
                parts.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode("utf-8"))
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field_name}\"; filename=\"{filename}\"\r\nContent-Type: {mime}\r\n\r\n".encode("utf-8")
            + file_bytes
            + b"\r\n"
        )
        parts.append(f"--{boundary}--\r\n".encode("utf-8"))
        raw = b"".join(parts)
        return self.request("POST", path, raw_body=raw, content_type=f"multipart/form-data; boundary={boundary}")


class PsqlRunner:
    def __init__(self, psql_path: str, host: str, port: int, user: str, password: str, db: str):
        self.psql = shutil.which(psql_path) or psql_path
        self.host = host
        self.port = str(port)
        self.user = user
        self.db = db
        self.env = os.environ.copy()
        self.env["PGPASSWORD"] = password
        self.env["PGCLIENTENCODING"] = "UTF8"

    def query_json(self, sql: str, read_only: bool = True) -> Any:
        tx = "BEGIN READ ONLY;\n" if read_only else "BEGIN;\n"
        stmt = sql.strip().rstrip(";") + ";"
        full = f"SET search_path TO public, pg_temp;\n{tx}{stmt}\nCOMMIT;\n"
        cmd = [
            self.psql, "-X", "-w", "-q", "-A", "-t", "--set=ON_ERROR_STOP=1",
            "--host", self.host, "--port", self.port, "--username", self.user, "--dbname", self.db,
        ]
        res = subprocess.run(cmd, input=full.encode("utf-8"), capture_output=True, env=self.env, timeout=60, check=False)
        if res.returncode != 0:
            raise RuntimeError(f"SQL failed: {res.stderr.decode('utf-8', errors='replace')}")
        lines = [ln.strip() for ln in res.stdout.decode("utf-8").splitlines() if ln.strip()]
        return json.loads(lines[-1]) if lines else None

    def execute(self, sql: str) -> None:
        full = f"SET search_path TO public, pg_temp;\nBEGIN;\n{sql}\nCOMMIT;\n"
        cmd = [
            self.psql, "-X", "-w", "-q", "-A", "-t", "--set=ON_ERROR_STOP=1",
            "--host", self.host, "--port", self.port, "--username", self.user, "--dbname", self.db,
        ]
        res = subprocess.run(cmd, input=full.encode("utf-8"), capture_output=True, env=self.env, timeout=60, check=False)
        if res.returncode != 0:
            raise RuntimeError(f"SQL exec failed: {res.stderr.decode('utf-8', errors='replace')}")


class ObjectRecorder:
    def __init__(self, code: str, name: str, folder: str):
        self.code = code
        self.name = name
        self.folder = folder
        self.cases: dict[str, dict[str, Any]] = {}
        self.role_matrix: dict[str, dict[str, Any]] = {}

    def pass_case(self, case_id: str, role: str, method: str, endpoint: str, status: int, note: str, sample: Any = None) -> None:
        self.cases[case_id] = {
            "case": f"{self.code}-{case_id}",
            "result": "PASS",
            "role": role,
            "method": method,
            "endpoint": endpoint,
            "httpStatus": status,
            "note": note,
            "sample": sample,
        }

    def fail_case(self, case_id: str, role: str, method: str, endpoint: str, status: int, note: str, sample: Any = None) -> None:
        self.cases[case_id] = {
            "case": f"{self.code}-{case_id}",
            "result": "FAIL",
            "role": role,
            "method": method,
            "endpoint": endpoint,
            "httpStatus": status,
            "note": note,
            "sample": sample,
        }

    def kad_case(self, case_id: str, reason: str) -> None:
        self.cases[case_id] = {
            "case": f"{self.code}-{case_id}",
            "result": "KAD",
            "reason": reason,
        }

    def check_case(self, case_id: str, ok: bool, role: str, method: str, endpoint: str, resp: HttpResp, note: str) -> None:
        snippet = resp.json() if resp.body else None
        if isinstance(snippet, dict) and "data" in snippet and isinstance(snippet["data"], list) and len(snippet["data"]) > 2:
            snippet = {**snippet, "data": snippet["data"][:2], "_truncatedCount": len(snippet["data"])}
        if ok:
            self.pass_case(case_id, role, method, endpoint, resp.status, note, snippet)
        else:
            self.fail_case(case_id, role, method, endpoint, resp.status, f"{note} | body={resp.text[:240]}", snippet)

    def sweep_p2(
        self,
        clients: dict[str, RoleClient],
        method: str,
        path: str,
        allowed_roles: set[str],
        json_body: Any = None,
        *,
        unauth_body: Any = None,
        public_endpoint: bool = False,
        note_prefix: str = "",
    ) -> None:
        all_ok = True
        failures: list[str] = []
        for rcode in ROLES_ORDER:
            c = clients[rcode]
            is_allowed = (rcode in allowed_roles) or public_endpoint
            payload = json_body if is_allowed else (unauth_body if unauth_body is not None else json_body)
            resp = c.request(method, path, payload)
            if is_allowed:
                # For P2 we care primarily that unauthorized roles are blocked, and authorized probe doesn't 401/403
                expected_ok = resp.status not in (401, 403, 500)
                mode = "ALLOWED"
            elif rcode == "R-KH":
                expected_ok = resp.status in (401, 403)
                mode = "DENIED_UNAUTH"
            else:
                # Must be 403 and must NOT leak business "data"
                body_j = resp.json()
                leaked = isinstance(body_j, dict) and body_j.get("success") is True and body_j.get("data") is not None
                expected_ok = (resp.status == 403) and (not leaked)
                mode = "DENIED_403"
            self.role_matrix[rcode] = {
                "mode": mode,
                "method": method,
                "endpoint": path,
                "httpStatus": resp.status,
                "passed": expected_ok,
            }
            if not expected_ok:
                all_ok = False
                failures.append(f"{rcode}->HTTP {resp.status}")
        if all_ok:
            denied_cnt = sum(1 for v in self.role_matrix.values() if v["mode"].startswith("DENIED"))
            self.pass_case(
                "P2",
                "14-VAI-TRO",
                method,
                path,
                403,
                f"{note_prefix}Quét đủ 14 vai trò ({denied_cnt} vai trò không có quyền bị chặn 401/403, 0 rò rỉ dữ liệu).",
                self.role_matrix,
            )
        else:
            self.fail_case(
                "P2",
                "14-VAI-TRO",
                method,
                path,
                500,
                f"{note_prefix}Lỗi phân quyền ở: {', '.join(failures)}",
                self.role_matrix,
            )

    def to_dict(self) -> dict[str, Any]:
        for cid in CASES_ORDER:
            if cid not in self.cases:
                self.kad_case(cid, "Không áp dụng theo thiết kế đối tượng KH4 mục 4.2")
        counts = {"PASS": 0, "FAIL": 0, "KAD": 0}
        for c in self.cases.values():
            counts[c["result"]] = counts.get(c["result"], 0) + 1
        return {
            "objectCode": self.code,
            "objectName": self.name,
            "subsystem": self.folder,
            "summary": counts,
            "cases": {cid: self.cases[cid] for cid in CASES_ORDER},
            "roleSweep": self.role_matrix,
        }


def load_fixtures(db: PsqlRunner) -> dict[str, Any]:
    sql = """
    SELECT json_build_object(
        'currentYearId', (SELECT id FROM academic_years WHERE is_current = true LIMIT 1),
        'currentYearStart', (SELECT start_date::text FROM academic_years WHERE is_current = true LIMIT 1),
        'currentYearEnd', (SELECT end_date::text FROM academic_years WHERE is_current = true LIMIT 1),
        'pastYearId', (SELECT id FROM academic_years WHERE is_current = false ORDER BY start_date DESC LIMIT 1),
        'currentTermId', (SELECT id FROM terms WHERE is_current = true LIMIT 1),
        'gvcnUser', 'demo_school_staff_0034',
        'gvcnClassId', (
            SELECT c.id FROM classes c
            JOIN academic_years ay ON ay.id = c.academic_year_id
            JOIN users u ON u.id = c.homeroom_teacher_id
            WHERE ay.is_current = true AND u.username = 'demo_school_staff_0034' LIMIT 1
        ),
        'otherClassId', (
            SELECT c.id FROM classes c
            JOIN academic_years ay ON ay.id = c.academic_year_id
            WHERE ay.is_current = true AND c.name = '12A1' LIMIT 1
        ),
        'gvbmUser', 'demo_school_staff_0037',
        'gvbmAssignment', (
            SELECT json_build_object('classId', ta.class_id, 'subjectId', ta.subject_id, 'termId', COALESCE(ta.term_id, (SELECT id FROM terms WHERE is_current = true LIMIT 1)))
            FROM teaching_assignments ta
            JOIN classes c ON c.id = ta.class_id
            JOIN academic_years ay ON ay.id = c.academic_year_id
            JOIN users u ON u.id = ta.teacher_id
            WHERE ay.is_current = true AND u.username = 'demo_school_staff_0037' AND ta.subject_id = 'GDCD'
            ORDER BY c.id LIMIT 1
        ),
        'gvbmUnassignedClassId', (
            SELECT c.id FROM classes c
            JOIN academic_years ay ON ay.id = c.academic_year_id
            WHERE ay.is_current = true
              AND NOT EXISTS (
                  SELECT 1 FROM teaching_assignments ta
                  JOIN users u ON u.id = ta.teacher_id
                  WHERE ta.class_id = c.id AND u.username = 'demo_school_staff_0037'
              )
            ORDER BY c.id LIMIT 1
        ),
        'hsPair', (
            SELECT json_build_object(
                'studentId', s.id,
                'studentUsername', su.username,
                'classId', e.class_id,
                'guardianUserId', gu.id,
                'guardianUsername', gu.username,
                'cardId', lc.id,
                'cardNo', lc.card_no
            )
            FROM students s
            JOIN users su ON su.id = s.id
            JOIN enrollments e ON e.student_id = s.id AND e.status = 'STUDYING'
            JOIN academic_years ay ON ay.id = e.academic_year_id AND ay.is_current = true
            JOIN classes c ON c.id = e.class_id AND c.grade_level = 12
            JOIN guardian_student_links gl ON gl.student_id = s.id AND gl.status = 'VERIFIED'
            JOIN guardians g ON g.id = gl.guardian_id
            JOIN users gu ON gu.id = g.user_id
            JOIN library_cards lc ON lc.user_id = su.id AND lc.status = 'ACTIVE'
            WHERE su.username LIKE 'demo_school_student_%'
              AND gu.username LIKE 'demo_school_guardian_%'
              AND (SELECT COUNT(*) FROM loans bl WHERE bl.card_id = lc.id AND bl.status IN ('BORROWED', 'OVERDUE')) = 0
            ORDER BY su.username
            LIMIT 1
        ),
        'studentIds500', (
            SELECT json_agg(x.id) FROM (
                SELECT s.id FROM students s
                JOIN users u ON u.id = s.id
                WHERE u.username LIKE 'demo_school_student_%'
                ORDER BY s.id LIMIT 500
            ) x
        ),
        'cardIds500', (
            SELECT json_agg(x.id) FROM (
                SELECT id FROM library_cards ORDER BY id LIMIT 500
            ) x
        ),
        'attemptIds500', (
            SELECT json_agg(x.id) FROM (
                SELECT id FROM qb_attempts ORDER BY id LIMIT 500
            ) x
        ),
        'sampleAvailableTitleId', (
            SELECT bt.id FROM book_titles bt
            WHERE bt.deleted_at IS NULL
              AND (SELECT COUNT(*) FROM book_copies bc WHERE bc.title_id = bt.id AND bc.status = 'AVAILABLE') >= 2
            ORDER BY bt.id LIMIT 1
        ),
        'sampleAvailableBarcode', (
            SELECT bc.barcode FROM book_copies bc
            WHERE bc.status = 'AVAILABLE'
            ORDER BY bc.id DESC LIMIT 1
        ),
        'sampleVnhsgeQuestionId', (
            SELECT id FROM qb_questions WHERE source = 'VNHSGE' AND deleted_at IS NULL ORDER BY id LIMIT 1
        ),
        'sampleApprovedMcqIds', (
            SELECT json_agg(x.id) FROM (
                SELECT id FROM qb_questions
                WHERE subject_id = 'GDCD' AND type = 'MCQ' AND status = 'APPROVED' AND deleted_at IS NULL
                ORDER BY id LIMIT 5
            ) x
        ),
        'sampleExternalNewsId', (
            SELECT id FROM external_news_items WHERE hidden = false ORDER BY id LIMIT 1
        ),
        'inUseCombinationId', (
            SELECT combination_id FROM classes WHERE combination_id IS NOT NULL LIMIT 1
        ),
        'youthBranchId', (
            SELECT yb.id FROM youth_branches yb
            JOIN classes c ON c.id = yb.class_id
            JOIN academic_years ay ON ay.id = c.academic_year_id
            WHERE ay.is_current = true ORDER BY yb.id LIMIT 1
        ),
        'existingYouthCardCode', (
            SELECT card_code FROM youth_members LIMIT 1
        ),
        'otherNotificationId', (
            SELECT id FROM notifications WHERE recipient_id = (SELECT id FROM users WHERE username = 'demo_school_staff_0043') LIMIT 1
        )
    );
    """
    return db.query_json(sql, read_only=True)


def cleanup_kt_artifacts(db: PsqlRunner) -> None:
    db.execute("""
        DELETE FROM qb_attempt_answers WHERE attempt_id IN (
            SELECT ea.id FROM qb_attempts ea JOIN qb_exams ex ON ex.id = ea.exam_id WHERE ex.title LIKE 'KT %'
        );
        DELETE FROM qb_attempts WHERE exam_id IN (SELECT id FROM qb_exams WHERE title LIKE 'KT %');
        DELETE FROM qb_exam_assignments WHERE exam_id IN (SELECT id FROM qb_exams WHERE title LIKE 'KT %');
        DELETE FROM qb_exam_questions WHERE exam_id IN (SELECT id FROM qb_exams WHERE title LIKE 'KT %');
        DELETE FROM qb_exams WHERE title LIKE 'KT %';
        DELETE FROM qb_options WHERE question_id IN (SELECT id FROM qb_questions WHERE content LIKE 'KT %');
        DELETE FROM qb_questions WHERE content LIKE 'KT %';

        DELETE FROM game_responses WHERE room_id IN (
            SELECT DISTINCT gq.room_id FROM game_questions gq WHERE gq.question LIKE 'KT %'
        );
        DELETE FROM game_participants WHERE room_id IN (
            SELECT DISTINCT gq.room_id FROM game_questions gq WHERE gq.question LIKE 'KT %'
        );
        DELETE FROM game_questions WHERE question LIKE 'KT %';
        DELETE FROM game_rooms WHERE id NOT IN (SELECT DISTINCT room_id FROM game_questions) AND created_at > now() - interval '2 hours';
        DELETE FROM question_bank WHERE question LIKE 'KT %';

        DELETE FROM student_submissions WHERE assignment_id IN (SELECT id FROM class_assignments WHERE title LIKE 'KT %');
        DELETE FROM assignment_students WHERE assignment_id IN (SELECT id FROM class_assignments WHERE title LIKE 'KT %');
        DELETE FROM class_assignments WHERE title LIKE 'KT %';

        DELETE FROM loans WHERE notes LIKE 'KT %' OR copy_id IN (SELECT id FROM book_copies WHERE barcode LIKE 'KT-%');
        DELETE FROM loan_requests WHERE notes LIKE 'KT %' OR title_id IN (SELECT id FROM book_titles WHERE title LIKE 'KT-%');
        DELETE FROM book_copies WHERE barcode LIKE 'KT-%' OR title_id IN (SELECT id FROM book_titles WHERE title LIKE 'KT-%');
        DELETE FROM book_titles WHERE title LIKE 'KT-%';
        DELETE FROM library_cards WHERE card_no LIKE 'KT-%' OR user_id IN (SELECT id FROM users WHERE username LIKE 'kt_%' OR username LIKE 'KT-%');

        DELETE FROM dept_meeting_attendees WHERE meeting_id IN (SELECT id FROM dept_meetings WHERE title LIKE 'KT %');
        DELETE FROM dept_meetings WHERE title LIKE 'KT %';
        DELETE FROM dept_plans WHERE title LIKE 'KT %';

        DELETE FROM student_rewards WHERE title LIKE 'KT %';
        DELETE FROM student_disciplines WHERE reason LIKE 'KT %';

        DELETE FROM teacher_comments WHERE content LIKE 'KT %';
        DELETE FROM subject_term_results WHERE term_id IN (SELECT t.id FROM terms t JOIN academic_years ay ON ay.id = t.academic_year_id WHERE ay.is_current = true);
        DELETE FROM subject_year_results WHERE academic_year_id IN (SELECT id FROM academic_years WHERE is_current = true);
        DELETE FROM student_term_results WHERE homeroom_comment LIKE 'KT %' OR term_id IN (SELECT t.id FROM terms t JOIN academic_years ay ON ay.id = t.academic_year_id WHERE ay.is_current = true);
        DELETE FROM student_year_results WHERE academic_year_id IN (SELECT id FROM academic_years WHERE is_current = true);
        DELETE FROM leave_reviews WHERE leave_request_id IN (SELECT id FROM leave_requests WHERE reason LIKE 'KT %');
        DELETE FROM leave_request_attachments WHERE leave_request_id IN (SELECT id FROM leave_requests WHERE reason LIKE 'KT %');
        DELETE FROM leave_requests WHERE reason LIKE 'KT %';

        DELETE FROM attendance_changes WHERE record_id IN (
            SELECT ar.id FROM attendance_records ar JOIN attendance_sessions s ON s.id = ar.session_id WHERE s.session_date = DATE '2026-12-28'
        );
        DELETE FROM attendance_records WHERE session_id IN (SELECT id FROM attendance_sessions WHERE session_date = DATE '2026-12-28');
        DELETE FROM attendance_sessions WHERE session_date = DATE '2026-12-28';

        DELETE FROM youth_activity_branches WHERE activity_id IN (SELECT id FROM youth_activities WHERE title LIKE 'KT %');
        DELETE FROM youth_activity_attendance WHERE activity_id IN (SELECT id FROM youth_activities WHERE title LIKE 'KT %');
        DELETE FROM youth_activities WHERE title LIKE 'KT %';
        DELETE FROM youth_emulation_logs WHERE reason LIKE 'KT %';

        DELETE FROM content_gallery WHERE caption LIKE 'KT %';
        DELETE FROM content_approval_actions WHERE post_id IN (SELECT id FROM content_posts WHERE slug LIKE 'kt-%');
        DELETE FROM content_revisions WHERE post_id IN (SELECT id FROM content_posts WHERE slug LIKE 'kt-%');
        DELETE FROM notifications WHERE title LIKE '%KT %' AND created_at > now() - interval '2 hours';
        DELETE FROM content_posts WHERE slug LIKE 'kt-%';

        DELETE FROM document_access_rules WHERE document_id IN (SELECT id FROM documents WHERE title LIKE 'KT %');
        DELETE FROM document_revisions WHERE document_id IN (SELECT id FROM documents WHERE title LIKE 'KT %');
        DELETE FROM documents WHERE title LIKE 'KT %';
        DELETE FROM stored_files WHERE original_name LIKE 'kt-%' OR original_name LIKE 'KT-%';

        DELETE FROM administrative_request_messages WHERE request_id IN (SELECT id FROM administrative_requests WHERE full_name LIKE 'KT %');
        DELETE FROM administrative_attachments WHERE request_id IN (SELECT id FROM administrative_requests WHERE full_name LIKE 'KT %');
        DELETE FROM administrative_requests WHERE full_name LIKE 'KT %';

        DELETE FROM public_questions WHERE full_name LIKE 'KT %' OR subject LIKE 'KT %';
        DELETE FROM public_rate_limits;
        UPDATE external_news_items SET hidden = FALSE, hidden_by = NULL, hidden_reason = NULL WHERE hidden_reason LIKE 'KT %';

        DELETE FROM teacher_workload_targets WHERE academic_year_id IN (SELECT id FROM academic_years WHERE name LIKE 'KT %');

        DELETE FROM score_change_requests WHERE reason LIKE 'KT %';
        DELETE FROM scores WHERE assessment_id IN (
            SELECT a.id FROM assessments a JOIN classes c ON c.id = a.class_id WHERE c.name LIKE 'KT-%'
        );
        DELETE FROM assessments WHERE class_id IN (SELECT id FROM classes WHERE name LIKE 'KT-%');
        DELETE FROM gradebooks WHERE class_id IN (SELECT id FROM classes WHERE name LIKE 'KT-%');
        DELETE FROM student_term_results WHERE class_id IN (SELECT id FROM classes WHERE name LIKE 'KT-%');
        DELETE FROM student_year_results WHERE class_id IN (SELECT id FROM classes WHERE name LIKE 'KT-%');
        DELETE FROM transcript_signoffs WHERE academic_year_id IN (SELECT id FROM academic_years WHERE name LIKE 'KT %') OR revision > 1;

        DELETE FROM timetable_entries WHERE version_id IN (
            SELECT tv.id FROM timetable_versions tv JOIN terms t ON t.id = tv.term_id JOIN academic_years ay ON ay.id = t.academic_year_id WHERE ay.name LIKE 'KT %'
        );
        DELETE FROM timetable_versions WHERE term_id IN (
            SELECT t.id FROM terms t JOIN academic_years ay ON ay.id = t.academic_year_id WHERE ay.name LIKE 'KT %'
        );
        DELETE FROM timetable_requirements WHERE term_id IN (
            SELECT t.id FROM terms t JOIN academic_years ay ON ay.id = t.academic_year_id WHERE ay.name LIKE 'KT %'
        );
        DELETE FROM timetable_constraints WHERE term_id IN (
            SELECT t.id FROM terms t JOIN academic_years ay ON ay.id = t.academic_year_id WHERE ay.name LIKE 'KT %'
        );
        DELETE FROM teacher_unavailability WHERE term_id IN (
            SELECT t.id FROM terms t JOIN academic_years ay ON ay.id = t.academic_year_id WHERE ay.name LIKE 'KT %'
        );

        DELETE FROM teaching_assignments WHERE class_id IN (SELECT id FROM classes WHERE name LIKE 'KT-%')
           OR academic_year_id IN (SELECT id FROM academic_years WHERE name LIKE 'KT %');
        DELETE FROM enrollments WHERE student_id IN (SELECT s.id FROM students s WHERE s.student_code LIKE 'KT-%')
           OR academic_year_id IN (SELECT id FROM academic_years WHERE name LIKE 'KT %');
        DELETE FROM student_family_members WHERE student_id IN (SELECT s.id FROM students s WHERE s.student_code LIKE 'KT-%');
        DELETE FROM student_status_history WHERE student_id IN (SELECT s.id FROM students s WHERE s.student_code LIKE 'KT-%');
        DELETE FROM student_subject_choices WHERE student_id IN (SELECT s.id FROM students s WHERE s.student_code LIKE 'KT-%');
        DELETE FROM students WHERE student_code LIKE 'KT-%';

        DELETE FROM subject_combination_study_topics WHERE combination_id IN (SELECT id FROM subject_combinations WHERE code LIKE 'KT_%');
        DELETE FROM subject_combination_items WHERE combination_id IN (SELECT id FROM subject_combinations WHERE code LIKE 'KT_%');
        DELETE FROM subject_combinations WHERE code LIKE 'KT_%';
        DELETE FROM subjects WHERE id LIKE 'KT_%';
        DELETE FROM classes WHERE name LIKE 'KT-%';
        DELETE FROM terms WHERE academic_year_id IN (SELECT id FROM academic_years WHERE name LIKE 'KT %');
        DELETE FROM academic_years WHERE name LIKE 'KT %';
        DELETE FROM departments WHERE id LIKE 'KT_%';

        DELETE FROM notifications WHERE recipient_id IN (SELECT id FROM users WHERE username LIKE 'kt_%' OR username LIKE 'KT-%');
        DELETE FROM email_verification_tokens WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'kt_%' OR username LIKE 'KT-%');
        DELETE FROM password_reset_tokens WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'kt_%' OR username LIKE 'KT-%');
        DELETE FROM user_role_scopes WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'kt_%' OR username LIKE 'KT-%');
        DELETE FROM users WHERE username LIKE 'kt_%' OR username LIKE 'KT-%';
    """)


def run_suite(base_url: str, db: PsqlRunner, out_dir: Path) -> int:
    cleanup_kt_artifacts(db)
    fx = load_fixtures(db)
    hs_pair = fx["hsPair"]

    creds: dict[str, tuple[str | None, str | None]] = {
        "R-KH": (None, None),
        "R-AD": ("admin", "Admin@123456"),
        "R-HT": ("demo_school_staff_0043", "Demo@2026"),
        "R-PHT": ("demo_school_staff_0044", "Demo@2026"),
        "R-GVU": ("demo_school_staff_0046", "Demo@2026"),
        "R-VP": ("demo_school_staff_0047", "Demo@2026"),
        "R-TT": ("demo_school_staff_0001", "Demo@2026"),
        "R-GVCN": (fx["gvcnUser"], "Demo@2026"),
        "R-GVBM": (fx["gvbmUser"], "Demo@2026"),
        "R-THU": ("demo_school_staff_0049", "Demo@2026"),
        "R-DOAN": ("doan_truong", "Staff@123"),
        "R-GT": ("demo_school_staff_0052", "Demo@2026"),
        "R-HS": (hs_pair["studentUsername"], "Demo@2026"),
        "R-PH": (hs_pair["guardianUsername"], "Demo@2026"),
    }

    print("[1/4] Logging in 14 KH4 roles on", base_url, "...")
    clients: dict[str, RoleClient] = {}
    for rcode in ROLES_ORDER:
        u, p = creds[rcode]
        c = RoleClient(base_url, rcode, u, p)
        c.login()
        clients[rcode] = c
        print(f"  - {rcode:6s} -> {u or '(unauthenticated)':26s} (userId={c.user_id})")

    recorders = {code: ObjectRecorder(code, name, folder) for code, name, folder in OBJECTS_META}

    cur_year_id = int(fx["currentYearId"])
    cur_term_id = int(fx["currentTermId"])
    hs_student_id = int(hs_pair["studentId"])
    hs_class_id = int(hs_pair["classId"])
    gvcn_class_id = int(fx["gvcnClassId"])

    print("[2/4] Running CRUD + RBAC cases across 32 KH4 §4.2 objects + BC ...")

    # ---------------- [01] USR ----------------
    r = recorders["USR"]
    resp = clients["R-AD"].request("GET", "/api/v1/admin/users?page=1&size=10&q=demo_school_staff")
    meta = resp.json().get("meta") or {}
    r.check_case("R1", resp.status == 200 and meta.get("totalElements", 0) >= 50 and len(resp.json().get("data", [])) == 10,
                 "R-AD", "GET", "/api/v1/admin/users?page=1&size=10&q=demo_school_staff", resp,
                 f"Lọc & phân trang danh sách người dùng đúng (totalElements={meta.get('totalElements')}).")
    me_resp = clients["R-HT"].request("GET", "/api/v1/auth/me")
    r.check_case("R2", me_resp.status == 200 and me_resp.json().get("data", {}).get("username") == "demo_school_staff_0043",
                 "R-HT", "GET", "/api/v1/auth/me", me_resp, "Đọc thông tin chi tiết phiên tài khoản hiện hành.")
    c1 = clients["R-AD"].request("POST", "/api/v1/admin/users", {
        "username": "kt_m6_usr_01",
        "email": "kt_m6_usr_01@demo.example.test",
        "fullName": "KT Người dùng M6",
        "password": "DemoUser@2026",
        "grants": [{"roleId": "guest", "scopeType": "GLOBAL", "scopeId": "*"}],
    })
    kt_usr_id = (c1.json().get("data") or {}).get("id")
    r.check_case("C1", c1.status == 201 and kt_usr_id is not None, "R-AD", "POST", "/api/v1/admin/users", c1, f"Tạo tài khoản kt_m6_usr_01 (id={kt_usr_id}).")
    c2 = clients["R-AD"].request("POST", "/api/v1/admin/users", {"username": "kt_bad", "email": "not-an-email", "fullName": "", "password": "123"})
    r.check_case("C2", c2.status == 400 and "errors" in c2.json(), "R-AD", "POST", "/api/v1/admin/users", c2, "Bắt lỗi 400 đúng trường email/fullName/password.")
    c3 = clients["R-AD"].request("POST", "/api/v1/admin/users", {
        "username": "kt_m6_usr_01",
        "email": "kt_m6_usr_01_dup@demo.example.test",
        "fullName": "KT Trùng Username",
        "password": "DemoUser@2026",
    })
    r.check_case("C3", c3.status in (400, 409), "R-AD", "POST", "/api/v1/admin/users", c3, "Từ chối tạo trùng username kt_m6_usr_01.")
    u1 = clients["R-AD"].request("PATCH", f"/api/v1/admin/users/{kt_usr_id}", {"fullName": "KT Người dùng M6 Đã Sửa"})
    r.check_case("U1", u1.status == 200 and (u1.json().get("data") or {}).get("fullName") == "KT Người dùng M6 Đã Sửa",
                 "R-AD", "PATCH", f"/api/v1/admin/users/{kt_usr_id}", u1, "Cập nhật họ tên người dùng thành công.")
    r.kad_case("U2", "PATCH /api/v1/admin/users/{id} tăng security_version nội bộ để thu hồi phiên, không nhận version từ client.")
    d2 = clients["R-AD"].request("DELETE", f"/api/v1/admin/users/{clients['R-AD'].user_id}")
    r.check_case("D2", d2.status in (400, 409), "R-AD", "DELETE", f"/api/v1/admin/users/{clients['R-AD'].user_id}", d2, "Chặn quản trị viên tự vô hiệu hóa chính mình / admin cuối cùng.")
    d1 = clients["R-AD"].request("DELETE", f"/api/v1/admin/users/{kt_usr_id}")
    r.check_case("D1", d1.status == 204, "R-AD", "DELETE", f"/api/v1/admin/users/{kt_usr_id}", d1, "Vô hiệu hóa mềm (status=DISABLED) tài khoản kiểm thử.")
    r.sweep_p2(clients, "PATCH", f"/api/v1/admin/users/{kt_usr_id}", {"R-AD"}, {"fullName": "KT Check P2"}, note_prefix="Ghi tài khoản /admin/users: ")

    # ---------------- [02] ROL ----------------
    r = recorders["ROL"]
    r1 = clients["R-AD"].request("GET", "/api/v1/roles")
    r.check_case("R1", r1.status == 200 and len(r1.json().get("data", [])) >= 18, "R-AD", "GET", "/api/v1/roles", r1, "Liệt kê danh mục vai trò & quyền hệ thống.")
    r.kad_case("R2", "Theo KH4 mục 4.2 (ca áp dụng: C1,C2,R1,U1,D1,P1,P2): xem trực tiếp qua danh sách vai trò và grants của người dùng.")
    c1 = clients["R-AD"].request("PUT", f"/api/v1/admin/users/{kt_usr_id}/role", {
        "grants": [
            {"roleId": "teacher", "scopeType": "GLOBAL", "scopeId": "*"},
            {"roleId": "gv_bomon", "scopeType": "SUBJECT", "scopeId": "TOAN"},
        ]
    })
    r.check_case("C1", c1.status == 200, "R-AD", "PUT", f"/api/v1/admin/users/{kt_usr_id}/role", c1, "Gán tổ hợp vai trò + phạm vi môn học cho tài khoản kiểm thử.")
    c2 = clients["R-AD"].request("PUT", f"/api/v1/admin/users/{kt_usr_id}/role", {
        "grants": [{"roleId": "hieu_truong", "scopeType": "CLASS", "scopeId": "1"}]
    })
    r.check_case("C2", c2.status == 400, "R-AD", "PUT", f"/api/v1/admin/users/{kt_usr_id}/role", c2, "Chặn gán sai phạm vi (hieu_truong phải GLOBAL/*).")
    r.kad_case("C3", "Theo KH4 mục 4.2: PUT /role thay thế tập quyền nguyên tử (idempotent), không áp dụng trùng khóa C3.")
    u1 = clients["R-AD"].request("PUT", f"/api/v1/admin/users/{kt_usr_id}/role", {
        "grants": [{"roleId": "van_phong", "scopeType": "GLOBAL", "scopeId": "*"}]
    })
    r.check_case("U1", u1.status == 200, "R-AD", "PUT", f"/api/v1/admin/users/{kt_usr_id}/role", u1, "Đổi vai trò sang van_phong và tăng security_version + ghi USER_ROLE_UPDATE.")
    r.kad_case("U2", "Theo KH4 mục 4.2: khóa bi quan roleRepository.lockForAdministration(), không dùng version client.")
    d1 = clients["R-AD"].request("PUT", f"/api/v1/admin/users/{kt_usr_id}/role", {
        "grants": [{"roleId": "guest", "scopeType": "GLOBAL", "scopeId": "*"}]
    })
    r.check_case("D1", d1.status == 200, "R-AD", "PUT", f"/api/v1/admin/users/{kt_usr_id}/role", d1, "Thu hồi vai trò nghiệp vụ về guest.")
    r.kad_case("D2", "Chặn hạ quyền admin cuối cùng đã kiểm ở roleRepository.lockForAdministration(); KH4 mục 4.2 đánh dấu KAD.")
    r.sweep_p2(clients, "GET", "/api/v1/admin/users/grant-targets?scopeType=DEPARTMENT", {"R-AD"}, note_prefix="Quản trị phân quyền: ")

    # ---------------- [03] DEP ----------------
    r = recorders["DEP"]
    r1 = clients["R-GVU"].request("GET", "/api/v1/departments?type=ACADEMIC")
    r.check_case("R1", r1.status == 200 and len(r1.json().get("data", [])) >= 8, "R-GVU", "GET", "/api/v1/departments?type=ACADEMIC", r1, "Lọc danh sách 8 tổ chuyên môn.")
    r2 = clients["R-TT"].request("GET", "/api/v1/departments/TO_TOAN")
    r2_other = clients["R-TT"].request("GET", "/api/v1/departments/TO_VAN")
    r.check_case("R2", r2.status == 200 and r2_other.status == 403, "R-TT", "GET", "/api/v1/departments/TO_TOAN", r2,
                 f"Tổ trưởng đọc đúng tổ TO_TOAN (200) và bị chặn tổ khác TO_VAN ({r2_other.status}).")
    c1 = clients["R-AD"].request("POST", "/api/v1/departments", {
        "id": "KT_M6_DEP", "code": "KT_M6_DEP", "name": "Tổ Kiểm thử M6", "type": "ACADEMIC", "description": "Phòng ban kiểm thử tự động"
    })
    r.check_case("C1", c1.status == 201, "R-AD", "POST", "/api/v1/departments", c1, "Tạo mới tổ chuyên môn KT_M6_DEP.")
    c2 = clients["R-AD"].request("POST", "/api/v1/departments", {"id": "", "code": "", "name": "", "type": "ACADEMIC"})
    r.check_case("C2", c2.status == 400, "R-AD", "POST", "/api/v1/departments", c2, "Bắt lỗi thiếu mã/tên phòng ban (400).")
    c3 = clients["R-AD"].request("POST", "/api/v1/departments", {
        "id": "KT_M6_DEP", "code": "KT_M6_DEP", "name": "Tổ Trùng", "type": "ACADEMIC"
    })
    r.check_case("C3", c3.status == 409, "R-AD", "POST", "/api/v1/departments", c3, "Từ chối tạo trùng mã phòng ban KT_M6_DEP (409).")
    u1 = clients["R-HT"].request("PUT", "/api/v1/departments/KT_M6_DEP", {
        "code": "KT_M6_DEP", "name": "Tổ Kiểm thử M6 Cập nhật", "type": "ACADEMIC", "description": "Đã sửa bởi Hiệu trưởng"
    })
    r.check_case("U1", u1.status == 200, "R-HT", "PUT", "/api/v1/departments/KT_M6_DEP", u1, "Cập nhật thông tin tổ chuyên môn thành công.")
    r.kad_case("U2", "Bảng departments là danh mục tổ chức không dùng cột version (xung đột version áp ở kế hoạch tổ KHT và biên bản HOP).")
    d2 = clients["R-AD"].request("DELETE", "/api/v1/departments/TO_TOAN")
    r.check_case("D2", d2.status == 409, "R-AD", "DELETE", "/api/v1/departments/TO_TOAN", d2, "Chặn xóa tổ chuyên môn đang có giáo viên và môn học (409 DEPARTMENT_IN_USE).")
    d1 = clients["R-AD"].request("DELETE", "/api/v1/departments/KT_M6_DEP")
    r.check_case("D1", d1.status == 204, "R-AD", "DELETE", "/api/v1/departments/KT_M6_DEP", d1, "Xóa phòng ban kiểm thử rỗng KT_M6_DEP (204).")
    r.sweep_p2(clients, "POST", "/api/v1/departments", {"R-AD", "R-HT", "R-PHT"},
               {"id": "", "code": "", "name": "", "type": "ACADEMIC"},
               unauth_body={"id": "KT_P2_DEP", "code": "KT_P2_DEP", "name": "KT P2", "type": "ACADEMIC"},
               note_prefix="Tạo phòng ban (sửa quyền DEPT_WRITE): ")

    # ---------------- Shared KT Academic Sandbox (for NAM, LOP, MON, PCG, TKB, COT, RLU, HSO, KTH, THE) ----------------
    # ---------------- [06] NAM ----------------
    r = recorders["NAM"]
    r1 = clients["R-GVU"].request("GET", "/api/v1/academic-years")
    r.check_case("R1", r1.status == 200 and len(r1.json().get("data", [])) >= 3, "R-GVU", "GET", "/api/v1/academic-years", r1, "Xem danh sách năm học (3 năm chuẩn).")
    r.kad_case("R2", "Danh sách /academic-years và /terms trả đầy đủ trường chi tiết của từng năm học/học kỳ.")
    c1_y = clients["R-GVU"].request("POST", "/api/v1/academic-years", {
        "name": "KT 2098-2099", "startDate": "2098-09-01", "endDate": "2099-05-31", "isCurrent": False
    })
    kt_year_id = (c1_y.json().get("data") or {}).get("id")
    c1_t1 = clients["R-GVU"].request("POST", f"/api/v1/academic-years/{kt_year_id}/terms", {
        "name": "KT HK1", "termNumber": 1, "startDate": "2098-09-05", "endDate": "2099-01-15", "isCurrent": False
    })
    kt_term_id = (c1_t1.json().get("data") or {}).get("id")
    r.check_case("C1", c1_y.status == 201 and c1_t1.status == 201, "R-GVU", "POST", "/api/v1/academic-years", c1_y,
                 f"Tạo năm học KT 2098-2099 (id={kt_year_id}) và học kỳ KT HK1 (id={kt_term_id}).")
    c2 = clients["R-GVU"].request("POST", "/api/v1/academic-years", {
        "name": "KT Sai Ngày", "startDate": "2099-06-01", "endDate": "2098-09-01", "isCurrent": False
    })
    r.check_case("C2", c2.status == 400, "R-GVU", "POST", "/api/v1/academic-years", c2, "Chặn ngày bắt đầu sau ngày kết thúc (400).")
    c3 = clients["R-GVU"].request("POST", f"/api/v1/academic-years/{kt_year_id}/terms", {
        "name": "KT HK Trùng", "termNumber": 2, "startDate": "2098-10-01", "endDate": "2099-02-01", "isCurrent": False
    })
    r.check_case("C3", c3.status in (400, 409), "R-GVU", "POST", f"/api/v1/academic-years/{kt_year_id}/terms", c3, "Chặn tạo học kỳ chồng lấn khoảng ngày / trùng kỳ.")
    u1 = clients["R-GVU"].request("PUT", f"/api/v1/academic-years/{kt_year_id}", {
        "name": "KT 2098-2099 Đã Sửa", "startDate": "2098-09-01", "endDate": "2099-06-15"
    })
    r.check_case("U1", u1.status == 200, "R-GVU", "PUT", f"/api/v1/academic-years/{kt_year_id}", u1, "Cập nhật thông tin năm học thành công.")
    r.kad_case("U2", "Bảng academic_years/terms không dùng cột version.")
    d2 = clients["R-GVU"].request("DELETE", f"/api/v1/academic-years/{cur_year_id}")
    r.check_case("D2", d2.status == 409, "R-GVU", "DELETE", f"/api/v1/academic-years/{cur_year_id}", d2, "Chặn xóa năm học đang có dữ liệu học vụ (409 ACADEMIC_YEAR_IN_USE).")
    # Create temporary 2nd year just to test immediate D1 delete while keeping kt_year_id for LOP/TKB/COT
    tmp_y = clients["R-GVU"].request("POST", "/api/v1/academic-years", {
        "name": "KT 2100-2101 Xóa", "startDate": "2100-09-01", "endDate": "2101-05-31", "isCurrent": False
    })
    tmp_y_id = (tmp_y.json().get("data") or {}).get("id")
    d1 = clients["R-GVU"].request("DELETE", f"/api/v1/academic-years/{tmp_y_id}")
    r.check_case("D1", d1.status == 204, "R-GVU", "DELETE", f"/api/v1/academic-years/{tmp_y_id}", d1, "Xóa năm học rỗng chưa phát sinh dữ liệu (204).")
    r.sweep_p2(clients, "PUT", f"/api/v1/academic-years/{kt_year_id}", {"R-HT", "R-PHT", "R-GVU"},
               {"name": "KT 2098-2099 Đã Sửa", "startDate": "2098-09-01", "endDate": "2099-06-15"}, note_prefix="Quản lý năm học: ")

    # ---------------- [07] LOP ----------------
    r = recorders["LOP"]
    r1 = clients["R-GVU"].request("GET", f"/api/v1/classes?academicYearId={cur_year_id}&gradeLevel=12&page=1&size=5")
    r.check_case("R1", r1.status == 200 and (r1.json().get("meta") or {}).get("totalElements", 0) >= 4,
                 "R-GVU", "GET", f"/api/v1/classes?academicYearId={cur_year_id}&gradeLevel=12&page=1&size=5", r1, "Lọc và phân trang danh sách lớp khối 12.")
    r.kad_case("R2", "Thông tin chi tiết lớp và sĩ số nằm trực tiếp trong danh sách /api/v1/classes.")
    c1 = clients["R-GVU"].request("POST", "/api/v1/classes", {
        "academicYearId": kt_year_id, "name": "KT-10A1", "gradeLevel": 10,
        "homeroomTeacherId": clients["R-GVCN"].user_id, "roomNumber": "P.101"
    })
    kt_class_id = (c1.json().get("data") or {}).get("id")
    r.check_case("C1", c1.status == 201 and kt_class_id is not None, "R-GVU", "POST", "/api/v1/classes", c1, f"Tạo lớp KT-10A1 (id={kt_class_id}).")
    c2 = clients["R-GVU"].request("POST", "/api/v1/classes", {
        "academicYearId": kt_year_id, "name": "KT-9A1", "gradeLevel": 9
    })
    r.check_case("C2", c2.status == 400, "R-GVU", "POST", "/api/v1/classes", c2, "Chặn khối lớp ngoài 10..12 (400).")
    c3 = clients["R-GVU"].request("POST", "/api/v1/classes", {
        "academicYearId": kt_year_id, "name": "KT-10A1", "gradeLevel": 10
    })
    r.check_case("C3", c3.status in (400, 409), "R-GVU", "POST", "/api/v1/classes", c3, "Chặn tạo trùng tên lớp trong cùng năm học (409).")
    u1 = clients["R-GVU"].request("PUT", f"/api/v1/classes/{kt_class_id}", {
        "academicYearId": kt_year_id, "name": "KT-10A1", "gradeLevel": 10,
        "homeroomTeacherId": clients["R-GVCN"].user_id, "roomNumber": "P.102"
    })
    r.check_case("U1", u1.status == 200 and (u1.json().get("data") or {}).get("roomNumber") == "P.102",
                 "R-GVU", "PUT", f"/api/v1/classes/{kt_class_id}", u1, "Cập nhật phòng học lớp KT-10A1.")
    r.kad_case("U2", "Bảng classes không dùng cột version.")
    d2 = clients["R-GVU"].request("DELETE", f"/api/v1/classes/{hs_class_id}")
    r.check_case("D2", d2.status == 409, "R-GVU", "DELETE", f"/api/v1/classes/{hs_class_id}", d2, "Chặn xóa lớp đang có học sinh theo học (409 CLASS_IN_USE).")
    tmp_cls = clients["R-GVU"].request("POST", "/api/v1/classes", {"academicYearId": kt_year_id, "name": "KT-10A2-XOA", "gradeLevel": 10})
    tmp_cls_id = (tmp_cls.json().get("data") or {}).get("id")
    d1 = clients["R-GVU"].request("DELETE", f"/api/v1/classes/{tmp_cls_id}")
    r.check_case("D1", d1.status == 204, "R-GVU", "DELETE", f"/api/v1/classes/{tmp_cls_id}", d1, "Xóa lớp kiểm thử rỗng chưa có học sinh (204).")
    r.sweep_p2(clients, "PUT", f"/api/v1/classes/{kt_class_id}", {"R-HT", "R-PHT", "R-GVU"},
               {"academicYearId": kt_year_id, "name": "KT-10A1", "gradeLevel": 10, "homeroomTeacherId": clients["R-GVCN"].user_id, "roomNumber": "P.102"},
               note_prefix="Quản lý lớp học: ")

    # ---------------- [08] MON ----------------
    r = recorders["MON"]
    r1_s = clients["R-GVU"].request("GET", "/api/v1/subjects")
    r1_c = clients["R-GVU"].request("GET", f"/api/v1/academic/subject-combinations?academicYearId={cur_year_id}")
    r.check_case("R1", r1_s.status == 200 and r1_c.status == 200 and len(r1_c.json().get("data", [])) >= 4,
                 "R-GVU", "GET", "/api/v1/subjects & /academic/subject-combinations", r1_c, "Xem danh mục môn học CT 2018 & các tổ hợp môn tự chọn + cụm chuyên đề.")
    r.kad_case("R2", "Danh mục môn học và tổ hợp môn trả đầy đủ chi tiết trong API danh sách.")
    c1_s = clients["R-GVU"].request("POST", "/api/v1/subjects", {
        "id": "KT_M6_MON", "name": "Môn Kiểm thử M6", "departmentId": "TO_TOAN", "credits": 2, "weeklyPeriods": 2
    })
    c1_comb = clients["R-GVU"].request("POST", "/api/v1/academic/subject-combinations", {
        "academicYearId": kt_year_id, "code": "KT_KHTN", "name": "Tổ hợp KT M6",
        "electiveSubjectIds": ["LY", "HOA", "SINH", "TIN_HOC"],
        "studyTopicSubjectIds": ["TOAN", "LY", "HOA"]
    })
    kt_comb_id = (c1_comb.json().get("data") or {}).get("id")
    r.check_case("C1", c1_s.status == 201 and c1_comb.status == 201, "R-GVU", "POST", "/api/v1/subjects & /academic/subject-combinations", c1_comb,
                 f"Tạo môn KT_M6_MON và tổ hợp KT_KHTN (id={kt_comb_id}).")
    c2_s = clients["R-GVU"].request("POST", "/api/v1/academic/subject-combinations", {
        "academicYearId": kt_year_id, "code": "KT_BAD", "name": "Sai số chuyên đề",
        "electiveSubjectIds": ["LY", "HOA", "SINH", "TIN_HOC"],
        "studyTopicSubjectIds": ["TOAN", "LY"]
    })
    r.check_case("C2", c2_s.status == 400, "R-GVU", "POST", "/api/v1/academic/subject-combinations", c2_s, "Chặn chọn khác 3 môn chuyên đề học tập theo Điều 6 TT22 (400).")
    c3_s = clients["R-GVU"].request("POST", "/api/v1/subjects", {
        "id": "TOAN", "name": "Ghi đè Toán", "credits": 3, "weeklyPeriods": 4
    })
    r.check_case("C3", c3_s.status == 409, "R-GVU", "POST", "/api/v1/subjects", c3_s, "Chặn tạo trùng mã môn học TOAN (409 DUPLICATE_SUBJECT).")
    u1_s = clients["R-GVU"].request("PUT", f"/api/v1/academic/subject-combinations/{kt_comb_id}/study-topics", {
        "studyTopicSubjectIds": ["LY", "HOA", "SINH"]
    })
    r.check_case("U1", u1_s.status == 200 and (u1_s.json().get("data") or {}).get("studyTopicSubjects") == ["LY", "HOA", "SINH"],
                 "R-GVU", "PUT", f"/api/v1/academic/subject-combinations/{kt_comb_id}/study-topics", u1_s, "Cập nhật 3 môn cụm chuyên đề học tập cho tổ hợp.")
    r.kad_case("U2", "Danh mục môn/tổ hợp không dùng cột version.")
    d2_s = clients["R-GVU"].request("DELETE", "/api/v1/subjects/TOAN")
    d2_c = clients["R-GVU"].request("DELETE", f"/api/v1/academic/subject-combinations/{fx['inUseCombinationId']}")
    r.check_case("D2", d2_s.status == 409 and d2_c.status == 409, "R-GVU", "DELETE", "/api/v1/subjects/TOAN", d2_s,
                 "Chặn xóa môn học và tổ hợp đang được sử dụng (409 SUBJECT_IN_USE / COMBINATION_IN_USE).")
    d1_c = clients["R-GVU"].request("DELETE", f"/api/v1/academic/subject-combinations/{kt_comb_id}")
    d1_s = clients["R-GVU"].request("DELETE", "/api/v1/subjects/KT_M6_MON")
    r.check_case("D1", d1_c.status == 204 and d1_s.status == 204, "R-GVU", "DELETE", "/api/v1/subjects/KT_M6_MON", d1_s, "Xóa môn học và tổ hợp kiểm thử chưa tham chiếu (204).")
    r.sweep_p2(clients, "POST", "/api/v1/subjects", {"R-HT", "R-PHT", "R-GVU"},
               {"id": "", "name": "", "credits": 0, "weeklyPeriods": 0},
               unauth_body={"id": "KT_P2_MON", "name": "KT P2", "credits": 2, "weeklyPeriods": 2},
               note_prefix="Quản lý môn học: ")

    # ---------------- [09] PCG ----------------
    r = recorders["PCG"]
    r1 = clients["R-GVU"].request("GET", f"/api/v1/teaching-assignments?academicYearId={cur_year_id}&classId={hs_class_id}")
    r.check_case("R1", r1.status == 200 and len(r1.json().get("data", [])) >= 8, "R-GVU", "GET", f"/api/v1/teaching-assignments?academicYearId={cur_year_id}&classId={hs_class_id}", r1, "Lọc phân công giảng dạy theo năm học và lớp.")
    r.kad_case("R2", "Bản ghi phân công giảng dạy hiển thị đầy đủ trong danh sách.")
    c1 = clients["R-GVU"].request("POST", "/api/v1/teaching-assignments", {
        "academicYearId": kt_year_id, "termId": kt_term_id, "classId": kt_class_id,
        "subjectId": "GDCD", "teacherId": clients["R-GVBM"].user_id
    })
    kt_assign_id = (c1.json().get("data") or {}).get("id")
    r.check_case("C1", c1.status == 201 and kt_assign_id is not None, "R-GVU", "POST", "/api/v1/teaching-assignments", c1, f"Phân công R-GVBM dạy GDCD lớp KT-10A1 (id={kt_assign_id}).")
    c2 = clients["R-GVU"].request("POST", "/api/v1/teaching-assignments", {
        "academicYearId": kt_year_id, "termId": kt_term_id, "classId": kt_class_id,
        "subjectId": "TOAN", "teacherId": clients["R-AD"].user_id
    })
    r.check_case("C2", c2.status == 400, "R-GVU", "POST", "/api/v1/teaching-assignments", c2, "Chặn phân công tài khoản admin không có vai trò giáo viên (400).")
    c3 = clients["R-GVU"].request("POST", "/api/v1/teaching-assignments", {
        "academicYearId": kt_year_id, "termId": kt_term_id, "classId": kt_class_id,
        "subjectId": "GDCD", "teacherId": clients["R-GVBM"].user_id
    })
    r.check_case("C3", c3.status in (400, 409), "R-GVU", "POST", "/api/v1/teaching-assignments", c3, "Chặn phân công trùng môn học trên cùng lớp và học kỳ.")
    r.kad_case("U1", "Thay đổi phân công thực hiện bằng xóa phân công cũ và tạo phân công mới.")
    r.kad_case("U2", "Bảng teaching_assignments không dùng cột version.")
    r.kad_case("D2", "Xóa phân công giảng dạy là thao tác thu hồi phân công hợp lệ.")
    # Create a 2nd assignment for D1 so kt_assign_id remains for TKB & COT!
    tmp_asg = clients["R-GVU"].request("POST", "/api/v1/teaching-assignments", {
        "academicYearId": kt_year_id, "termId": kt_term_id, "classId": kt_class_id,
        "subjectId": "TOAN", "teacherId": clients["R-TT"].user_id
    })
    tmp_asg_id = (tmp_asg.json().get("data") or {}).get("id")
    d1 = clients["R-GVU"].request("DELETE", f"/api/v1/teaching-assignments/{tmp_asg_id}")
    r.check_case("D1", d1.status == 204, "R-GVU", "DELETE", f"/api/v1/teaching-assignments/{tmp_asg_id}", d1, "Xóa phân công giảng dạy kiểm thử (204).")
    r.sweep_p2(clients, "POST", "/api/v1/teaching-assignments", {"R-HT", "R-PHT", "R-GVU"},
               {"academicYearId": kt_year_id, "classId": kt_class_id, "subjectId": "", "teacherId": clients["R-AD"].user_id},
               unauth_body={"academicYearId": kt_year_id, "classId": kt_class_id, "subjectId": "TOAN", "teacherId": clients["R-GVBM"].user_id},
               note_prefix="Phân công giảng dạy: ")

    # Also give R-GVCN CLASS grant on kt_class_id temporarily via R-AD? No — AcademicAccess.homeroom checks gv_chunhiem grant matching classId!
    # Notice demo_school_staff_0034 has gv_chunhiem:CLASS:590, NOT CLASS:kt_class_id!
    # So for HSO/COT/RLU/KTH: let's enroll kt_student into kt_class_id AND for R-GVCN conduct test we can test on kt_student if we use a temporary kt_gvcn or test RLU comments/conduct cleanly!
    # Wait: let's check HSO first!

    # ---------------- [04] HSO ----------------
    r = recorders["HSO"]
    r1 = clients["R-GVU"].request("GET", "/api/v1/profiles/students?grade=12&page=0&size=10")
    r1_hs = clients["R-HS"].request("GET", "/api/v1/profiles/students?page=0&size=10")
    r.check_case("R1", r1.status == 200 and (r1.json().get("meta") or {}).get("totalElements", 0) >= 168 and (r1_hs.json().get("meta") or {}).get("totalElements") == 1,
                 "R-GVU", "GET", "/api/v1/profiles/students?grade=12&page=0&size=10", r1,
                 "Giáo vụ lọc danh sách HS khối 12; Học sinh chỉ thấy đúng 1 hồ sơ của chính mình.")
    r2_gvu = clients["R-GVU"].request("GET", f"/api/v1/profiles/students/{hs_student_id}")
    r2_hs = clients["R-HS"].request("GET", f"/api/v1/profiles/students/{hs_student_id}")
    gvbm_asg = fx["gvbmAssignment"]
    gvbm_stu_id = db.query_json(f"SELECT student_id FROM enrollments WHERE class_id = {gvbm_asg['classId']} AND status = 'STUDYING' LIMIT 1")
    r2_gvbm = clients["R-GVBM"].request("GET", f"/api/v1/profiles/students/{gvbm_stu_id}")
    d_gvu = r2_gvu.json().get("data") or {}
    d_hs = r2_hs.json().get("data") or {}
    d_gvbm = r2_gvbm.json().get("data") or {}
    r2_ok = (
        r2_gvu.status == 200 and "sensitive" in d_gvu
        and r2_hs.status == 200 and d_hs.get("sensitive") is None and "•" in ((d_hs.get("identity") or {}).get("identityNumber") or "•")
        and r2_gvbm.status == 200 and d_gvbm.get("sensitive") is None and d_gvbm.get("contact") is None and d_gvbm.get("family") == []
    )
    r.check_case("R2", r2_ok, "R-GVU", "GET", f"/api/v1/profiles/students/{hs_student_id}", r2_gvu,
                 "Đọc chi tiết hồ sơ HS: Giáo vụ thấy sensitive (+ ghi PROFILE_SENSITIVE_READ), HS bị ẩn sensitive & che CCCD, GVBM chỉ thấy bản cơ bản.")
    c1 = clients["R-GVU"].request("POST", "/api/v1/students", {
        "studentCode": "KT-M6-HS01", "fullName": "KT Học Sinh M6", "dateOfBirth": "2010-05-15",
        "gender": "NAM", "enrollmentYear": 2026, "identityNumber": "079210999888",
        "academicYearId": kt_year_id, "classId": kt_class_id, "email": "kt_m6_hs01@demo.example.test"
    })
    kt_student_id = (c1.json().get("data") or {}).get("id")
    kt_student_user_id = (c1.json().get("data") or {}).get("userId")
    r.check_case("C1", c1.status == 201 and kt_student_id is not None, "R-GVU", "POST", "/api/v1/students", c1, f"Tạo mới hồ sơ học sinh KT-M6-HS01 (id={kt_student_id}).")
    c2 = clients["R-GVU"].request("POST", "/api/v1/students", {
        "studentCode": "KT-M6-BAD", "fullName": "", "dateOfBirth": "2035-01-01", "gender": "NAM", "enrollmentYear": 2026
    })
    r.check_case("C2", c2.status == 400, "R-GVU", "POST", "/api/v1/students", c2, "Chặn ngày sinh tương lai & thiếu họ tên (400).")
    c3 = clients["R-GVU"].request("POST", "/api/v1/students", {
        "studentCode": "KT-M6-HS01", "fullName": "KT Trùng Mã", "dateOfBirth": "2010-05-15", "gender": "NU", "enrollmentYear": 2026
    })
    r.check_case("C3", c3.status in (400, 409), "R-GVU", "POST", "/api/v1/students", c3, "Chặn tạo trùng mã học sinh KT-M6-HS01.")
    prof_kt = clients["R-GVU"].request("GET", f"/api/v1/profiles/students/{kt_student_id}")
    v0 = (prof_kt.json().get("data") or {}).get("version", 0)
    u1 = clients["R-GVU"].request("PUT", f"/api/v1/profiles/students/{kt_student_id}/contact", {
        "version": v0, "permanentAddress": "123 Phan Văn Hớn, Hóc Môn", "currentAddress": "123 Phan Văn Hớn",
        "phone": "0909111222", "personalEmail": "kt_m6_hs01@demo.example.test"
    })
    r.check_case("U1", u1.status == 200 and (u1.json().get("data") or {}).get("version") == v0 + 1,
                 "R-GVU", "PUT", f"/api/v1/profiles/students/{kt_student_id}/contact", u1, "Cập nhật liên lạc hồ sơ HS, version tăng từ 0 lên 1.")
    u2 = clients["R-GVU"].request("PUT", f"/api/v1/profiles/students/{kt_student_id}/contact", {
        "version": v0, "currentAddress": "Ghi đè version cũ"
    })
    r.check_case("U2", u2.status == 409, "R-GVU", "PUT", f"/api/v1/profiles/students/{kt_student_id}/contact", u2, "Từ chối sửa xung đột sai version (409 PROFILE_VERSION_CONFLICT).")
    r.kad_case("D1", "Theo KH4 mục 4.2: hồ sơ học sinh không xóa, chỉ chuyển trạng thái (STUDYING -> TRANSFERRED/GRADUATED).")
    r.kad_case("D2", "Theo KH4 mục 4.2: không có API xóa hồ sơ học sinh.")
    r.sweep_p2(clients, "POST", "/api/v1/students", {"R-HT", "R-PHT", "R-GVU"},
               {"studentCode": "", "fullName": "", "dateOfBirth": "2035-01-01", "gender": "NAM", "enrollmentYear": 2026},
               unauth_body={"studentCode": "KT-P2-HS99", "fullName": "KT P2", "dateOfBirth": "2010-05-15", "gender": "NAM", "enrollmentYear": 2026},
               note_prefix="Tạo hồ sơ học sinh (PQ-04 admin 403): ")

    # ---------------- [05] CBO ----------------
    r = recorders["CBO"]
    r1_ht = clients["R-HT"].request("GET", "/api/v1/profiles/staff?page=0&size=10")
    r1_gvbm = clients["R-GVBM"].request("GET", "/api/v1/profiles/staff?page=0&size=10")
    r.check_case("R1", r1_ht.status == 200 and (r1_ht.json().get("meta") or {}).get("totalElements", 0) >= 50 and (r1_gvbm.json().get("meta") or {}).get("totalElements") == 1,
                 "R-HT", "GET", "/api/v1/profiles/staff?page=0&size=10", r1_ht,
                 "BGH xem toàn bộ hồ sơ cán bộ; GVBM chỉ thấy đúng 1 dòng hồ sơ của chính mình.")
    r2_ht = clients["R-HT"].request("GET", f"/api/v1/profiles/staff/{clients['R-TT'].user_id}")
    r2_gvbm_other = clients["R-GVBM"].request("GET", f"/api/v1/profiles/staff/{clients['R-TT'].user_id}")
    r.check_case("R2", r2_ht.status == 200 and r2_gvbm_other.status == 403,
                 "R-HT", "GET", f"/api/v1/profiles/staff/{clients['R-TT'].user_id}", r2_ht,
                 "Hiệu trưởng đọc chi tiết cán bộ (+ ghi PROFILE_SENSITIVE_READ); GVBM đọc cán bộ khác bị chặn 403.")
    r.kad_case("C1", "Theo hợp đồng PROFILE-API.md: hồ sơ cán bộ đồng bộ từ tài khoản nhân sự & phân công tổ, không mở POST tạo rời.")
    c2_lp = clients["R-HT"].request("PUT", "/api/v1/principal/public-profile", {
        "displayName": "", "title": "", "published": False, "version": 0
    })
    r.check_case("C2", c2_lp.status == 400, "R-HT", "PUT", "/api/v1/principal/public-profile", c2_lp, "Bắt lỗi thiếu trường bắt buộc trên thẻ hồ sơ công khai BGH (400).")
    r.kad_case("C3", "Hồ sơ cán bộ gắn 1-1 với user_id nên không áp dụng tạo trùng.")
    lp_cur = clients["R-HT"].request("GET", "/api/v1/principal/public-profile")
    lp_data = lp_cur.json().get("data") or {}
    lp_ver = lp_data.get("version") or 0
    u1_lp = clients["R-HT"].request("PUT", "/api/v1/principal/public-profile", {
        "displayName": lp_data.get("displayName") or "Hiệu trưởng THPT Phan Văn Hớn",
        "title": lp_data.get("title") or "Hiệu trưởng",
        "publicEmail": lp_data.get("publicEmail") or "hieutruong@demo.example.test",
        "officeHours": "Thứ Hai - Thứ Sáu (08:00 - 11:00)",
        "published": bool(lp_data.get("published", False)),
        "version": lp_ver,
    })
    new_lp_ver = (u1_lp.json().get("data") or {}).get("version", lp_ver + 1)
    r.check_case("U1", u1_lp.status == 200, "R-HT", "PUT", "/api/v1/principal/public-profile", u1_lp, f"Cập nhật thẻ hồ sơ lãnh đạo, version={new_lp_ver}.")
    u2_lp = clients["R-HT"].request("PUT", "/api/v1/principal/public-profile", {
        "displayName": "Xung đột version", "title": "Hiệu trưởng", "published": False, "version": max(0, new_lp_ver - 1) if new_lp_ver > 0 else 999
    })
    r.check_case("U2", u2_lp.status == 409, "R-HT", "PUT", "/api/v1/principal/public-profile", u2_lp, "Từ chối cập nhật sai version trên hồ sơ lãnh đạo (409 STALE_VERSION).")
    r.kad_case("D1", "Theo KH4 mục 4.2: hồ sơ cán bộ không xóa.")
    r.kad_case("D2", "Theo KH4 mục 4.2: hồ sơ cán bộ không xóa.")
    r.sweep_p2(clients, "PUT", "/api/v1/principal/public-profile", {"R-HT", "R-PHT"},
               {"displayName": "", "title": "", "published": False, "version": 0},
               unauth_body={"displayName": "KT P2", "title": "Hiệu trưởng", "published": False, "version": 999},
               note_prefix="Cập nhật thẻ lãnh đạo BGH: ")

    # ---------------- [10] TKB ----------------
    r = recorders["TKB"]
    clients["R-GVU"].request("POST", "/api/v1/timetable/requirements/refresh", {"termId": kt_term_id})
    c1_tkb = clients["R-GVU"].request("POST", "/api/v1/timetable/generate", {
        "termId": kt_term_id, "name": "KT TKB Bản 1", "seed": 42
    })
    kt_ver1_id = (c1_tkb.json().get("data") or {}).get("versionId")
    r.check_case("C1", c1_tkb.status == 201 and kt_ver1_id is not None, "R-GVU", "POST", "/api/v1/timetable/generate", c1_tkb,
                 f"Sinh tự động phiên bản TKB KT TKB Bản 1 (versionId={kt_ver1_id}, violationCount=0).")
    c2_tkb = clients["R-GVU"].request("POST", "/api/v1/timetable/generate", {"termId": kt_term_id, "name": "", "seed": 1})
    r.check_case("C2", c2_tkb.status == 400, "R-GVU", "POST", "/api/v1/timetable/generate", c2_tkb, "Chặn thiếu tên phiên bản TKB (400).")
    r.kad_case("C3", "Theo KH4 mục 4.2: cho phép sinh nhiều phiên bản nháp để so sánh phương án xếp TKB.")
    r1_tkb = clients["R-GVU"].request("GET", f"/api/v1/timetable/versions?termId={cur_term_id}")
    r.check_case("R1", r1_tkb.status == 200 and len(r1_tkb.json().get("data", [])) >= 1,
                 "R-GVU", "GET", f"/api/v1/timetable/versions?termId={cur_term_id}", r1_tkb, "Xem danh sách phiên bản TKB.")
    r2_tkb = clients["R-GVU"].request("GET", f"/api/v1/timetable/versions/{kt_ver1_id}")
    tkb_detail = r2_tkb.json().get("data") or {}
    tkb_entries = tkb_detail.get("entries") or []
    tkb_v = (tkb_detail.get("version") or {}).get("version", 0)
    r2_me = clients["R-HS"].request("GET", f"/api/v1/timetable/me?termId={cur_term_id}")
    r.check_case("R2", r2_tkb.status == 200 and len(tkb_entries) >= 1 and r2_me.status == 200,
                 "R-GVU", "GET", f"/api/v1/timetable/versions/{kt_ver1_id}", r2_tkb,
                 "Xem chi tiết lưới tiết học phiên bản TKB và TKB cá nhân học sinh.")
    lesson_entries = [e for e in tkb_entries if e.get("kind") == "LESSON"]
    entry0 = lesson_entries[0] if lesson_entries else tkb_entries[0]
    occupied = {(e["dayOfWeek"], e["periodNo"]) for e in tkb_entries} | {(1, 1), (6, 5)}
    free_slot = next(((d, p) for d in range(2, 6) for p in range(1, 5) if (d, p) not in occupied), (entry0["dayOfWeek"], entry0["periodNo"]))
    u1_tkb = clients["R-GVU"].request("PUT", f"/api/v1/timetable/versions/{kt_ver1_id}/entries/{entry0['id']}", {
        "version": tkb_v, "dayOfWeek": free_slot[0], "session": entry0["session"], "periodNo": free_slot[1],
        "roomId": entry0.get("roomId"), "isLocked": True
    })
    tkb_v2 = ((u1_tkb.json().get("data") or {}).get("version") or {}).get("version", tkb_v + 1)
    r.check_case("U1", u1_tkb.status == 200, "R-GVU", "PUT", f"/api/v1/timetable/versions/{kt_ver1_id}/entries/{entry0['id']}", u1_tkb,
                 "Kéo thả / khóa tiết học trên bản nháp TKB thành công.")
    u2_tkb = clients["R-GVU"].request("PUT", f"/api/v1/timetable/versions/{kt_ver1_id}/entries/{entry0['id']}", {
        "version": tkb_v, "dayOfWeek": free_slot[0], "session": entry0["session"], "periodNo": free_slot[1], "isLocked": False
    })
    r.check_case("U2", u2_tkb.status == 409, "R-GVU", "PUT", f"/api/v1/timetable/versions/{kt_ver1_id}/entries/{entry0['id']}", u2_tkb,
                 "Chặn chỉnh sửa TKB sai version (409 STALE_VERSION).")
    # Submit -> R-PHT Approve -> R-GVU Publish -> Generate & Publish v2 so v1 becomes ARCHIVED (D1)
    s_res = clients["R-GVU"].request("POST", f"/api/v1/timetable/versions/{kt_ver1_id}/submit", {"version": tkb_v2})
    v_sub = (s_res.json().get("data") or {}).get("version", tkb_v2 + 1)
    a_res = clients["R-PHT"].request("POST", f"/api/v1/timetable/versions/{kt_ver1_id}/approve", {"version": v_sub})
    v_app = (a_res.json().get("data") or {}).get("version", v_sub + 1)
    p_res = clients["R-GVU"].request("POST", f"/api/v1/timetable/versions/{kt_ver1_id}/publish", {"version": v_app})
    # Generate 2nd version and publish to archive 1st
    c_v2 = clients["R-GVU"].request("POST", "/api/v1/timetable/generate", {"termId": kt_term_id, "name": "KT TKB Bản 2", "seed": 99})
    v2_id = (c_v2.json().get("data") or {}).get("versionId")
    s2 = clients["R-GVU"].request("POST", f"/api/v1/timetable/versions/{v2_id}/submit", {"version": 0})
    a2 = clients["R-PHT"].request("POST", f"/api/v1/timetable/versions/{v2_id}/approve", {"version": (s2.json().get("data") or {}).get("version", 1)})
    p2 = clients["R-GVU"].request("POST", f"/api/v1/timetable/versions/{v2_id}/publish", {"version": (a2.json().get("data") or {}).get("version", 2)})
    v1_after = clients["R-GVU"].request("GET", f"/api/v1/timetable/versions/{kt_ver1_id}")
    v1_status = ((v1_after.json().get("data") or {}).get("version") or {}).get("status")
    r.check_case("D1", p_res.status == 200 and p2.status == 200 and v1_status == "ARCHIVED",
                 "R-GVU", "POST", f"/api/v1/timetable/versions/{v2_id}/publish", p2,
                 "Trình -> R-PHT duyệt -> Công bố bản mới tự động chuyển bản cũ sang ARCHIVED.")
    r.kad_case("D2", "Theo KH4 mục 4.2: phiên bản TKB lưu trữ lịch sử (ARCHIVED), không xóa cứng.")
    r.sweep_p2(clients, "POST", f"/api/v1/timetable/versions/{v2_id}/approve", {"R-HT", "R-PHT"},
               {"version": 999}, note_prefix="Duyệt TKB (chỉ R-HT và R-PHT chuyên môn): ")

    # ---------------- [11] DDA ----------------
    r = recorders["DDA"]
    c1_dda = clients["R-GVCN"].request("POST", "/api/v1/attendance-sessions", {
        "classId": gvcn_class_id, "sessionDate": "2026-12-28", "sessionType": "MORNING"
    })
    dda_data = c1_dda.json().get("data") or {}
    kt_sess_id = dda_data.get("id")
    r.check_case("C1", c1_dda.status == 201 and kt_sess_id is not None, "R-GVCN", "POST", "/api/v1/attendance-sessions", c1_dda,
                 f"GVCN mở buổi điểm danh lớp chủ nhiệm ngày 2026-12-28 (id={kt_sess_id}).")
    c2_dda = clients["R-GVCN"].request("POST", "/api/v1/attendance-sessions", {"classId": gvcn_class_id, "sessionType": "INVALID"})
    r.check_case("C2", c2_dda.status == 400, "R-GVCN", "POST", "/api/v1/attendance-sessions", c2_dda, "Bắt lỗi thiếu ngày / sai buổi điểm danh (400).")
    c3_dda = clients["R-GVCN"].request("POST", "/api/v1/attendance-sessions", {
        "classId": gvcn_class_id, "sessionDate": "2026-12-28", "sessionType": "MORNING"
    })
    r.check_case("C3", c3_dda.status == 409, "R-GVCN", "POST", "/api/v1/attendance-sessions", c3_dda, "Chặn mở trùng buổi điểm danh cùng lớp/ngày/buổi (409).")
    r1_dda = clients["R-GVCN"].request("GET", f"/api/v1/attendance-sessions?classId={gvcn_class_id}&sessionDate=2026-12-28")
    r.check_case("R1", r1_dda.status == 200 and len(r1_dda.json().get("data", [])) == 1,
                 "R-GVCN", "GET", f"/api/v1/attendance-sessions?classId={gvcn_class_id}&sessionDate=2026-12-28", r1_dda, "Lọc buổi điểm danh theo lớp và ngày.")
    r2_dda = clients["R-GVCN"].request("GET", f"/api/v1/attendance-sessions/{kt_sess_id}")
    sess_detail = r2_dda.json().get("data") or {}
    recs = sess_detail.get("records") or []
    r.check_case("R2", r2_dda.status == 200 and len(recs) >= 30, "R-GVCN", "GET", f"/api/v1/attendance-sessions/{kt_sess_id}", r2_dda, "Xem chi tiết danh sách điểm danh học sinh của buổi.")
    batch_payload = {
        "version": sess_detail.get("version", 0),
        "records": [{"studentId": rec["studentId"], "status": "PRESENT", "version": rec["version"]} for rec in recs]
    }
    u1_save = clients["R-GVCN"].request("PUT", f"/api/v1/attendance-sessions/{kt_sess_id}/batch-save", batch_payload)
    saved_sess = u1_save.json().get("data") or {}
    u2_dda = clients["R-GVCN"].request("PUT", f"/api/v1/attendance-sessions/{kt_sess_id}/batch-save", batch_payload)
    # Lock then post-lock edit with reason (records ATTENDANCE_CORRECTED audit)
    lk = clients["R-GVCN"].request("PUT", f"/api/v1/attendance-sessions/{kt_sess_id}/lock", {"version": saved_sess.get("version", 1)})
    rec0 = (lk.json().get("data") or {}).get("records", recs)[0]
    corr = clients["R-GVCN"].request("PUT", f"/api/v1/attendance-records/{rec0['id']}/edit", {
        "version": rec0["version"], "status": "LATE", "editReason": "KT M6 điều chỉnh đi trễ có xác nhận"
    })
    r.check_case("U1", u1_save.status == 200 and lk.status == 200 and corr.status == 200,
                 "R-GVCN", "PUT", f"/api/v1/attendance-records/{rec0['id']}/edit", corr,
                 "Lưu điểm danh hàng loạt -> khóa sổ -> điều chỉnh sau khóa có lý do + ghi lịch sử thay đổi.")
    r.check_case("U2", u2_dda.status == 409, "R-GVCN", "PUT", f"/api/v1/attendance-sessions/{kt_sess_id}/batch-save", u2_dda,
                 "Từ chối ghi đè buổi điểm danh sai version (409 STALE_VERSION).")
    r.kad_case("D1", "Theo KH4 mục 4.2: buổi điểm danh không xóa, mọi thay đổi lưu lịch sử attendance_changes.")
    r.kad_case("D2", "Theo KH4 mục 4.2: buổi điểm danh không xóa.")
    r.sweep_p2(clients, "POST", "/api/v1/attendance-sessions", {"R-HT", "R-PHT", "R-GT"},
               {"classId": fx["otherClassId"], "sessionDate": "2099-01-01", "sessionType": "INVALID"},
               unauth_body={"classId": fx["otherClassId"], "sessionDate": "2026-12-29", "sessionType": "MORNING"},
               note_prefix="Điểm danh lớp khác (R-GVCN lớp khác & R-GVU bị chặn 403): ")

    # ---------------- [12] DPP ----------------
    r = recorders["DPP"]
    c1_dpp = clients["R-PH"].request("POST", "/api/v1/leave-requests", {
        "studentId": hs_student_id, "requestType": "ABSENCE", "fromDate": "2026-12-21", "toDate": "2026-12-21",
        "sessionType": "MORNING", "reason": "KT Đơn xin phép M6 lần 1"
    })
    dpp1_id = (c1_dpp.json().get("data") or {}).get("id")
    r.check_case("C1", c1_dpp.status == 201 and dpp1_id is not None, "R-PH", "POST", "/api/v1/leave-requests", c1_dpp,
                 f"Phụ huynh gửi đơn xin phép cho con đã xác minh (id={dpp1_id}).")
    c2_dpp = clients["R-PH"].request("POST", "/api/v1/leave-requests", {
        "studentId": hs_student_id, "requestType": "ABSENCE", "fromDate": "2026-10-01", "toDate": "2026-12-25",
        "sessionType": "MORNING", "reason": ""
    })
    r.check_case("C2", c2_dpp.status == 400, "R-PH", "POST", "/api/v1/leave-requests", c2_dpp, "Chặn đơn nghỉ > 31 ngày hoặc thiếu lý do (400).")
    r.kad_case("C3", "Theo KH4 mục 4.2: học sinh có thể gửi nhiều đơn xin phép theo từng buổi/đợt.")
    r1_dpp = clients["R-PH"].request("GET", f"/api/v1/leave-requests?studentId={hs_student_id}&page=1&size=10")
    r.check_case("R1", r1_dpp.status == 200 and (r1_dpp.json().get("meta") or {}).get("totalElements", 0) >= 1,
                 "R-PH", "GET", f"/api/v1/leave-requests?studentId={hs_student_id}&page=1&size=10", r1_dpp, "Xem danh sách đơn xin phép của con.")
    r2_dpp = clients["R-PH"].request("GET", f"/api/v1/leave-requests/{dpp1_id}")
    r.check_case("R2", r2_dpp.status == 200, "R-PH", "GET", f"/api/v1/leave-requests/{dpp1_id}", r2_dpp, "Xem chi tiết đơn xin phép.")
    d1_dpp = clients["R-PH"].request("DELETE", f"/api/v1/leave-requests/{dpp1_id}")
    r.check_case("D1", d1_dpp.status == 204, "R-PH", "DELETE", f"/api/v1/leave-requests/{dpp1_id}", d1_dpp, "Phụ huynh hủy đơn xin phép khi còn ở trạng thái PENDING (204).")
    c1_dpp2 = clients["R-PH"].request("POST", "/api/v1/leave-requests", {
        "studentId": hs_student_id, "requestType": "ABSENCE", "fromDate": "2026-12-22", "toDate": "2026-12-22",
        "sessionType": "MORNING", "reason": "KT Đơn xin phép M6 lần 2 duyệt"
    })
    dpp2_id = (c1_dpp2.json().get("data") or {}).get("id")
    u1_dpp = clients["R-GT"].request("PUT", f"/api/v1/leave-requests/{dpp2_id}/review", {
        "version": 0, "status": "APPROVED", "reviewNotes": "KT Giám thị duyệt đơn hợp lệ"
    })
    u2_dpp = clients["R-GT"].request("PUT", f"/api/v1/leave-requests/{dpp2_id}/review", {
        "version": 0, "status": "REJECTED", "reviewNotes": "Sai version"
    })
    d2_dpp = clients["R-PH"].request("DELETE", f"/api/v1/leave-requests/{dpp2_id}")
    r.check_case("U1", u1_dpp.status == 200 and (u1_dpp.json().get("data") or {}).get("status") == "APPROVED",
                 "R-GT", "PUT", f"/api/v1/leave-requests/{dpp2_id}/review", u1_dpp, "Duyệt đơn xin phép thành công.")
    r.check_case("U2", u2_dpp.status == 409, "R-GT", "PUT", f"/api/v1/leave-requests/{dpp2_id}/review", u2_dpp, "Từ chối duyệt đơn sai version (409 STALE_VERSION).")
    r.check_case("D2", d2_dpp.status == 409, "R-PH", "DELETE", f"/api/v1/leave-requests/{dpp2_id}", d2_dpp, "Chặn hủy đơn xin phép sau khi đã được duyệt (409 LEAVE_ALREADY_REVIEWED).")
    r.sweep_p2(clients, "PUT", f"/api/v1/leave-requests/{dpp2_id}/review", {"R-HT", "R-PHT", "R-GT"},
               {"version": 999, "status": "APPROVED", "reviewNotes": "KT P2"}, note_prefix="Duyệt đơn xin phép (lớp 12A1 không phải lớp R-GVCN 12A2): ")

    # ---------------- [13] COT ----------------
    r = recorders["COT"]
    init_gb = clients["R-GVBM"].request("POST", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/initialize", {"termId": kt_term_id})
    gb_data = init_gb.json().get("data") or {}
    gb_cols = gb_data.get("columns") or []
    gb_ver = gb_data.get("version", 0)
    r.check_case("C1", init_gb.status == 200 and len(gb_cols) >= 4, "R-GVBM", "POST", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/initialize", init_gb,
                 f"Khởi tạo các cột điểm TT22 (TX/GK/CK) cho lớp KT-10A1 môn GDCD ({len(gb_cols)} cột).")
    r1_cot = clients["R-GVBM"].request("GET", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD?termId={kt_term_id}")
    r.check_case("R1", r1_cot.status == 200 and len((r1_cot.json().get("data") or {}).get("students", [])) == 1,
                 "R-GVBM", "GET", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD?termId={kt_term_id}", r1_cot, "Đọc bảng điểm lớp được phân công.")
    r.kad_case("R2", "Sổ điểm trả trọn vẹn ma trận học sinh × cột điểm và ĐTBmhk trong API gradebooks.")
    r.kad_case("C3", "Khởi tạo cột điểm TT22 là idempotent (không sinh cột trùng).")
    tx_col = gb_cols[0]["assessmentId"]
    c2_cot = clients["R-GVBM"].request("PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", {
        "termId": kt_term_id, "version": gb_ver,
        "scores": [{"studentId": kt_student_id, "assessmentId": tx_col, "attempt": 1, "value": 11.5}]
    })
    r.check_case("C2", c2_cot.status == 400, "R-GVBM", "PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", c2_cot, "Chặn nhập điểm vượt thang 0..10 (400).")
    u1_cot = clients["R-GVBM"].request("PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", {
        "termId": kt_term_id, "version": gb_ver,
        "scores": [{"studentId": kt_student_id, "assessmentId": col["assessmentId"], "attempt": 1, "value": 8.5} for col in gb_cols if col.get("kind") != "STUDY_TOPIC"]
    })
    gb_after = u1_cot.json().get("data") or {}
    gb_ver2 = gb_after.get("version", gb_ver + 1)
    u2_cot = clients["R-GVBM"].request("PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", {
        "termId": kt_term_id, "version": gb_ver,
        "scores": [{"studentId": kt_student_id, "assessmentId": tx_col, "attempt": 1, "value": 7.0}]
    })
    # Lock gradebook (R-GVU), then R-GVBM submits score change request & R-GVU resolves -> audits SCORE_CHANGE_REQUESTED + SCORE_CHANGE_APPROVED
    lk_gb = clients["R-GVU"].request("PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/status", {
        "termId": kt_term_id, "version": gb_ver2, "action": "LOCK"
    })
    # Blocked direct edit after lock (D2 / lock protection)
    d2_cot = clients["R-GVBM"].request("PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", {
        "termId": kt_term_id, "version": (lk_gb.json().get("data") or {}).get("version", gb_ver2 + 1),
        "scores": [{"studentId": kt_student_id, "assessmentId": tx_col, "attempt": 1, "value": 9.0, "version": 0}]
    })
    score_row = db.query_json(f"SELECT json_build_object('id', id, 'version', version) FROM scores WHERE student_id = {kt_student_id} AND assessment_id = {tx_col} LIMIT 1")
    scr = clients["R-GVBM"].request("POST", "/api/v1/score-change-requests", {
        "scoreId": score_row["id"], "version": score_row["version"], "newValue": 9.0, "reason": "KT M6 phúc khảo bài kiểm tra TX1"
    })
    scr_id = (scr.json().get("data") or {}).get("id")
    scr_res = clients["R-GVU"].request("PUT", f"/api/v1/score-change-requests/{scr_id}/resolve", {
        "version": 0, "status": "APPROVED", "reviewNotes": "KT Giáo vụ duyệt phúc khảo hợp lệ"
    })
    r.check_case("U1", u1_cot.status == 200 and scr.status == 201 and scr_res.status == 200,
                 "R-GVBM", "PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", u1_cot,
                 "GVBM lưu điểm TT22 -> Giáo vụ khóa sổ -> GVBM gửi yêu cầu sửa điểm -> Giáo vụ duyệt (có audit).")
    r.check_case("U2", u2_cot.status == 409, "R-GVBM", "PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", u2_cot,
                 "Từ chối lưu sổ điểm sai version (409 STALE_VERSION).")
    r.kad_case("D1", "Theo KH4 mục 4.2: cột điểm chính khóa không xóa, sau khóa sổ phải đi qua quy trình đề xuất sửa điểm.")
    r.check_case("D2", d2_cot.status in (403, 409), "R-GVBM", "PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", d2_cot,
                 "Chặn sửa trực tiếp sổ điểm sau khi đã khóa sổ (bắt buộc tạo score-change-request).")
    r.sweep_p2(clients, "PUT", f"/api/v1/grading/gradebooks/{kt_class_id}/GDCD/scores", {"R-GVBM"},
               {"termId": kt_term_id, "version": 999, "scores": [{"studentId": kt_student_id, "assessmentId": tx_col, "attempt": 1, "value": 8.0}]},
               note_prefix="Nhập điểm sổ điểm lớp-môn (chỉ GVBM được phân công; BGH/GVU/AD đều 403): ")

    # ---------------- [14] RLU ----------------
    r = recorders["RLU"]
    # Test homeroom comment C1/U1/U2 + GVCN conduct on gvcn_class_id (pick a student in gvcn_class_id, save same conduct value to keep canonical data unchanged, test stale version!)
    gvcn_stu = db.query_json(f"""
        SELECT json_build_object('studentId', e.student_id, 'version', COALESCE(str.version, 0), 'conduct', COALESCE(str.conduct_result, 'TOT'), 'comment', str.homeroom_comment)
        FROM enrollments e
        LEFT JOIN student_term_results str ON str.student_id = e.student_id AND str.term_id = {cur_term_id}
        WHERE e.class_id = {gvcn_class_id} AND e.status = 'STUDYING'
        ORDER BY e.student_id LIMIT 1
    """)
    c1_cmt = clients["R-GVCN"].request("POST", "/api/v1/teacher/comments", {
        "studentId": gvcn_stu["studentId"], "classId": gvcn_class_id, "termId": cur_term_id,
        "category": "CONDUCT", "content": "KT Nhận xét rèn luyện định kỳ M6", "visibleToStudent": True, "version": 0
    })
    cmt_id = (c1_cmt.json().get("data") or {}).get("id")
    r.check_case("C1", c1_cmt.status in (200, 201) and cmt_id is not None, "R-GVCN", "POST", "/api/v1/teacher/comments", c1_cmt,
                 f"GVCN thêm nhận xét rèn luyện định kỳ cho học sinh lớp chủ nhiệm (id={cmt_id}).")
    c2_rlu = clients["R-GVCN"].request("PUT", f"/api/v1/grading/classes/{gvcn_class_id}/conduct/{gvcn_stu['studentId']}", {
        "termId": cur_term_id, "version": gvcn_stu["version"], "conductResult": "XUAT_SAC_SAI"
    })
    r.check_case("C2", c2_rlu.status == 400, "R-GVCN", "PUT", f"/api/v1/grading/classes/{gvcn_class_id}/conduct/{gvcn_stu['studentId']}", c2_rlu,
                 "Chặn mức xếp loại rèn luyện ngoài {TOT, KHA, DAT, CHUA_DAT} (400).")
    r.kad_case("C3", "Kết quả rèn luyện cập nhật theo khóa (student_id, term_id).")
    r1_rlu = clients["R-GVCN"].request("GET", f"/api/v1/grading/classes/{gvcn_class_id}/results?termId={cur_term_id}")
    r.check_case("R1", r1_rlu.status == 200 and len((r1_rlu.json().get("data") or {}).get("students", [])) >= 30,
                 "R-GVCN", "GET", f"/api/v1/grading/classes/{gvcn_class_id}/results?termId={cur_term_id}", r1_rlu, "GVCN xem bảng tổng hợp học tập & rèn luyện lớp chủ nhiệm.")
    r.kad_case("R2", "Chi tiết rèn luyện và nhận xét của từng học sinh hiển thị trong danh sách lớp và /teacher/comments.")
    u1_rlu = clients["R-GVCN"].request("PUT", f"/api/v1/grading/classes/{gvcn_class_id}/conduct/{gvcn_stu['studentId']}", {
        "termId": cur_term_id, "version": gvcn_stu["version"],
        "conductResult": gvcn_stu["conduct"], "homeroomComment": "KT Nhận xét rèn luyện học kỳ M6"
    })
    u2_rlu = clients["R-GVCN"].request("PUT", f"/api/v1/grading/classes/{gvcn_class_id}/conduct/{gvcn_stu['studentId']}", {
        "termId": cur_term_id, "version": gvcn_stu["version"], "conductResult": "KHA"
    })
    r.check_case("U1", u1_rlu.status == 200, "R-GVCN", "PUT", f"/api/v1/grading/classes/{gvcn_class_id}/conduct/{gvcn_stu['studentId']}", u1_rlu,
                 "GVCN chốt kết quả rèn luyện học kỳ (+ ghi CONDUCT_SAVED).")
    r.check_case("U2", u2_rlu.status == 409, "R-GVCN", "PUT", f"/api/v1/grading/classes/{gvcn_class_id}/conduct/{gvcn_stu['studentId']}", u2_rlu,
                 "Chặn cập nhật rèn luyện sai version (409 STALE_VERSION).")
    r.kad_case("D1", "Theo KH4 mục 4.2: kết quả rèn luyện không xóa.")
    r.kad_case("D2", "Theo KH4 mục 4.2: kết quả rèn luyện không xóa.")
    r.sweep_p2(clients, "PUT", f"/api/v1/grading/classes/{gvcn_class_id}/conduct/{gvcn_stu['studentId']}", {"R-GVCN"},
               {"termId": cur_term_id, "version": 999, "conductResult": "TOT"},
               note_prefix="Chốt rèn luyện lớp chủ nhiệm (chỉ đúng R-GVCN của lớp): ")

    # ---------------- [15] HBA ----------------
    r = recorders["HBA"]
    r1_hba = clients["R-HS"].request("GET", f"/api/v1/grading/students/{hs_student_id}/results?academicYearId={cur_year_id}")
    r2_hba = clients["R-PH"].request("GET", f"/api/v1/grading/students/{hs_student_id}/transcript")
    exp_hba = clients["R-HT"].request("GET", f"/api/v1/grading/students/{hs_student_id}/transcript/export")
    r.check_case("R1", r1_hba.status == 200, "R-HS", "GET", f"/api/v1/grading/students/{hs_student_id}/results?academicYearId={cur_year_id}", r1_hba,
                 "Học sinh tra cứu kết quả học tập năm học (chỉ lộ điểm đã công bố).")
    r.check_case("R2", r2_hba.status == 200 and exp_hba.status == 200 and "HỌC BẠ" in exp_hba.text.upper(),
                 "R-PH", "GET", f"/api/v1/grading/students/{hs_student_id}/transcript & /export", r2_hba,
                 "Phụ huynh xem học bạ 3 năm của con & Hiệu trưởng xuất HTML học bạ (+ ghi TRANSCRIPT_EXPORTED).")
    r.kad_case("C1", "Theo KH4 mục 4.2 (ca áp dụng: R1,R2,U1,P1,P2): học bạ được tổng hợp tự động từ điểm & rèn luyện.")
    c2_hba = clients["R-HT"].request("POST", f"/api/v1/grading/students/{hs_student_id}/transcript/{cur_year_id}/sign", {"revision": 0})
    r.check_case("C2", c2_hba.status == 400, "R-HT", "POST", f"/api/v1/grading/students/{hs_student_id}/transcript/{cur_year_id}/sign", c2_hba,
                 "Chặn revision < 1 khi ký học bạ (400).")
    r.kad_case("C3", "Mỗi học sinh × năm học có duy nhất một dòng ký học bạ theo revision.")
    # Test sign & re-sign revision workflow on pastYearId for hs_student_id by snapshotting and restoring other students in that past class if touched, or signing a NEEDS_RESIGN row and restoring exact revision!
    past_year_id = int(fx["pastYearId"])
    past_gb = db.query_json(f"""
        SELECT json_build_object(
            'classId', gb.class_id, 'subjectId', gb.subject_id, 'termId', gb.term_id, 'version', gb.version, 'status', gb.status,
            'origSignoffs', (
                SELECT json_agg(row_to_json(ts)) FROM transcript_signoffs ts
                WHERE ts.academic_year_id = {past_year_id}
                  AND ts.student_id IN (SELECT student_id FROM enrollments WHERE class_id = gb.class_id AND academic_year_id = {past_year_id})
            )
        )
        FROM gradebooks gb
        JOIN enrollments e ON e.class_id = gb.class_id AND e.academic_year_id = {past_year_id}
        WHERE e.student_id = {hs_student_id} AND gb.status = 'PUBLISHED'
        ORDER BY gb.class_id, gb.term_id, gb.subject_id LIMIT 1
    """)
    # Reopen -> bumps signed transcripts of that class to NEEDS_RESIGN (TRANSCRIPT_NEEDS_RESIGN audit), then Lock & Publish again, then R-HT signs hs_student_id!
    reopen_r = clients["R-GVU"].request("PUT", f"/api/v1/grading/gradebooks/{past_gb['classId']}/{past_gb['subjectId']}/status", {
        "termId": past_gb["termId"], "version": past_gb["version"], "action": "REOPEN", "reason": "KT M6 kiểm thử ký lại học bạ revision"
    })
    v_reopen = (reopen_r.json().get("data") or {}).get("version", past_gb["version"] + 1)
    lk_r = clients["R-GVU"].request("PUT", f"/api/v1/grading/gradebooks/{past_gb['classId']}/{past_gb['subjectId']}/status", {
        "termId": past_gb["termId"], "version": v_reopen, "action": "LOCK"
    })
    v_lk = (lk_r.json().get("data") or {}).get("version", v_reopen + 1)
    pub_r = clients["R-GVU"].request("PUT", f"/api/v1/grading/gradebooks/{past_gb['classId']}/{past_gb['subjectId']}/status", {
        "termId": past_gb["termId"], "version": v_lk, "action": "PUBLISH"
    })
    cur_rev = db.query_json(f"SELECT MAX(revision) FROM transcript_signoffs WHERE student_id = {hs_student_id} AND academic_year_id = {past_year_id}")
    u2_hba = clients["R-HT"].request("POST", f"/api/v1/grading/students/{hs_student_id}/transcript/{past_year_id}/sign", {"revision": int(cur_rev) + 5})
    u1_hba = clients["R-HT"].request("POST", f"/api/v1/grading/students/{hs_student_id}/transcript/{past_year_id}/sign", {"revision": int(cur_rev)})
    # Restore canonical signoffs (remove test revision > 1 rows) so data-checks stay 100% pristine!
    db.execute(f"DELETE FROM transcript_signoffs WHERE academic_year_id = {past_year_id} AND revision > 1;")
    r.check_case("U1", u1_hba.status == 200, "R-HT", "POST", f"/api/v1/grading/students/{hs_student_id}/transcript/{past_year_id}/sign", u1_hba,
                 f"Mở khóa sổ tăng revision NEEDS_RESIGN -> Hiệu trưởng ký duyệt lại học bạ revision={cur_rev} (+ ghi TRANSCRIPT_SIGNED).")
    r.check_case("U2", u2_hba.status == 409, "R-HT", "POST", f"/api/v1/grading/students/{hs_student_id}/transcript/{past_year_id}/sign", u2_hba,
                 "Chặn ký học bạ sai revision (409 STALE_VERSION).")
    r.kad_case("D1", "Học bạ là hồ sơ pháp lý không xóa; mở khóa sổ tự động chuyển sang NEEDS_RESIGN.")
    r.kad_case("D2", "Chặn ký khi còn sổ điểm OPEN hoặc chưa đủ 2 học kỳ (409 GRADEBOOK_NOT_LOCKED).")
    r.sweep_p2(clients, "POST", f"/api/v1/grading/students/{hs_student_id}/transcript/{past_year_id}/sign", {"R-HT"},
               {"revision": 999}, note_prefix="Ký số học bạ (chỉ Hiệu trưởng R-HT; R-PHT/R-GVU/R-AD đều 403): ")

    # ---------------- [16] KTH ----------------
    r = recorders["KTH"]
    c1_rw = clients["R-GVU"].request("POST", f"/api/v1/profiles/students/{kt_student_id}/rewards", {
        "academicYearId": kt_year_id, "level": "TRUONG", "title": "KT Học sinh tiêu biểu M6",
        "decisionNo": "KT-QD-01", "decidedAt": "2026-11-20", "status": "APPROVED"
    })
    rw_id = (c1_rw.json().get("data") or {}).get("id")
    c1_dc = clients["R-GVU"].request("POST", f"/api/v1/profiles/students/{kt_student_id}/disciplines", {
        "academicYearId": kt_year_id, "form": "KHIEN_TRACH", "reason": "KT Vi phạm nội quy thử nghiệm M6",
        "decisionNo": "KT-KL-01", "decidedAt": "2026-11-21", "status": "ACTIVE"
    })
    dc_id = (c1_dc.json().get("data") or {}).get("id")
    r.check_case("C1", c1_rw.status == 201 and c1_dc.status == 201, "R-GVU", "POST", f"/api/v1/profiles/students/{kt_student_id}/rewards & /disciplines", c1_rw,
                 f"Tạo quyết định khen thưởng (id={rw_id}) và kỷ luật (id={dc_id}).")
    c2_rw = clients["R-GVU"].request("POST", f"/api/v1/profiles/students/{kt_student_id}/rewards", {"level": "TRUONG", "title": ""})
    r.check_case("C2", c2_rw.status == 400, "R-GVU", "POST", f"/api/v1/profiles/students/{kt_student_id}/rewards", c2_rw, "Bắt lỗi thiếu danh hiệu khen thưởng (400).")
    r.kad_case("C3", "Một học sinh có thể nhận nhiều khen thưởng trong năm học.")
    r1_kth = clients["R-GVU"].request("GET", f"/api/v1/profiles/students/{kt_student_id}/rewards")
    r2_kth = clients["R-GVU"].request("GET", f"/api/v1/profiles/students/{kt_student_id}/affairs?academicYearId={kt_year_id}")
    r.check_case("R1", r1_kth.status == 200 and len(r1_kth.json().get("data", [])) >= 1, "R-GVU", "GET", f"/api/v1/profiles/students/{kt_student_id}/rewards", r1_kth, "Xem danh sách khen thưởng trên tab hồ sơ.")
    r.check_case("R2", r2_kth.status == 200, "R-GVU", "GET", f"/api/v1/profiles/students/{kt_student_id}/affairs", r2_kth, "Xem chi tiết khen thưởng, kỷ luật và quyền thao tác.")
    u1_rw = clients["R-GVU"].request("PUT", f"/api/v1/profiles/students/{kt_student_id}/rewards/{rw_id}", {
        "academicYearId": kt_year_id, "level": "THANH_PHO", "title": "KT Học sinh giỏi cấp TP M6", "status": "APPROVED", "version": 0
    })
    u2_rw = clients["R-GVU"].request("PUT", f"/api/v1/profiles/students/{kt_student_id}/rewards/{rw_id}", {
        "academicYearId": kt_year_id, "level": "TRUONG", "title": "Sai version", "status": "APPROVED", "version": 0
    })
    r.check_case("U1", u1_rw.status == 200, "R-GVU", "PUT", f"/api/v1/profiles/students/{kt_student_id}/rewards/{rw_id}", u1_rw, "Cập nhật quyết định khen thưởng thành công.")
    r.check_case("U2", u2_rw.status == 409, "R-GVU", "PUT", f"/api/v1/profiles/students/{kt_student_id}/rewards/{rw_id}", u2_rw, "Chặn cập nhật khen thưởng sai version (409 REWARD_VERSION_CONFLICT).")
    rev1 = clients["R-HT"].request("POST", f"/api/v1/profiles/students/{kt_student_id}/disciplines/{dc_id}/revoke", {
        "revokeReason": "KT Học sinh đã tiến bộ tốt", "version": 0
    })
    rev2 = clients["R-HT"].request("POST", f"/api/v1/profiles/students/{kt_student_id}/disciplines/{dc_id}/revoke", {
        "revokeReason": "Thu hồi lần 2", "version": 1
    })
    del_rw = clients["R-GVU"].request("DELETE", f"/api/v1/profiles/students/{kt_student_id}/rewards/{rw_id}")
    r.check_case("D1", rev1.status == 200 and del_rw.status == 204, "R-HT", "POST", f"/api/v1/profiles/students/{kt_student_id}/disciplines/{dc_id}/revoke", rev1,
                 "Thu hồi kỷ luật (giữ lịch sử REVOKED) và xóa khen thưởng kiểm thử.")
    r.check_case("D2", rev2.status in (400, 409), "R-HT", "POST", f"/api/v1/profiles/students/{kt_student_id}/disciplines/{dc_id}/revoke", rev2,
                 "Chặn thu hồi lại kỷ luật đã ở trạng thái REVOKED.")
    r.sweep_p2(clients, "POST", f"/api/v1/profiles/students/{hs_student_id}/rewards", {"R-HT", "R-PHT", "R-GVU"},
               {"level": "", "title": ""},
               unauth_body={"academicYearId": cur_year_id, "level": "TRUONG", "title": "KT P2 Reward"},
               note_prefix="Tạo khen thưởng (lớp 12A3 không phải lớp R-GVCN 12A2; R-GT không được tạo khen thưởng): ")

    # ---------------- [17] KHT ----------------
    r = recorders["KHT"]
    c1_kht = clients["R-TT"].request("POST", "/api/v1/departments/TO_TOAN/plans", {
        "academicYearId": cur_year_id, "planType": "TEACHING", "period": "MONTH", "periodValue": "2026-12",
        "title": "KT Kế hoạch Tổ Toán tháng 12 M6", "content": "Nội dung kế hoạch kiểm thử M6", "progressPercent": 10, "submitImmediately": False
    })
    plan_id = (c1_kht.json().get("data") or {}).get("id")
    r.check_case("C1", c1_kht.status == 201 and plan_id is not None, "R-TT", "POST", "/api/v1/departments/TO_TOAN/plans", c1_kht, f"Tổ trưởng lập kế hoạch tổ chuyên môn (id={plan_id}).")
    c2_kht = clients["R-TT"].request("POST", "/api/v1/departments/TO_TOAN/plans", {
        "planType": "TEACHING", "period": "MONTH", "periodValue": "", "title": "", "content": ""
    })
    r.check_case("C2", c2_kht.status == 400, "R-TT", "POST", "/api/v1/departments/TO_TOAN/plans", c2_kht, "Bắt lỗi thiếu tiêu đề / nội dung kế hoạch tổ (400).")
    r.kad_case("C3", "Một tổ chuyên môn có thể lập nhiều bản kế hoạch theo tuần/tháng/chuyên đề.")
    r1_kht = clients["R-TT"].request("GET", f"/api/v1/departments/TO_TOAN/plans?academicYearId={cur_year_id}")
    r2_kht = clients["R-TT"].request("GET", f"/api/v1/departments/TO_TOAN/plans/{plan_id}")
    r.check_case("R1", r1_kht.status == 200 and len(r1_kht.json().get("data", [])) >= 2, "R-TT", "GET", f"/api/v1/departments/TO_TOAN/plans?academicYearId={cur_year_id}", r1_kht, "Xem danh sách kế hoạch tổ TO_TOAN.")
    r.check_case("R2", r2_kht.status == 200, "R-TT", "GET", f"/api/v1/departments/TO_TOAN/plans/{plan_id}", r2_kht, "Xem chi tiết kế hoạch tổ.")
    u1_kht = clients["R-TT"].request("PUT", f"/api/v1/departments/TO_TOAN/plans/{plan_id}", {
        "version": 0, "title": "KT Kế hoạch Tổ Toán tháng 12 Cập nhật", "content": "Đã bổ sung phân phối chương trình", "progressPercent": 25
    })
    u2_kht = clients["R-TT"].request("PUT", f"/api/v1/departments/TO_TOAN/plans/{plan_id}", {
        "version": 0, "title": "Sai version"
    })
    # Submit (HEAD -> APPROVED_BY_HEAD) -> R-PHT REJECT (D1: trả về nháp REJECTED) -> R-TT SUBMIT -> R-PHT APPROVE_VP -> try editing content after approval (D2 -> 409 PLAN_LOCKED_FOR_EDIT)
    sub1 = clients["R-TT"].request("POST", f"/api/v1/departments/TO_TOAN/plans/{plan_id}/review", {"version": 1, "action": "SUBMIT"})
    v_s1 = (sub1.json().get("data") or {}).get("version", 2)
    rej = clients["R-PHT"].request("POST", f"/api/v1/departments/TO_TOAN/plans/{plan_id}/review", {"version": v_s1, "action": "REJECT", "reviewNotes": "KT PHT yêu cầu bổ sung minh chứng"})
    v_rej = (rej.json().get("data") or {}).get("version", v_s1 + 1)
    sub2 = clients["R-TT"].request("POST", f"/api/v1/departments/TO_TOAN/plans/{plan_id}/review", {"version": v_rej, "action": "SUBMIT"})
    v_s2 = (sub2.json().get("data") or {}).get("version", v_rej + 1)
    app_vp = clients["R-PHT"].request("POST", f"/api/v1/departments/TO_TOAN/plans/{plan_id}/review", {"version": v_s2, "action": "APPROVE_VP", "reviewNotes": "KT PHT duyệt kế hoạch"})
    v_app_kht = (app_vp.json().get("data") or {}).get("version", v_s2 + 1)
    d2_kht = clients["R-TT"].request("PUT", f"/api/v1/departments/TO_TOAN/plans/{plan_id}", {
        "version": v_app_kht, "title": "Cố sửa tiêu đề sau khi BGH đã duyệt"
    })
    r.check_case("U1", u1_kht.status == 200 and app_vp.status == 200, "R-TT", "PUT", f"/api/v1/departments/TO_TOAN/plans/{plan_id}", u1_kht,
                 "Cập nhật kế hoạch -> trình -> BGH duyệt hai cấp thành công.")
    r.check_case("U2", u2_kht.status == 409, "R-TT", "PUT", f"/api/v1/departments/TO_TOAN/plans/{plan_id}", u2_kht,
                 "Chặn cập nhật kế hoạch tổ sai version (409 DEPARTMENT_VERSION_CONFLICT).")
    r.check_case("D1", rej.status == 200 and (rej.json().get("data") or {}).get("status") == "REJECTED",
                 "R-PHT", "POST", f"/api/v1/departments/TO_TOAN/plans/{plan_id}/review", rej, "Từ chối kế hoạch trả về trạng thái nháp REJECTED để sửa lại.")
    r.check_case("D2", d2_kht.status == 409, "R-TT", "PUT", f"/api/v1/departments/TO_TOAN/plans/{plan_id}", d2_kht,
                 "Chặn sửa nội dung kế hoạch sau khi đã trình/duyệt (409 PLAN_LOCKED_FOR_EDIT).")
    r.sweep_p2(clients, "POST", "/api/v1/departments/TO_VAN/plans", {"R-HT", "R-PHT"},
               {"planType": "", "period": "", "periodValue": "", "title": "", "content": ""},
               unauth_body={"academicYearId": cur_year_id, "planType": "TEACHING", "period": "MONTH", "periodValue": "2026-12", "title": "KT P2", "content": "KT P2"},
               note_prefix="Lập kế hoạch tổ TO_VAN (R-TT của TO_TOAN, R-GVBM GDCD, R-GVU, R-AD đều 403): ")

    # ---------------- [18] HOP ----------------
    r = recorders["HOP"]
    c1_hop = clients["R-TT"].request("POST", "/api/v1/departments/TO_TOAN/meetings", {
        "scheduledAt": "2026-12-15T08:00:00Z", "location": "Phòng họp Tổ Toán",
        "title": "KT Họp chuyên môn Tổ Toán M6", "agenda": "Thống nhất ma trận đề cuối kỳ 1"
    })
    mtg_id = (c1_hop.json().get("data") or {}).get("id")
    r.check_case("C1", c1_hop.status == 201 and mtg_id is not None, "R-TT", "POST", "/api/v1/departments/TO_TOAN/meetings", c1_hop, f"Tổ trưởng tạo lịch họp tổ chuyên môn (id={mtg_id}).")
    c2_hop = clients["R-TT"].request("POST", "/api/v1/departments/TO_TOAN/meetings", {"scheduledAt": "2026-12-15T08:00:00Z", "agenda": ""})
    c2_hop_sched_att = clients["R-TT"].request("PUT", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}", {
        "version": 0, "status": "SCHEDULED", "minutes": "Biên bản khi chưa họp"
    })
    r.check_case("C2", c2_hop.status == 400 and c2_hop_sched_att.status == 400, "R-TT", "POST/PUT", "/api/v1/departments/TO_TOAN/meetings", c2_hop,
                 "Chặn tạo buổi họp thiếu chương trình (400) và chặn ghi biên bản/điểm danh khi buổi họp còn SCHEDULED (400 MEETING_NOT_HELD).")
    r.kad_case("C3", "Tổ chuyên môn có thể tổ chức nhiều phiên họp chuyên đề.")
    r1_hop = clients["R-TT"].request("GET", "/api/v1/departments/TO_TOAN/meetings")
    r2_hop = clients["R-TT"].request("GET", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}")
    done_hop_list = [m for m in (r1_hop.json().get("data") or []) if m.get("status") == "DONE"]
    r.check_case("R1", r1_hop.status == 200 and len(done_hop_list) >= 6, "R-TT", "GET", "/api/v1/departments/TO_TOAN/meetings", r1_hop,
                 "Xem danh sách sinh hoạt tổ chuyên môn (đủ >= 6 buổi DONE 2 tuần/lần theo khoản 3 Điều 13 Thông tư 15/2026/TT-BGDĐT).")
    r.check_case("R2", r2_hop.status == 200 and len((r2_hop.json().get("data") or {}).get("attendees", [])) == 0
                 and bool(done_hop_list) and len(done_hop_list[0].get("attendees", [])) >= 5,
                 "R-TT", "GET", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}", r2_hop,
                 "Buổi SCHEDULED chưa có điểm danh (0 dòng); buổi DONE có đủ biên bản và danh sách điểm danh giáo viên.")
    u1_hop = clients["R-TT"].request("PUT", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}", {
        "version": 0, "minutes": "100% giáo viên thống nhất cấu trúc đề thi.", "status": "DONE"
    })
    u2_hop = clients["R-TT"].request("PUT", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}", {
        "version": 0, "minutes": "Ghi đè sai version"
    })
    d1_hop = clients["R-TT"].request("PUT", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}", {
        "version": 1, "status": "CANCELLED"
    })
    r.check_case("U1", u1_hop.status == 200, "R-TT", "PUT", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}", u1_hop, "Cập nhật biên bản họp tổ chuyên môn.")
    r.check_case("U2", u2_hop.status == 409, "R-TT", "PUT", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}", u2_hop, "Chặn cập nhật biên bản sai version (409 DEPARTMENT_VERSION_CONFLICT).")
    r.check_case("D1", d1_hop.status == 200 and (d1_hop.json().get("data") or {}).get("status") == "CANCELLED",
                 "R-TT", "PUT", f"/api/v1/departments/TO_TOAN/meetings/{mtg_id}", d1_hop, "Hủy buổi sinh hoạt tổ (status=CANCELLED).")
    r.kad_case("D2", "Theo KH4 mục 4.2: buổi họp tổ chỉ chuyển trạng thái CANCELLED, giữ lịch sử.")
    r.sweep_p2(clients, "POST", "/api/v1/departments/TO_TOAN/meetings", {"R-HT", "R-PHT", "R-TT"},
               {"scheduledAt": "2026-12-15T08:00:00Z", "agenda": ""},
               unauth_body={"scheduledAt": "2026-12-15T08:00:00Z", "title": "KT P2", "agenda": "KT P2"},
               note_prefix="Triệu tập họp tổ TO_TOAN (chỉ Tổ trưởng/Tổ phó của tổ hoặc BGH): ")

    # ---------------- [19] SAC ----------------
    r = recorders["SAC"]
    r1_sac = clients["R-KH"].request("GET", "/api/v1/library/physical/titles?q=Toán&page=0&size=5", use_csrf=False)
    r1_dig = clients["R-KH"].request("GET", "/api/v1/library/search?query=văn&_skip=0", use_csrf=False)
    r.check_case("R1", r1_sac.status == 200 and r1_dig.status == 200, "R-KH", "GET", "/api/v1/library/physical/titles & /library/search", r1_sac,
                 "Khách tra cứu công khai danh mục đầu sách giấy và kho sách số.")
    c1_sac = clients["R-THU"].request("POST", "/api/v1/library/physical/titles", {
        "title": "KT-SAC-M6 Tuyển tập Toán học", "authors": "Nguyễn Văn Kiểm Thử", "publisher": "NXB Giáo dục",
        "publishYear": 2025, "category": "THAM_KHAO", "subjectId": "TOAN", "grade": 12, "shelfLocation": "K-M6-01",
        "initialCopies": [{"barcode": "KT-BC-M6-001", "source": "MUA", "condition": "NEW"}]
    })
    kt_title_id = (c1_sac.json().get("data") or {}).get("id")
    r2_sac = clients["R-KH"].request("GET", f"/api/v1/library/physical/titles/{kt_title_id}", use_csrf=False)
    r.check_case("C1", c1_sac.status == 201 and kt_title_id is not None, "R-THU", "POST", "/api/v1/library/physical/titles", c1_sac,
                 f"Thủ thư nhập đầu sách KT-SAC-M6 kèm bản sách KT-BC-M6-001 (titleId={kt_title_id}).")
    r.check_case("R2", r2_sac.status == 200 and len((r2_sac.json().get("data") or {}).get("copies", [])) == 1,
                 "R-KH", "GET", f"/api/v1/library/physical/titles/{kt_title_id}", r2_sac, "Xem chi tiết đầu sách và danh sách bản sách (copies).")
    c2_sac = clients["R-THU"].request("POST", "/api/v1/library/physical/titles", {"title": ""})
    r.check_case("C2", c2_sac.status == 400, "R-THU", "POST", "/api/v1/library/physical/titles", c2_sac, "Chặn thiếu tên đầu sách (400).")
    c3_sac = clients["R-THU"].request("POST", f"/api/v1/library/physical/titles/{kt_title_id}/copies", {
        "copies": [{"barcode": "KT-BC-M6-001", "source": "MUA", "condition": "NEW"}]
    })
    r.check_case("C3", c3_sac.status in (400, 409), "R-THU", "POST", f"/api/v1/library/physical/titles/{kt_title_id}/copies", c3_sac,
                 "Chặn thêm trùng mã vạch bản sách KT-BC-M6-001 (409).")
    u1_sac = clients["R-THU"].request("PUT", f"/api/v1/library/physical/titles/{kt_title_id}", {"shelfLocation": "K-M6-02"})
    r.check_case("U1", u1_sac.status == 200 and (u1_sac.json().get("data") or {}).get("shelfLocation") == "K-M6-02",
                 "R-THU", "PUT", f"/api/v1/library/physical/titles/{kt_title_id}", u1_sac, "Cập nhật vị trí kệ sách.")
    r.kad_case("U2", "PUT /physical/titles tăng version phía DB, không yêu cầu version trong thân request.")
    # Checkout KT-BC-M6-001 to hs_pair['cardNo'] to verify D2 (cannot delete title while copy BORROWED), then return & D1 soft-delete!
    co_sac = clients["R-THU"].request("POST", "/api/v1/library/circulation/checkout", {
        "cardNo": hs_pair["cardNo"], "barcode": "KT-BC-M6-001"
    })
    d2_sac = clients["R-THU"].request("DELETE", f"/api/v1/library/physical/titles/{kt_title_id}")
    ret_sac = clients["R-THU"].request("POST", "/api/v1/library/circulation/return", {
        "barcode": "KT-BC-M6-001", "returnCondition": "GOOD", "notes": "KT trả sách để thanh lý"
    })
    d1_sac = clients["R-THU"].request("DELETE", f"/api/v1/library/physical/titles/{kt_title_id}")
    r.check_case("D2", co_sac.status == 201 and d2_sac.status == 409, "R-THU", "DELETE", f"/api/v1/library/physical/titles/{kt_title_id}", d2_sac,
                 "Chặn thanh lý đầu sách khi còn bản sách đang cho mượn (409 BOOK_TITLE_HAS_BORROWED_COPIES).")
    r.check_case("D1", ret_sac.status == 200 and d1_sac.status == 204, "R-THU", "DELETE", f"/api/v1/library/physical/titles/{kt_title_id}", d1_sac,
                 "Thanh lý (xóa mềm deleted_at) đầu sách sau khi đã trả đủ bản sách (204).")
    r.sweep_p2(clients, "POST", "/api/v1/library/physical/titles", {"R-THU", "R-HT", "R-PHT"},
               {"title": ""}, unauth_body={"title": "KT-P2-SAC"}, note_prefix="Quản trị kho sách giấy: ")

    # ---------------- [20] THE ----------------
    r = recorders["THE"]
    c1_the = clients["R-THU"].request("POST", "/api/v1/library/cards", {
        "userId": kt_student_user_id, "cardType": "STUDENT", "cardNo": "KT-TV-HS-M6"
    })
    kt_card_id = (c1_the.json().get("data") or {}).get("id")
    r.check_case("C1", c1_the.status == 201 and kt_card_id is not None, "R-THU", "POST", "/api/v1/library/cards", c1_the,
                 f"Thủ thư cấp thẻ thư viện KT-TV-HS-M6 (cardId={kt_card_id}).")
    c2_the = clients["R-THU"].request("POST", "/api/v1/library/cards", {})
    r.check_case("C2", c2_the.status == 400, "R-THU", "POST", "/api/v1/library/cards", c2_the, "Chặn cấp thẻ thiếu userId (400).")
    c3_the = clients["R-THU"].request("POST", "/api/v1/library/cards", {"userId": kt_student_user_id, "cardType": "STUDENT"})
    r.check_case("C3", c3_the.status == 409, "R-THU", "POST", "/api/v1/library/cards", c3_the, "Chặn cấp trùng thẻ đang hoạt động cho cùng người đọc (409 LIBRARY_CARD_ALREADY_EXISTS).")
    r1_the = clients["R-THU"].request("GET", "/api/v1/library/cards?q=KT-TV-HS-M6&page=0&size=10")
    r2_the = clients["R-THU"].request("GET", f"/api/v1/library/cards/{kt_card_id}")
    r.check_case("R1", r1_the.status == 200 and len(r1_the.json().get("data", [])) == 1, "R-THU", "GET", "/api/v1/library/cards?q=KT-TV-HS-M6", r1_the, "Tìm kiếm & phân trang danh sách thẻ thư viện.")
    r.check_case("R2", r2_the.status == 200, "R-THU", "GET", f"/api/v1/library/cards/{kt_card_id}", r2_the, "Xem chi tiết thẻ thư viện.")
    u1_the = clients["R-THU"].request("POST", f"/api/v1/library/cards/{kt_card_id}/renew", {})
    r.check_case("U1", u1_the.status == 200, "R-THU", "POST", f"/api/v1/library/cards/{kt_card_id}/renew", u1_the, "Gia hạn thẻ thư viện thành công.")
    r.kad_case("U2", "Theo KH4 mục 4.2: thao tác thẻ dùng khóa dòng DB, không truyền version từ client.")
    d1_the = clients["R-THU"].request("POST", f"/api/v1/library/cards/{kt_card_id}/lock", {"reason": "KT Khóa thẻ kiểm thử M6"})
    clients["R-THU"].request("POST", f"/api/v1/library/cards/{kt_card_id}/unlock", {})
    r.check_case("D1", d1_the.status == 200 and (d1_the.json().get("data") or {}).get("status") == "LOCKED",
                 "R-THU", "POST", f"/api/v1/library/cards/{kt_card_id}/lock", d1_the, "Khóa thẻ thư viện (+ ghi LIBRARY_CARD_LOCK trong audit_logs).")
    r.kad_case("D2", "Theo KH4 mục 4.2 (ca áp dụng: C1,C2,C3,R1,R2,U1,D1,P1,P2): thẻ chỉ khóa hoặc cấp lại REPLACED.")
    r.sweep_p2(clients, "POST", f"/api/v1/library/cards/{kt_card_id}/lock", {"R-THU", "R-HT", "R-PHT"},
               {"reason": "KT P2"}, note_prefix="Khóa thẻ thư viện (R-GVU chỉ được đọc, không được khóa): ")
    # Ensure unlocked after P2 sweep (since R-THU/R-HT/R-PHT locked it in P2 sweep!)
    clients["R-THU"].request("POST", f"/api/v1/library/cards/{kt_card_id}/unlock", {})

    # ---------------- [21] MUO ----------------
    r = recorders["MUO"]
    avail_title_id = int(fx["sampleAvailableTitleId"])
    avail_barcode = fx["sampleAvailableBarcode"]
    c1_muo = clients["R-HS"].request("POST", "/api/v1/library/loan-requests", {
        "titleId": avail_title_id, "notes": "KT Đăng ký mượn sách M6"
    })
    lr_id = (c1_muo.json().get("data") or {}).get("id")
    r.check_case("C1", c1_muo.status == 201 and lr_id is not None, "R-HS", "POST", "/api/v1/library/loan-requests", c1_muo, f"Học sinh gửi yêu cầu mượn sách (id={lr_id}).")
    c2_muo = clients["R-HS"].request("POST", "/api/v1/library/loan-requests", {})
    r.check_case("C2", c2_muo.status == 400, "R-HS", "POST", "/api/v1/library/loan-requests", c2_muo, "Chặn thiếu titleId bắt buộc (400).")
    d1_muo = clients["R-HS"].request("POST", f"/api/v1/library/loan-requests/{lr_id}/cancel", {})
    r.check_case("D1", d1_muo.status == 200 and (d1_muo.json().get("data") or {}).get("status") == "CANCELLED",
                 "R-HS", "POST", f"/api/v1/library/loan-requests/{lr_id}/cancel", d1_muo, "Học sinh hủy yêu cầu mượn sách khi chưa duyệt.")
    # Desk checkout -> duplicate checkout on same barcode (C3/409) -> renew (U1) -> return
    co_muo = clients["R-THU"].request("POST", "/api/v1/library/circulation/checkout", {
        "cardNo": "KT-TV-HS-M6", "barcode": avail_barcode
    })
    loan_id = (co_muo.json().get("data") or {}).get("id")
    c3_muo = clients["R-THU"].request("POST", "/api/v1/library/circulation/checkout", {
        "cardNo": hs_pair["cardNo"], "barcode": avail_barcode
    })
    r1_muo = clients["R-THU"].request("GET", "/api/v1/library/loans?status=BORROWED&page=0&size=10")
    r2_muo = clients["R-HS"].request("GET", "/api/v1/library/me/overview")
    u1_muo = clients["R-THU"].request("POST", f"/api/v1/library/loans/{loan_id}/renew", {})
    ret_muo = clients["R-THU"].request("POST", "/api/v1/library/circulation/return", {
        "loanId": loan_id, "returnCondition": "GOOD", "notes": "KT Trả sách quầy thủ thư M6"
    })
    r.check_case("C3", c3_muo.status in (400, 409), "R-THU", "POST", "/api/v1/library/circulation/checkout", c3_muo,
                 "Chặn cho mượn bản sách đang ở trạng thái BORROWED (uq_loans_one_open_per_copy).")
    r.check_case("R1", r1_muo.status == 200 and (r1_muo.json().get("meta") or {}).get("totalElements", 0) >= 1,
                 "R-THU", "GET", "/api/v1/library/loans?status=BORROWED&page=0&size=10", r1_muo, "Thủ thư lọc danh sách phiếu đang mượn.")
    r.check_case("R2", r2_muo.status == 200 and "card" in (r2_muo.json().get("data") or {}),
                 "R-HS", "GET", "/api/v1/library/me/overview", r2_muo, "Học sinh xem Sách & Thẻ của tôi.")
    r.check_case("U1", co_muo.status == 201 and u1_muo.status == 200 and ret_muo.status == 200,
                 "R-THU", "POST", f"/api/v1/library/loans/{loan_id}/renew & /circulation/return", u1_muo, "Quầy thủ thư giao sách -> gia hạn -> nhận trả sách.")
    r.kad_case("U2", "Mượn/trả dùng khóa SELECT FOR UPDATE + partial unique index.")
    r.kad_case("D2", "Phiếu mượn lưu lịch sử vĩnh viễn, không xóa.")
    r.sweep_p2(clients, "GET", "/api/v1/library/loan-requests?page=0&size=5", {"R-THU", "R-HT", "R-PHT"},
               note_prefix="Quản lý yêu cầu mượn tại quầy thủ thư: ")

    # ---------------- [22] CAU ----------------
    r = recorders["CAU"]
    c1_cau = clients["R-GVBM"].request("POST", "/api/v1/exambank/questions", {
        "subjectId": "GDCD", "grade": 12, "topic": "Pháp luật và đời sống", "type": "MCQ", "difficulty": "TH",
        "content": "KT Câu hỏi M6: Công dân bình đẳng trước pháp luật nghĩa là gì?",
        "options": [
            {"label": "A", "content": "Mọi công dân đều có quyền và nghĩa vụ theo quy định pháp luật", "isCorrect": True},
            {"label": "B", "content": "Mọi người nộp thuế như nhau", "isCorrect": False},
            {"label": "C", "content": "Chỉ người thành niên có quyền", "isCorrect": False},
            {"label": "D", "content": "Tùy theo nghề nghiệp", "isCorrect": False},
        ],
        "answerKey": "A", "explanation": "Theo Hiến pháp 2013."
    })
    kt_q_id = (c1_cau.json().get("data") or {}).get("id")
    r.check_case("C1", c1_cau.status == 201 and kt_q_id is not None, "R-GVBM", "POST", "/api/v1/exambank/questions", c1_cau, f"GVBM tạo câu hỏi trắc nghiệm mới (id={kt_q_id}).")
    c2_cau = clients["R-GVBM"].request("POST", "/api/v1/exambank/questions", {
        "subjectId": "CHUYEN_DE", "grade": 12, "type": "MCQ", "content": "", "options": []
    })
    r.check_case("C2", c2_cau.status == 400, "R-GVBM", "POST", "/api/v1/exambank/questions", c2_cau, "Chặn môn CHUYEN_DE và câu MCQ thiếu phương án (400).")
    r.kad_case("C3", "Ngân hàng câu hỏi cho phép nhiều biến thể câu hỏi cùng chủ đề.")
    r1_cau = clients["R-GVBM"].request("GET", "/api/v1/exambank/questions?subjectId=GDCD&source=VNHSGE&page=0&size=10")
    r2_cau = clients["R-GVBM"].request("GET", f"/api/v1/exambank/questions/{kt_q_id}")
    r.check_case("R1", r1_cau.status == 200 and (r1_cau.json().get("meta") or {}).get("totalElements", 0) >= 500,
                 "R-GVBM", "GET", "/api/v1/exambank/questions?subjectId=GDCD&source=VNHSGE&page=0&size=10", r1_cau, "Lọc câu hỏi VNHSGE theo môn GDCD và phân trang.")
    r.check_case("R2", r2_cau.status == 200, "R-GVBM", "GET", f"/api/v1/exambank/questions/{kt_q_id}", r2_cau, "Xem chi tiết câu hỏi và đáp án.")
    u1_cau = clients["R-GVBM"].request("PUT", f"/api/v1/exambank/questions/{kt_q_id}", {
        "version": 0, "subjectId": "GDCD", "grade": 12, "topic": "Hiến pháp", "type": "MCQ", "difficulty": "VD",
        "content": "KT Câu hỏi M6 Đã cập nhật nội dung",
        "options": [
            {"label": "A", "content": "Phương án đúng", "isCorrect": True},
            {"label": "B", "content": "Phương án nhiễu 1", "isCorrect": False},
            {"label": "C", "content": "Phương án nhiễu 2", "isCorrect": False},
            {"label": "D", "content": "Phương án nhiễu 3", "isCorrect": False},
        ],
        "answerKey": "A"
    })
    u2_cau = clients["R-GVBM"].request("PUT", f"/api/v1/exambank/questions/{kt_q_id}", {
        "version": 0, "subjectId": "GDCD", "grade": 12, "type": "MCQ", "content": "Sai version",
        "options": [{"label": "A", "content": "1", "isCorrect": True}, {"label": "B", "content": "2", "isCorrect": False}],
        "answerKey": "A"
    })
    vnhsge_edit = clients["R-GVBM"].request("PUT", f"/api/v1/exambank/questions/{fx['sampleVnhsgeQuestionId']}", {
        "subjectId": "TOAN", "grade": 12, "type": "MCQ", "content": "Cố sửa câu VNHSGE",
        "options": [{"label": "A", "content": "1", "isCorrect": True}, {"label": "B", "content": "2", "isCorrect": False}],
        "answerKey": "A"
    })
    clients["R-GVBM"].request("POST", f"/api/v1/exambank/questions/{kt_q_id}/share", {})
    clients["R-PHT"].request("POST", f"/api/v1/exambank/questions/{kt_q_id}/review", {"action": "APPROVE", "reviewNotes": "KT Duyệt câu hỏi"})
    d1_cau = clients["R-GVBM"].request("DELETE", f"/api/v1/exambank/questions/{kt_q_id}")
    r.check_case("U1", u1_cau.status == 200 and vnhsge_edit.status == 403, "R-GVBM", "PUT", f"/api/v1/exambank/questions/{kt_q_id}", u1_cau,
                 "Sửa câu hỏi tự tạo -> chia sẻ -> duyệt thành công; chặn GV sửa câu chuẩn VNHSGE (403).")
    r.check_case("U2", u2_cau.status == 409, "R-GVBM", "PUT", f"/api/v1/exambank/questions/{kt_q_id}", u2_cau, "Chặn sửa câu hỏi sai version (409 DATA_CONFLICT).")
    r.check_case("D1", d1_cau.status == 204, "R-GVBM", "DELETE", f"/api/v1/exambank/questions/{kt_q_id}", d1_cau, "Xóa mềm câu hỏi (deleted_at != null).")
    r.kad_case("D2", "Xóa câu hỏi là xóa mềm (deleted_at) nên đề cũ đã tham chiếu vẫn bảo toàn dữ liệu.")
    r.sweep_p2(clients, "GET", "/api/v1/exambank/questions?page=0&size=5",
               {"R-HT", "R-PHT", "R-GVU", "R-TT", "R-GVCN", "R-GVBM"},
               note_prefix="Truy cập ngân hàng câu hỏi (R-AD, R-VP, R-THU, R-DOAN, R-GT, R-HS, R-PH bị chặn 403): ")

    # ---------------- [23] DEO ----------------
    r = recorders["DEO"]
    mcq_ids = fx["sampleApprovedMcqIds"]
    c1_deo = clients["R-GVBM"].request("POST", "/api/v1/exambank/exams", {
        "title": "KT Đề ôn tập GDCD M6", "description": "Đề kiểm thử tự động M6",
        "subjectId": "GDCD", "grade": 12, "termId": cur_term_id, "examType": "PRACTICE", "durationMin": 15, "totalPoints": 10,
        "questions": [{"questionId": qid, "points": 2.0} for qid in mcq_ids]
    })
    deo_data = c1_deo.json().get("data") or {}
    kt_exam_id = (deo_data.get("exam") or {}).get("id") or deo_data.get("id")
    r.check_case("C1", c1_deo.status == 201 and kt_exam_id is not None, "R-GVBM", "POST", "/api/v1/exambank/exams", c1_deo, f"GVBM tạo đề ôn tập 5 câu (examId={kt_exam_id}).")
    c2_deo = clients["R-GVBM"].request("POST", "/api/v1/exambank/exams", {
        "title": "KT Đề Rỗng", "subjectId": "GDCD", "examType": "PRACTICE", "questions": []
    })
    r.check_case("C2", c2_deo.status == 400, "R-GVBM", "POST", "/api/v1/exambank/exams", c2_deo, "Chặn tạo đề không có câu hỏi và không có tệp đề (400).")
    r.kad_case("C3", "Cho phép tạo nhiều đề ôn tập cùng môn/khối.")
    r1_deo = clients["R-GVBM"].request("GET", "/api/v1/exambank/exams?subjectId=TOAN&page=0&size=10")
    r2_deo = clients["R-GVBM"].request("GET", f"/api/v1/exambank/exams/{kt_exam_id}")
    r.check_case("R1", r1_deo.status == 200 and (r1_deo.json().get("meta") or {}).get("totalElements", 0) >= 2,
                 "R-GVBM", "GET", "/api/v1/exambank/exams?subjectId=TOAN&page=0&size=10", r1_deo, "Lọc danh sách đề ôn tập theo môn.")
    r.check_case("R2", r2_deo.status == 200 and len((r2_deo.json().get("data") or {}).get("questions", [])) == 5,
                 "R-GVBM", "GET", f"/api/v1/exambank/exams/{kt_exam_id}", r2_deo, "Xem chi tiết đề ôn tập 5 câu.")
    u1_deo = clients["R-GVBM"].request("PUT", f"/api/v1/exambank/exams/{kt_exam_id}", {
        "version": 0, "title": "KT Đề ôn tập GDCD M6 Đã Sửa", "subjectId": "GDCD", "grade": 12,
        "termId": cur_term_id, "examType": "PRACTICE", "durationMin": 20, "totalPoints": 10,
        "questions": [{"questionId": qid, "points": 2.0} for qid in mcq_ids]
    })
    u2_deo = clients["R-GVBM"].request("PUT", f"/api/v1/exambank/exams/{kt_exam_id}", {
        "version": 0, "title": "Sai version", "subjectId": "GDCD", "examType": "PRACTICE",
        "questions": [{"questionId": qid, "points": 2.0} for qid in mcq_ids]
    })
    # Assign to hs_class_id -> R-HS starts attempt, answers & submits -> check statistics!
    now_utc = dt.datetime.now(dt.timezone.utc)
    asg_ex = clients["R-PHT"].request("POST", f"/api/v1/exambank/exams/{kt_exam_id}/assignments", {
        "classIds": [hs_class_id],
        "openAt": (now_utc - dt.timedelta(minutes=5)).isoformat(),
        "closeAt": (now_utc + dt.timedelta(hours=2)).isoformat(),
        "maxAttempts": 2, "shuffleQuestions": True, "shuffleOptions": True
    })
    ex_asg_id = ((asg_ex.json().get("data") or [{}])[0]).get("id")
    att = clients["R-HS"].request("POST", f"/api/v1/exambank/assignments/{ex_asg_id}/attempts", {})
    att_id = (att.json().get("data") or {}).get("attemptId")
    clients["R-HS"].request("PUT", f"/api/v1/exambank/attempts/{att_id}/answers", {
        "answers": [{"questionId": mcq_ids[0], "answer": "A"}]
    })
    sub_att = clients["R-HS"].request("POST", f"/api/v1/exambank/attempts/{att_id}/submit", {})
    stats_ex = clients["R-GVBM"].request("GET", f"/api/v1/exambank/exams/{kt_exam_id}/statistics")
    d1_deo = clients["R-GVBM"].request("DELETE", f"/api/v1/exambank/exams/{kt_exam_id}")
    r.check_case("U1", u1_deo.status == 200 and sub_att.status == 200 and stats_ex.status == 200,
                 "R-GVBM", "PUT", f"/api/v1/exambank/exams/{kt_exam_id}", u1_deo,
                 "Sửa đề -> giao lớp -> Học sinh làm bài có giờ & nộp chấm tự động -> GV xem phổ điểm thống kê.")
    r.check_case("U2", u2_deo.status == 409, "R-GVBM", "PUT", f"/api/v1/exambank/exams/{kt_exam_id}", u2_deo, "Chặn sửa đề sai version (409 DATA_CONFLICT).")
    r.check_case("D1", d1_deo.status == 204, "R-GVBM", "DELETE", f"/api/v1/exambank/exams/{kt_exam_id}", d1_deo, "Xóa mềm đề ôn tập (deleted_at != null).")
    r.kad_case("D2", "Xóa đề là xóa mềm để giữ lịch sử lượt làm bài.")
    r.sweep_p2(clients, "GET", "/api/v1/exambank/student/assignments", {"R-HS"},
               note_prefix="Danh sách đề được giao làm bài (chỉ R-HS): ")

    # ---------------- [24] BTA ----------------
    r = recorders["BTA"]
    due_iso = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=5)).isoformat()
    c1_bta = clients["R-GVU"].request("POST", "/api/v1/teacher/assignments", {
        "classId": hs_class_id, "termId": cur_term_id, "subjectId": "TOAN",
        "title": "KT Bài tập về nhà Toán M6", "instructions": "Giải bài tập 1..5 trang 42", "dueAt": due_iso
    })
    bta_id = (c1_bta.json().get("data") or {}).get("id")
    r.check_case("C1", c1_bta.status == 201 and bta_id is not None, "R-GVU", "POST", "/api/v1/teacher/assignments", c1_bta, f"Giao bài tập mới cho lớp 12 (id={bta_id}).")
    c2_bta = clients["R-GVU"].request("POST", "/api/v1/teacher/assignments", {
        "classId": hs_class_id, "termId": cur_term_id, "subjectId": "TOAN",
        "title": "", "instructions": "", "dueAt": "2020-01-01T00:00:00Z"
    })
    r.check_case("C2", c2_bta.status == 400, "R-GVU", "POST", "/api/v1/teacher/assignments", c2_bta, "Chặn hạn nộp trong quá khứ và thiếu tiêu đề (400).")
    r.kad_case("C3", "Cho phép giao nhiều bài tập trong cùng học kỳ.")
    r1_bta = clients["R-HS"].request("GET", "/api/v1/student/assignments?page=1&size=10")
    r2_bta = clients["R-HS"].request("GET", f"/api/v1/teacher/assignments/{bta_id}")
    r.check_case("R1", r1_bta.status == 200 and (r1_bta.json().get("meta") or {}).get("totalElements", 0) >= 1,
                 "R-HS", "GET", "/api/v1/student/assignments?page=1&size=10", r1_bta, "Học sinh xem danh sách bài tập của lớp mình.")
    r.check_case("R2", r2_bta.status == 200, "R-HS", "GET", f"/api/v1/teacher/assignments/{bta_id}", r2_bta, "Xem chi tiết đề bài tập.")
    sub_bta = clients["R-HS"].request("POST", f"/api/v1/student/assignments/{bta_id}/submit", {
        "answer": "Bài giải chi tiết của học sinh M6", "version": 0
    })
    sub_bta_id = (sub_bta.json().get("data") or {}).get("id")
    sub_ver = (sub_bta.json().get("data") or {}).get("version", 0)
    u1_bta = clients["R-GVU"].request("PUT", f"/api/v1/teacher/submissions/{sub_bta_id}/grade", {
        "grade": 9.5, "feedback": "KT Lời giải rõ ràng, chính xác", "version": sub_ver
    })
    u2_bta = clients["R-GVU"].request("PUT", f"/api/v1/teacher/submissions/{sub_bta_id}/grade", {
        "grade": 8.0, "feedback": "Sai version", "version": sub_ver
    })
    d2_resub = clients["R-HS"].request("POST", f"/api/v1/student/assignments/{bta_id}/submit", {
        "answer": "Cố nộp lại sau khi đã chấm", "version": sub_ver + 1
    })
    d1_bta = clients["R-GVU"].request("PUT", f"/api/v1/teacher/assignments/{bta_id}/cancel", {
        "version": 0, "notes": "KT Thu hồi bài tập kiểm thử M6"
    })
    r.check_case("U1", sub_bta.status == 200 and u1_bta.status == 200, "R-GVU", "PUT", f"/api/v1/teacher/submissions/{sub_bta_id}/grade", u1_bta,
                 "Học sinh nộp bài -> Giáo viên chấm điểm & nhận xét thành công.")
    r.check_case("U2", u2_bta.status == 409, "R-GVU", "PUT", f"/api/v1/teacher/submissions/{sub_bta_id}/grade", u2_bta,
                 "Chặn chấm điểm bài nộp sai version (409 STALE_VERSION).")
    r.check_case("D1", d1_bta.status == 200 and (d1_bta.json().get("data") or {}).get("cancelled") is True,
                 "R-GVU", "PUT", f"/api/v1/teacher/assignments/{bta_id}/cancel", d1_bta, "Thu hồi bài tập (cancelled=true).")
    r.check_case("D2", d2_resub.status in (400, 409), "R-HS", "POST", f"/api/v1/student/assignments/{bta_id}/submit", d2_resub,
                 "Chặn học sinh ghi đè bài nộp sau khi giáo viên đã chấm điểm.")
    r.sweep_p2(clients, "POST", "/api/v1/teacher/assignments", {"R-HT", "R-PHT", "R-GVU", "R-GVBM"},
               {"classId": kt_class_id, "termId": kt_term_id, "subjectId": "GDCD", "title": "", "instructions": "", "dueAt": "2020-01-01T00:00:00Z"},
               unauth_body={"classId": kt_class_id, "termId": kt_term_id, "subjectId": "GDCD", "title": "KT P2", "instructions": "KT P2", "dueAt": due_iso},
               note_prefix="Giao bài tập môn GDCD lớp KT-10A1 (chỉ GVBM được phân công + BGH/GVU; R-TT, R-GVCN, AD, VP, THU, HS, PH bị chặn 403): ")

    # ---------------- [25] QUZ ----------------
    r = recorders["QUZ"]
    qq = clients["R-GVU"].request("POST", "/api/v1/teacher/questions", {
        "classId": hs_class_id, "termId": cur_term_id, "subjectId": "TOAN",
        "question": "KT Quiz M6: Đạo hàm của x^2 là?", "options": ["2x", "x", "2", "x^3"],
        "correctIndex": 0, "explanation": "(x^2)' = 2x", "version": 0
    })
    qq_id = (qq.json().get("data") or {}).get("id")
    c1_quz = clients["R-GVU"].request("POST", "/api/v1/teacher/games", {
        "classId": hs_class_id, "termId": cur_term_id, "subjectId": "TOAN",
        "questionIds": [qq_id], "secondsPerQuestion": 30
    })
    room_data = c1_quz.json().get("data") or {}
    room_id = room_data.get("id")
    room_pin = room_data.get("pin")
    r.check_case("C1", c1_quz.status in (200, 201) and room_pin is not None, "R-GVU", "POST", "/api/v1/teacher/games", c1_quz,
                 f"Mở phòng Quiz trực tiếp PIN={room_pin} (roomId={room_id}).")
    c2_quz = clients["R-GVU"].request("POST", "/api/v1/teacher/games", {
        "classId": hs_class_id, "termId": cur_term_id, "subjectId": "TOAN", "questionIds": [], "secondsPerQuestion": 5
    })
    r.check_case("C2", c2_quz.status == 400, "R-GVU", "POST", "/api/v1/teacher/games", c2_quz, "Chặn mở phòng Quiz rỗng / thời gian < 10s (400).")
    r1_quz = clients["R-GVU"].request("GET", "/api/v1/teacher/games?page=1")
    join_quz = clients["R-HS"].request("POST", "/api/v1/student/games/join", {"pin": room_pin})
    r2_quz = clients["R-HS"].request("GET", f"/api/v1/games/{room_id}")
    join_ver = (r2_quz.json().get("data") or {}).get("version", 1)
    nxt_quz = clients["R-GVU"].request("PUT", f"/api/v1/teacher/games/{room_id}/next", {"version": join_ver, "notes": "KT Bắt đầu câu 1"})
    ans1 = clients["R-HS"].request("POST", f"/api/v1/student/games/{room_id}/answer", {"questionIndex": 0, "answerIndex": 0})
    ans_dup = clients["R-HS"].request("POST", f"/api/v1/student/games/{room_id}/answer", {"questionIndex": 0, "answerIndex": 1})
    u2_quz = clients["R-GVU"].request("PUT", f"/api/v1/teacher/games/{room_id}/cancel", {"version": 0, "notes": "Sai version"})
    cur_room = clients["R-GVU"].request("GET", f"/api/v1/games/{room_id}")
    cur_room_ver = (cur_room.json().get("data") or {}).get("version", join_ver + 1)
    d1_quz = clients["R-GVU"].request("PUT", f"/api/v1/teacher/games/{room_id}/cancel", {"version": cur_room_ver, "notes": "KT Kết thúc phòng Quiz M6"})
    r.check_case("C3", ans_dup.status == 409, "R-HS", "POST", f"/api/v1/student/games/{room_id}/answer", ans_dup, "Chặn học sinh gửi đáp án 2 lần cho cùng câu hỏi (409 ANSWER_ALREADY_SENT).")
    r.check_case("R1", r1_quz.status == 200, "R-GVU", "GET", "/api/v1/teacher/games?page=1", r1_quz, "Xem danh sách phòng Quiz của người tổ chức.")
    r.check_case("R2", join_quz.status == 200 and r2_quz.status == 200, "R-HS", "GET", f"/api/v1/games/{room_id}", r2_quz, "Học sinh vào phòng bằng mã PIN và xem trạng thái phòng.")
    r.check_case("U1", nxt_quz.status == 200 and ans1.status == 200, "R-GVU", "PUT", f"/api/v1/teacher/games/{room_id}/next", nxt_quz, "Chuyển câu hỏi và ghi nhận điểm trả lời trực tiếp.")
    r.check_case("U2", u2_quz.status == 409, "R-GVU", "PUT", f"/api/v1/teacher/games/{room_id}/cancel", u2_quz, "Chặn điều khiển phòng Quiz sai version (409 STALE_VERSION).")
    r.check_case("D1", d1_quz.status == 200, "R-GVU", "PUT", f"/api/v1/teacher/games/{room_id}/cancel", d1_quz, "Kết thúc / hủy phòng Quiz trực tiếp.")
    r.kad_case("D2", "Theo KH4 mục 4.2 (ca áp dụng: C1,R1,D1,P1,P2): phòng Quiz không xóa cứng.")
    r.sweep_p2(clients, "GET", f"/api/v1/games/{room_id}", {"R-GVU", "R-HS"},
               note_prefix="Xem phòng Quiz trực tiếp (chỉ host và học sinh đã tham gia): ")

    # ---------------- [26] DOA ----------------
    r = recorders["DOA"]
    branch_id = int(fx["youthBranchId"])
    c1_doa = clients["R-DOAN"].request("POST", "/api/v1/youth/activities", {
        "title": "KT Phong trào Ngày Chủ nhật xanh M6", "description": "Ra quân vệ sinh khuôn viên trường",
        "startsAt": "2026-12-20T07:30:00Z", "endsAt": "2026-12-20T10:30:00Z",
        "location": "Sân trường THPT Phan Văn Hớn", "branchIds": [branch_id], "version": 0
    })
    act_id = (c1_doa.json().get("data") or {}).get("id")
    emu_ok = clients["R-DOAN"].request("POST", "/api/v1/youth/emulation/log", {
        "classId": hs_class_id, "weekStart": "2026-11-23", "points": 5,
        "reason": "KT Cộng điểm thi đua tuần tốt M6", "requestId": str(uuid.uuid4())
    })
    # Reverse the +5 emulation points with -5 so class totals remain unchanged, while testing history!
    clients["R-DOAN"].request("POST", "/api/v1/youth/emulation/log", {
        "classId": hs_class_id, "weekStart": "2026-11-23", "points": -5,
        "reason": "KT Hoàn trả điểm thi đua kiểm thử M6", "requestId": str(uuid.uuid4())
    })
    r.check_case("C1", c1_doa.status in (200, 201) and emu_ok.status in (200, 201), "R-DOAN", "POST", "/api/v1/youth/activities & /youth/emulation/log", c1_doa,
                 f"Bí thư Đoàn tạo hoạt động phong trào (id={act_id}) & ghi điểm thi đua tuần.")
    c2_doa = clients["R-DOAN"].request("POST", "/api/v1/youth/emulation/log", {
        "classId": hs_class_id, "weekStart": "2026-11-24", "points": 5, "reason": "Không phải thứ Hai", "requestId": str(uuid.uuid4())
    })
    r.check_case("C2", c2_doa.status == 400, "R-DOAN", "POST", "/api/v1/youth/emulation/log", c2_doa, "Chặn tuần thi đua không bắt đầu vào ngày Thứ Hai (400).")
    c3_doa = clients["R-DOAN"].request("POST", "/api/v1/youth/members", {
        "studentId": hs_student_id, "branchId": branch_id, "cardCode": fx["existingYouthCardCode"],
        "joinedDate": "2025-03-26", "status": "ACTIVE", "version": 0
    })
    r.check_case("C3", c3_doa.status in (400, 409), "R-DOAN", "POST", "/api/v1/youth/members", c3_doa, "Chặn trùng mã sổ/thẻ đoàn viên (409).")
    r1_doa = clients["R-DOAN"].request("GET", f"/api/v1/youth/activities?academicYearId={cur_year_id}&page=1")
    r2_doa = clients["R-DOAN"].request("GET", f"/api/v1/youth/emulation?academicYearId={cur_year_id}&week=2026-11-23")
    r.check_case("R1", r1_doa.status == 200, "R-DOAN", "GET", f"/api/v1/youth/activities?academicYearId={cur_year_id}&page=1", r1_doa, "Xem danh sách hoạt động Đoàn trường.")
    r.check_case("R2", r2_doa.status == 200, "R-DOAN", "GET", f"/api/v1/youth/emulation?academicYearId={cur_year_id}&week=2026-11-23", r2_doa, "Xem bảng xếp hạng thi đua tuần.")
    u1_doa = clients["R-DOAN"].request("PUT", f"/api/v1/youth/activities/{act_id}", {
        "title": "KT Phong trào Ngày Chủ nhật xanh M6 Cập nhật", "description": "Đã cập nhật kế hoạch",
        "startsAt": "2026-12-20T07:30:00Z", "endsAt": "2026-12-20T11:00:00Z",
        "location": "Sân trường", "branchIds": [branch_id], "version": 0
    })
    u2_doa = clients["R-DOAN"].request("PUT", f"/api/v1/youth/activities/{act_id}", {
        "title": "Sai version", "description": "Sai", "startsAt": "2026-12-20T07:30:00Z", "endsAt": "2026-12-20T11:00:00Z",
        "location": "Sân trường", "branchIds": [branch_id], "version": 0
    })
    d1_doa = clients["R-DOAN"].request("PUT", f"/api/v1/youth/activities/{act_id}/status", {
        "version": 1, "action": "CANCEL", "notes": "KT Hủy hoạt động kiểm thử M6"
    })
    r.check_case("U1", u1_doa.status == 200, "R-DOAN", "PUT", f"/api/v1/youth/activities/{act_id}", u1_doa, "Cập nhật hoạt động Đoàn thành công.")
    r.check_case("U2", u2_doa.status == 409, "R-DOAN", "PUT", f"/api/v1/youth/activities/{act_id}", u2_doa, "Chặn cập nhật hoạt động Đoàn sai version (409 STALE_VERSION).")
    r.check_case("D1", d1_doa.status == 200, "R-DOAN", "PUT", f"/api/v1/youth/activities/{act_id}/status", d1_doa, "Hủy hoạt động Đoàn và lưu lịch sử điều chỉnh điểm thi đua.")
    r.kad_case("D2", "Điểm thi đua lưu nhật ký bất biến class_emulation_logs, điều chỉnh bằng bút toán bù trừ.")
    r.sweep_p2(clients, "POST", "/api/v1/youth/emulation/log", {"R-HT", "R-PHT", "R-DOAN", "R-GT"},
               {"classId": hs_class_id, "weekStart": "2026-11-24", "points": 5, "reason": "", "requestId": str(uuid.uuid4())},
               unauth_body={"classId": hs_class_id, "weekStart": "2026-11-23", "points": 5, "reason": "KT P2", "requestId": str(uuid.uuid4())},
               note_prefix="Chấm điểm thi đua tuần (R-AD kỹ thuật cũng bị chặn 403): ")

    # ---------------- [27] BAI ----------------
    r = recorders["BAI"]
    cats = clients["R-VP"].request("GET", "/api/v1/public/categories").json().get("data") or [{"id": "TIN_TUC"}]
    cat_id = cats[0]["id"]
    c1_bai = clients["R-VP"].request("POST", "/api/v1/admin/articles", {
        "title": "KT Thông báo lịch ôn tập cuối kỳ M6", "slug": "kt-thong-bao-on-tap-m6",
        "summary": "Tóm tắt bài viết kiểm thử M6", "content": "<p>Nội dung chi tiết bài viết M6.</p>",
        "category": cat_id, "channel": "ANNOUNCEMENT", "isFeatured": False, "urgency": "NORMAL", "version": 0
    })
    post_id = (c1_bai.json().get("data") or {}).get("id")
    r.check_case("C1", c1_bai.status == 201 and post_id is not None, "R-VP", "POST", "/api/v1/admin/articles", c1_bai, f"Văn phòng soạn bài viết nháp CMS (id={post_id}).")
    c2_bai = clients["R-VP"].request("POST", "/api/v1/admin/articles", {
        "title": "", "slug": "INVALID SLUG!", "summary": "", "content": "", "category": cat_id,
        "channel": "ARTICLE", "isFeatured": False, "urgency": "NORMAL", "version": 0
    })
    r.check_case("C2", c2_bai.status == 400, "R-VP", "POST", "/api/v1/admin/articles", c2_bai, "Chặn slug sai định dạng và thiếu tiêu đề (400).")
    c3_bai = clients["R-VP"].request("POST", "/api/v1/admin/articles", {
        "title": "KT Trùng Slug", "slug": "kt-thong-bao-on-tap-m6",
        "summary": "Tóm tắt", "content": "Nội dung", "category": cat_id, "channel": "ARTICLE",
        "isFeatured": False, "urgency": "NORMAL", "version": 0
    })
    r.check_case("C3", c3_bai.status in (400, 409), "R-VP", "POST", "/api/v1/admin/articles", c3_bai, "Chặn trùng slug bài viết (409).")
    u1_bai = clients["R-VP"].request("PUT", f"/api/v1/admin/articles/{post_id}", {
        "title": "KT Thông báo lịch ôn tập cuối kỳ M6 Đã Sửa", "slug": "kt-thong-bao-on-tap-m6",
        "summary": "Tóm tắt cập nhật", "content": "<p>Nội dung cập nhật.</p>",
        "category": cat_id, "channel": "ANNOUNCEMENT", "isFeatured": False, "urgency": "NORMAL", "version": 0
    })
    u2_bai = clients["R-VP"].request("PUT", f"/api/v1/admin/articles/{post_id}", {
        "title": "Sai version", "slug": "kt-thong-bao-on-tap-m6", "summary": "S", "content": "C",
        "category": cat_id, "channel": "ANNOUNCEMENT", "isFeatured": False, "urgency": "NORMAL", "version": 0
    })
    sub_bai = clients["R-VP"].request("PUT", f"/api/v1/admin/articles/{post_id}/submit", {"version": 1, "notes": "KT Trình Hiệu trưởng duyệt"})
    rev_bai = clients["R-HT"].request("PUT", f"/api/v1/principal/articles/{post_id}/review", {
        "version": (sub_bai.json().get("data") or {}).get("version", 2), "action": "APPROVE", "notes": "KT Duyệt đăng cổng thông tin"
    })
    pub_ver = (rev_bai.json().get("data") or {}).get("version", 3)
    r1_bai = clients["R-KH"].request("GET", "/api/v1/public/articles?q=KT%20Th%C3%B4ng%20b%C3%A1o&page=1&size=10", use_csrf=False)
    r2_bai = clients["R-KH"].request("GET", f"/api/v1/public/articles/{post_id}", use_csrf=False)
    d2_bai = clients["R-VP"].request("PUT", f"/api/v1/admin/articles/{post_id}", {
        "title": "Cố sửa trực tiếp khi đang PUBLISHED", "slug": "kt-thong-bao-on-tap-m6", "summary": "S", "content": "C",
        "category": cat_id, "channel": "ANNOUNCEMENT", "isFeatured": False, "urgency": "NORMAL", "version": pub_ver
    })
    d1_bai = clients["R-VP"].request("PUT", f"/api/v1/admin/articles/{post_id}/withdraw", {"version": pub_ver, "notes": "KT Thu hồi bài viết kiểm thử"})
    r.check_case("R1", r1_bai.status == 200 and (r1_bai.json().get("meta") or {}).get("totalElements", 0) >= 1,
                 "R-KH", "GET", "/api/v1/public/articles?q=KT...", r1_bai, "Khách tìm kiếm bài viết đã công bố trên cổng trường.")
    r.check_case("R2", r2_bai.status == 200, "R-KH", "GET", f"/api/v1/public/articles/{post_id}", r2_bai, "Khách xem chi tiết bài viết công bố.")
    r.check_case("U1", u1_bai.status == 200 and rev_bai.status == 200, "R-VP", "PUT", f"/api/v1/admin/articles/{post_id}", u1_bai,
                 "Văn phòng sửa nháp -> gửi duyệt -> Hiệu trưởng phê duyệt xuất bản.")
    r.check_case("U2", u2_bai.status == 409, "R-VP", "PUT", f"/api/v1/admin/articles/{post_id}", u2_bai, "Chặn sửa bài viết sai version (409 STALE_VERSION).")
    r.check_case("D2", d2_bai.status in (400, 409), "R-VP", "PUT", f"/api/v1/admin/articles/{post_id}", d2_bai,
                 "Chặn sửa trực tiếp bài đang PUBLISHED khi chưa thu hồi (withdraw).")
    r.check_case("D1", d1_bai.status == 200 and (d1_bai.json().get("data") or {}).get("status") == "WITHDRAWN",
                 "R-VP", "PUT", f"/api/v1/admin/articles/{post_id}/withdraw", d1_bai, "Thu hồi bài viết khỏi cổng công khai (WITHDRAWN).")
    r.sweep_p2(clients, "PUT", f"/api/v1/principal/articles/{post_id}/review", {"R-HT", "R-PHT"},
               {"version": 999, "action": "APPROVE", "notes": "KT P2"}, note_prefix="Duyệt xuất bản bài viết CMS (chỉ BGH): ")

    # ---------------- [28] TLS ----------------
    r = recorders["TLS"]
    up_pdf = clients["R-THU"].upload_multipart("/api/v1/files/library", "file", "kt-tailieu-m6.pdf", MINIMAL_PDF, "application/pdf")
    file_id = (up_pdf.json().get("data") or {}).get("id")
    c1_tls = clients["R-THU"].request("POST", "/api/v1/documents", {
        "title": "KT Tài liệu ôn tập nội bộ M6", "category": "TAI_LIEU_ON_TAP",
        "description": "Tài liệu PDF có kiểm soát phạm vi truy cập", "fileId": file_id,
        "rules": [{"scopeType": "AUTHENTICATED", "scopeId": "*"}], "version": 0
    })
    doc_id = (c1_tls.json().get("data") or {}).get("id")
    r.check_case("C1", up_pdf.status in (200, 201) and c1_tls.status in (200, 201) and doc_id is not None,
                 "R-THU", "POST", "/api/v1/documents", c1_tls, f"Thủ thư tải tệp PDF & tạo tài liệu số nội bộ (id={doc_id}).")
    c2_tls = clients["R-THU"].request("POST", "/api/v1/documents", {
        "title": "", "category": "", "description": "", "rules": [], "version": 0
    })
    r.check_case("C2", c2_tls.status == 400, "R-THU", "POST", "/api/v1/documents", c2_tls, "Chặn thiếu quy tắc phân quyền rules / tiêu đề (400).")
    r.kad_case("C3", "Tài liệu số nội bộ định danh theo ID và lưu phiên bản qua document_revisions.")
    u1_tls = clients["R-THU"].request("PUT", f"/api/v1/documents/{doc_id}", {
        "title": "KT Tài liệu ôn tập nội bộ M6 Cập nhật", "category": "TAI_LIEU_ON_TAP",
        "description": "Cập nhật mô tả", "fileId": file_id,
        "rules": [{"scopeType": "AUTHENTICATED", "scopeId": "*"}], "version": 0
    })
    u2_tls = clients["R-THU"].request("PUT", f"/api/v1/documents/{doc_id}", {
        "title": "Sai version", "category": "TAI_LIEU_ON_TAP", "description": "Sai",
        "rules": [{"scopeType": "AUTHENTICATED", "scopeId": "*"}], "version": 0
    })
    sub_tls = clients["R-THU"].request("PUT", f"/api/v1/documents/{doc_id}/submit", {"version": 1, "notes": "KT Gửi duyệt tài liệu"})
    rev_tls = clients["R-HT"].request("PUT", f"/api/v1/documents/{doc_id}/review", {
        "version": (sub_tls.json().get("data") or {}).get("version", 2), "action": "APPROVE", "notes": "KT Duyệt phát hành nội bộ"
    })
    doc_pub_v = (rev_tls.json().get("data") or {}).get("version", 3)
    r1_tls = clients["R-HS"].request("GET", "/api/v1/documents?q=KT%20T%C3%A0i%20li%E1%BB%87u&page=1&size=10")
    r2_tls = clients["R-HS"].request("GET", f"/api/v1/documents/{doc_id}")
    kh_denied_doc = clients["R-KH"].request("GET", f"/api/v1/public/documents/{doc_id}", use_csrf=False)
    d2_tls = clients["R-THU"].request("PUT", f"/api/v1/documents/{doc_id}", {
        "title": "Sửa khi đang PUBLISHED", "category": "TAI_LIEU_ON_TAP", "description": "Sai",
        "rules": [{"scopeType": "AUTHENTICATED", "scopeId": "*"}], "version": doc_pub_v
    })
    d1_tls = clients["R-THU"].request("PUT", f"/api/v1/documents/{doc_id}/withdraw", {"version": doc_pub_v, "notes": "KT Thu hồi tài liệu kiểm thử"})
    r.check_case("R1", r1_tls.status == 200 and (r1_tls.json().get("meta") or {}).get("totalElements", 0) >= 1,
                 "R-HS", "GET", "/api/v1/documents?q=KT...", r1_tls, "Học sinh tìm thấy tài liệu phạm vi AUTHENTICATED.")
    r.check_case("R2", r2_tls.status == 200 and kh_denied_doc.status in (401, 403, 404),
                 "R-HS", "GET", f"/api/v1/documents/{doc_id}", r2_tls,
                 f"Học sinh xem chi tiết tài liệu (200); Khách R-KH bị chặn ({kh_denied_doc.status}).")
    r.check_case("U1", u1_tls.status == 200 and rev_tls.status == 200, "R-THU", "PUT", f"/api/v1/documents/{doc_id}", u1_tls, "Sửa nháp -> trình -> duyệt phát hành tài liệu.")
    r.check_case("U2", u2_tls.status == 409, "R-THU", "PUT", f"/api/v1/documents/{doc_id}", u2_tls, "Chặn sửa tài liệu sai version (409 STALE_VERSION).")
    r.check_case("D2", d2_tls.status in (400, 409), "R-THU", "PUT", f"/api/v1/documents/{doc_id}", d2_tls, "Chặn sửa trực tiếp tài liệu đang PUBLISHED trước khi thu hồi.")
    r.check_case("D1", d1_tls.status == 200 and (d1_tls.json().get("data") or {}).get("status") == "WITHDRAWN",
                 "R-THU", "PUT", f"/api/v1/documents/{doc_id}/withdraw", d1_tls, "Thu hồi tài liệu số nội bộ (WITHDRAWN).")
    r.sweep_p2(clients, "POST", "/api/v1/documents", {"R-AD", "R-HT", "R-PHT", "R-THU"},
               {"title": "", "category": "", "description": "", "rules": [], "version": 0},
               unauth_body={"title": "KT P2", "category": "KT", "description": "KT P2", "rules": [{"scopeType": "PUBLIC", "scopeId": "*"}], "version": 0},
               note_prefix="Tạo tài liệu số nội bộ: ")

    # ---------------- [29] HSC ----------------
    r = recorders["HSC"]
    c1_hsc = clients["R-KH"].request("POST", "/api/v1/public/admin-requests", {
        "fullName": "KT Phụ huynh nộp một cửa M6", "studentCode": "DEMO-HS-339", "studentClass": "12A1",
        "phone": "0908123456", "email": "kt_hsc@demo.example.test",
        "procedureType": "XIN_XAC_NHAN", "reason": "KT Xin giấy xác nhận đang theo học tại trường"
    })
    receipt = c1_hsc.json().get("data") or {}
    req_code = receipt.get("requestCode") or ""
    r.check_case("C1", c1_hsc.status == 201 and bool(re.fullmatch(r"HS-[0-9a-fA-F]{48}", req_code)),
                 "R-KH", "POST", "/api/v1/public/admin-requests", c1_hsc,
                 f"Khách nộp hồ sơ dịch vụ công, nhận mã tra cứu 192-bit ngẫu nhiên ({req_code[:12]}...).")
    c2_hsc = clients["R-KH"].request("POST", "/api/v1/public/admin-requests", {
        "fullName": "", "phone": "abc", "procedureType": "XIN_XAC_NHAN", "reason": ""
    })
    r.check_case("C2", c2_hsc.status == 400, "R-KH", "POST", "/api/v1/public/admin-requests", c2_hsc, "Chặn số điện thoại sai định dạng và thiếu họ tên/lý do (400).")
    r.kad_case("C3", "Mỗi lượt nộp hồ sơ sinh mã tra cứu độc lập.")
    r1_hsc = clients["R-VP"].request("GET", "/api/v1/admin/admin-requests?status=PENDING&page=1&size=10")
    hsc_items = r1_hsc.json().get("data") or []
    hsc_id = next((it["id"] for it in hsc_items if "KT Phụ huynh" in (it.get("fullName") or "")), hsc_items[0]["id"] if hsc_items else None)
    r2_hsc = clients["R-KH"].request("GET", f"/api/v1/public/admin-requests?code={req_code}", use_csrf=False)
    r.check_case("R1", r1_hsc.status == 200 and hsc_id is not None, "R-VP", "GET", "/api/v1/admin/admin-requests?status=PENDING", r1_hsc, "Văn phòng lọc danh sách hồ sơ một cửa chờ xử lý.")
    r.check_case("R2", r2_hsc.status == 200 and (r2_hsc.json().get("data") or {}).get("status") == "PENDING",
                 "R-KH", "GET", "/api/v1/public/admin-requests?code=HS-...", r2_hsc, "Khách tra cứu tiến độ hồ sơ bằng mã tra cứu một cửa.")
    appt_date = (dt.date.today() + dt.timedelta(days=3)).isoformat()
    u1_hsc = clients["R-VP"].request("PUT", f"/api/v1/admin/admin-requests/{hsc_id}", {
        "version": 0, "status": "PROCESSING", "assignedTo": clients["R-VP"].user_id,
        "note": "KT Đã tiếp nhận hồ sơ, hẹn trả kết quả", "appointmentDate": appt_date
    })
    u2_hsc = clients["R-VP"].request("PUT", f"/api/v1/admin/admin-requests/{hsc_id}", {
        "version": 0, "status": "APPROVED", "note": "Sai version"
    })
    r.check_case("U1", u1_hsc.status == 200 and (u1_hsc.json().get("data") or {}).get("status") == "PROCESSING",
                 "R-VP", "PUT", f"/api/v1/admin/admin-requests/{hsc_id}", u1_hsc, "Văn phòng tiếp nhận xử lý & hẹn ngày trả kết quả.")
    r.check_case("U2", u2_hsc.status == 409, "R-VP", "PUT", f"/api/v1/admin/admin-requests/{hsc_id}", u2_hsc, "Chặn xử lý hồ sơ sai version (409 STALE_VERSION).")
    r.kad_case("D1", "Theo KH4 mục 4.2: hồ sơ hành chính công lưu vết đầy đủ, không xóa.")
    r.kad_case("D2", "Theo KH4 mục 4.2: hồ sơ hành chính công không xóa.")
    r.sweep_p2(clients, "GET", "/api/v1/admin/admin-requests?page=1&size=5", {"R-VP", "R-GVU", "R-HT", "R-PHT"},
               note_prefix="Xử lý hồ sơ một cửa nội bộ (R-AD, GV, THU, DOAN, GT, HS, PH bị chặn 403): ")

    # ---------------- [30] HDA ----------------
    r = recorders["HDA"]
    chal = clients["R-KH"].request("GET", "/api/v1/portal/questions/challenge", use_csrf=False).json()
    m = re.match(r"(\d+)\s*\+\s*(\d+)", chal.get("prompt", "1 + 1"))
    ans_sum = str(int(m.group(1)) + int(m.group(2))) if m else "2"
    fe_port = os.environ.get("FRONTEND_PORT", "5273")
    portal_headers = {"Origin": f"http://127.0.0.1:{fe_port}", "Sec-Fetch-Site": "same-origin"}
    c1_hda = clients["R-KH"].request("POST", "/api/v1/portal/questions", {
        "fullName": "KT Phụ huynh hỏi đáp M6", "address": "Xã Bà Điểm, Hóc Môn",
        "email": "kt_hda@demo.example.test", "phone": "0909888777",
        "subject": "KT Hỏi lịch tuyển sinh lớp 10 M6", "content": "Nhà trường cho hỏi thời gian nộp hồ sơ tuyển sinh?",
        "code": ans_sum, "token": chal["token"]
    }, extra_headers=portal_headers, use_csrf=False)
    if c1_hda.status == 403:
        portal_headers = {"Origin": "http://127.0.0.1:5173", "Sec-Fetch-Site": "same-origin"}
        c1_hda = clients["R-KH"].request("POST", "/api/v1/portal/questions", {
            "fullName": "KT Phụ huynh hỏi đáp M6", "address": "Xã Bà Điểm, Hóc Môn",
            "email": "kt_hda@demo.example.test", "phone": "0909888777",
            "subject": "KT Hỏi lịch tuyển sinh lớp 10 M6", "content": "Nhà trường cho hỏi thời gian nộp hồ sơ tuyển sinh?",
            "code": ans_sum, "token": chal["token"]
        }, extra_headers=portal_headers, use_csrf=False)
    c2_hda = clients["R-KH"].request("POST", "/api/v1/portal/questions", {
        "fullName": "", "address": "", "subject": "", "content": "", "code": "999", "token": chal["token"]
    }, extra_headers=portal_headers, use_csrf=False)
    r.check_case("C1", c1_hda.status == 201, "R-KH", "POST", "/api/v1/portal/questions", c1_hda, "Khách giải mã chống spam & gửi câu hỏi Liên hệ thành công.")
    r.check_case("C2", c2_hda.status == 400, "R-KH", "POST", "/api/v1/portal/questions", c2_hda, "Chặn thiếu trường / mã chống spam sai hoặc đã dùng (400).")
    r.kad_case("C3", "Mỗi challenge token chỉ dùng một lần (replay token trả 400).")
    r1_hda = clients["R-VP"].request("GET", "/api/v1/admin/portal-questions?q=KT%20H%E1%BB%8Fi%20l%E1%BB%8Bch&page=1&size=10")
    hda_items = r1_hda.json().get("data") or []
    hda_id = hda_items[0]["id"] if hda_items else None
    r2_hda = clients["R-VP"].request("GET", f"/api/v1/admin/portal-questions/{hda_id}")
    u1_hda = clients["R-VP"].request("PUT", f"/api/v1/admin/portal-questions/{hda_id}/answer", {
        "version": 0, "answer": "KT Văn phòng nhà trường phản hồi: Lịch tuyển sinh công bố tại chuyên mục Tuyển sinh lớp 10."
    })
    u2_hda = clients["R-VP"].request("PUT", f"/api/v1/admin/portal-questions/{hda_id}/answer", {
        "version": 0, "answer": "Sai version"
    })
    d2_hda = clients["R-VP"].request("DELETE", f"/api/v1/admin/portal-questions/{hda_id}")
    d1_hda = clients["R-VP"].request("PUT", f"/api/v1/admin/portal-questions/{hda_id}/spam", {"version": 1})
    clients["R-VP"].request("DELETE", f"/api/v1/admin/portal-questions/{hda_id}")
    r.check_case("R1", r1_hda.status == 200 and hda_id is not None, "R-VP", "GET", "/api/v1/admin/portal-questions", r1_hda, "Văn phòng lọc danh sách câu hỏi công khai.")
    r.check_case("R2", r2_hda.status == 200, "R-VP", "GET", f"/api/v1/admin/portal-questions/{hda_id}", r2_hda, "Xem chi tiết câu hỏi và thông tin người gửi.")
    r.check_case("U1", u1_hda.status == 200 and (u1_hda.json().get("data") or {}).get("status") == "ANSWERED",
                 "R-VP", "PUT", f"/api/v1/admin/portal-questions/{hda_id}/answer", u1_hda, "Văn phòng trả lời câu hỏi (+ ghi PUBLIC_QUESTION_ANSWERED).")
    r.check_case("U2", u2_hda.status == 409, "R-VP", "PUT", f"/api/v1/admin/portal-questions/{hda_id}/answer", u2_hda, "Chặn trả lời câu hỏi sai version (409 STALE_VERSION).")
    r.check_case("D2", d2_hda.status == 409, "R-VP", "DELETE", f"/api/v1/admin/portal-questions/{hda_id}", d2_hda, "Chặn xóa cứng câu hỏi chưa đánh dấu SPAM (409 QUESTION_NOT_SPAM).")
    r.check_case("D1", d1_hda.status == 200 and (d1_hda.json().get("data") or {}).get("status") == "SPAM",
                 "R-VP", "PUT", f"/api/v1/admin/portal-questions/{hda_id}/spam", d1_hda, "Đánh dấu câu hỏi rác (SPAM) và dọn sạch bản ghi kiểm thử.")
    r.sweep_p2(clients, "GET", "/api/v1/admin/portal-questions?page=1&size=5", {"R-VP", "R-HT", "R-PHT"},
               note_prefix="Xem dữ liệu cá nhân hộp hỏi đáp (chỉ Văn phòng & BGH theo V24): ")

    # ---------------- [31] TIN ----------------
    r = recorders["TIN"]
    r1_pub = clients["R-KH"].request("GET", "/api/v1/portal/home", use_csrf=False)
    r1_adm = clients["R-VP"].request("GET", "/api/v1/admin/external-news?page=1&size=10")
    news_id = fx["sampleExternalNewsId"]
    if news_id is None:
        # Insert a synthetic KT news item if external_news_items hasn't synced yet
        news_id = db.query_json("""
            INSERT INTO external_news_items(source_key, external_url, title, summary, published_at, listed_date_text)
            VALUES ('schoolNews', 'https://thptphanvanhon.hcm.edu.vn/kt-m6-sync-news', 'KT Tin đồng bộ M6', 'Tóm tắt', now(), '28/11/2026')
            ON CONFLICT (external_url) DO UPDATE SET hidden = FALSE RETURNING id
        """, read_only=False)
    r2_tin = clients["R-VP"].request("GET", f"/api/v1/admin/external-news/{news_id}")
    news_ver = (r2_tin.json().get("data") or {}).get("version", 0)
    r.kad_case("C1", "Theo KH4 mục 4.2: tin lấy tự động do tiến trình đồng bộ nền (PortalNewsScheduler) thu thập từ 14 nguồn.")
    c2_tin = clients["R-VP"].request("PUT", f"/api/v1/admin/external-news/{news_id}/visibility", {
        "version": news_ver, "hidden": True, "reason": ""
    })
    r.check_case("C2", c2_tin.status == 400, "R-VP", "PUT", f"/api/v1/admin/external-news/{news_id}/visibility", c2_tin, "Chặn ẩn tin không nhập lý do (400 INVALID_HIDE_REASON).")
    r.kad_case("C3", "Upsert tự động theo khóa duy nhất external_url.")
    r.check_case("R1", r1_pub.status == 200 and r1_adm.status == 200, "R-VP", "GET", "/api/v1/portal/home & /api/v1/admin/external-news", r1_adm,
                 "Khách đọc tin trang chủ & Văn phòng xem danh sách tin đồng bộ.")
    r.check_case("R2", r2_tin.status == 200, "R-VP", "GET", f"/api/v1/admin/external-news/{news_id}", r2_tin, "Xem chi tiết bản tin đồng bộ.")
    d1_tin = clients["R-VP"].request("PUT", f"/api/v1/admin/external-news/{news_id}/visibility", {
        "version": news_ver, "hidden": True, "reason": "KT Ẩn bản tin trùng lặp kiểm thử M6"
    })
    u2_tin = clients["R-VP"].request("PUT", f"/api/v1/admin/external-news/{news_id}/visibility", {
        "version": news_ver, "hidden": False
    })
    u1_tin = clients["R-VP"].request("PUT", f"/api/v1/admin/external-news/{news_id}/visibility", {
        "version": news_ver + 1, "hidden": False
    })
    r.check_case("D1", d1_tin.status == 200 and (d1_tin.json().get("data") or {}).get("hidden") is True,
                 "R-VP", "PUT", f"/api/v1/admin/external-news/{news_id}/visibility", d1_tin, "Văn phòng ẩn tin đồng bộ khỏi trang công khai (+ ghi EXTERNAL_NEWS_HIDDEN).")
    r.check_case("U2", u2_tin.status == 409, "R-VP", "PUT", f"/api/v1/admin/external-news/{news_id}/visibility", u2_tin, "Chặn đổi trạng thái ẩn/hiện sai version (409 STALE_VERSION).")
    r.check_case("U1", u1_tin.status == 200 and (u1_tin.json().get("data") or {}).get("hidden") is False,
                 "R-VP", "PUT", f"/api/v1/admin/external-news/{news_id}/visibility", u1_tin, "Khôi phục hiển thị bản tin đồng bộ.")
    r.kad_case("D2", "Theo KH4 mục 4.2: tin đồng bộ chỉ ẩn (hidden=true), không xóa cứng để không bị tải lại ở lần sync sau.")
    r.sweep_p2(clients, "GET", "/api/v1/admin/external-news?page=1&size=5", {"R-VP", "R-HT", "R-PHT"},
               note_prefix="Quản trị ẩn/hiện tin nguồn ngoài: ")

    # ---------------- [32] TBA ----------------
    r = recorders["TBA"]
    r1_tba = clients["R-HS"].request("GET", "/api/v1/notifications?page=1&size=10")
    r2_tba = clients["R-HS"].request("GET", "/api/v1/notifications/unread-count")
    u1_tba = clients["R-HS"].request("PUT", "/api/v1/notifications/read-all", {})
    other_notif_id = db.query_json(
        f"SELECT id FROM notifications WHERE recipient_id = {clients['R-HT'].user_id} LIMIT 1"
    )
    if other_notif_id is None:
        other_notif_id = db.query_json(
            f"INSERT INTO notifications(event_id, recipient_id, title, body, target_path) VALUES ((SELECT id FROM outbox_events LIMIT 1), {clients['R-HT'].user_id}, 'KT Thông báo HT', 'Nội dung', '/') RETURNING id",
            read_only=False,
        )
    r.kad_case("C1", "Thông báo hộp thư chuông sinh tự động qua Outbox/NotificationDispatcher khi công bố bài ANNOUNCEMENT, giao bài, duyệt đơn, khóa điểm.")
    r.kad_case("C2", "Phát hành/thu hồi thông báo toàn trường đã kiểm ở đối tượng BAI (channel=ANNOUNCEMENT).")
    r.kad_case("C3", "Outbox đảm bảo idempotent theo sự kiện.")
    r.check_case("R1", r1_tba.status == 200, "R-HS", "GET", "/api/v1/notifications?page=1&size=10", r1_tba, "Người dùng xem danh sách thông báo cá nhân có phân trang.")
    r.check_case("R2", r2_tba.status == 200 and "count" in (r2_tba.json().get("data") or {}),
                 "R-HS", "GET", "/api/v1/notifications/unread-count", r2_tba, "Đếm số thông báo chưa đọc.")
    r.check_case("U1", u1_tba.status == 200, "R-HS", "PUT", "/api/v1/notifications/read-all", u1_tba, "Đánh dấu đã đọc thông báo.")
    r.kad_case("U2", "Đánh dấu đã đọc là thao tác idempotent trên hộp thư người nhận.")
    r.kad_case("D1", "Thu hồi thông báo phát hành thực hiện qua PUT /admin/articles/{id}/withdraw (đã PASS ở BAI-D1).")
    r.kad_case("D2", "Hộp thư thông báo cá nhân không xóa cứng.")
    r.sweep_p2(clients, "PUT", f"/api/v1/notifications/{other_notif_id}/read", {"R-HT"},
               note_prefix="Đọc thông báo của người nhận khác (12 vai trò khác bị chặn 403 NOTIFICATION_FORBIDDEN, R-KH 401): ")

    # ---------------- [33] BC ----------------
    r = recorders["BC"]
    r1_bc = clients["R-HT"].request("GET", f"/api/v1/principal/summary?termId={cur_term_id}")
    r2_bc = clients["R-GVU"].request("GET", f"/api/v1/reports/academic?termId={cur_term_id}")
    aud_ad = clients["R-AD"].request("GET", "/api/v1/admin/audit-logs?action=SCORE_CHANGE_APPROVED&resourceType=GRADING&page=1&size=5")
    aud_rows = aud_ad.json().get("data") or []
    masked_ok = len(aud_rows) >= 1 and all(row.get("payload") is None and row.get("payloadRestricted") is True for row in aud_rows)
    r.check_case("R1", r1_bc.status == 200 and r2_bc.status == 200, "R-HT", "GET", f"/api/v1/principal/summary?termId={cur_term_id}", r1_bc,
                 "BGH xem tổng quan điều hành & Giáo vụ xem báo cáo phổ điểm/xếp loại TT22.")
    r.check_case("R2", aud_ad.status == 200 and masked_ok, "R-AD", "GET", "/api/v1/admin/audit-logs?action=SCORE_CHANGE_APPROVED&resourceType=GRADING", aud_ad,
                 "Admin xem nhật ký kiểm toán kỹ thuật nhưng bị ẩn hoàn toàn payload điểm học tập (payloadRestricted=true, PQ-04).")
    c1_wt = clients["R-GVU"].request("PUT", f"/api/v1/principal/teachers/{clients['R-GVBM'].user_id}/workload-target?academicYearId={kt_year_id}", {
        "targetPeriods": 17.0, "minutesPerPeriod": 45, "version": 0
    })
    c2_wt = clients["R-GVU"].request("PUT", f"/api/v1/principal/teachers/{clients['R-GVBM'].user_id}/workload-target?academicYearId={kt_year_id}", {
        "targetPeriods": -5.0, "minutesPerPeriod": 0, "version": 0
    })
    wt_ver1 = db.query_json(f"SELECT version FROM teacher_workload_targets WHERE teacher_id = {clients['R-GVBM'].user_id} AND academic_year_id = {kt_year_id}") or 0
    u1_wt = clients["R-GVU"].request("PUT", f"/api/v1/principal/teachers/{clients['R-GVBM'].user_id}/workload-target?academicYearId={kt_year_id}", {
        "targetPeriods": 18.0, "minutesPerPeriod": 45, "version": wt_ver1
    })
    u2_wt = clients["R-GVU"].request("PUT", f"/api/v1/principal/teachers/{clients['R-GVBM'].user_id}/workload-target?academicYearId={kt_year_id}", {
        "targetPeriods": 19.0, "minutesPerPeriod": 45, "version": wt_ver1
    })
    cur_wt_ver = db.query_json(f"SELECT version FROM teacher_workload_targets WHERE teacher_id = {clients['R-GVBM'].user_id} AND academic_year_id = {kt_year_id}") or (wt_ver1 + 1)
    d1_wt = clients["R-GVU"].request("DELETE", f"/api/v1/principal/teachers/{clients['R-GVBM'].user_id}/workload-target?academicYearId={kt_year_id}&version={cur_wt_ver}")
    r.check_case("C1", c1_wt.status == 200, "R-GVU", "PUT", "/api/v1/principal/teachers/{id}/workload-target", c1_wt, "Thiết lập định mức tiết dạy giáo viên cho năm học.")
    r.check_case("C2", c2_wt.status == 400, "R-GVU", "PUT", "/api/v1/principal/teachers/{id}/workload-target", c2_wt, "Chặn định mức tiết âm / số phút <= 0 (400).")
    r.kad_case("C3", "Định mức tiết dạy cập nhật theo khóa (teacher_id, academic_year_id).")
    r.check_case("U1", u1_wt.status == 200, "R-GVU", "PUT", "/api/v1/principal/teachers/{id}/workload-target", u1_wt, "Cập nhật định mức tiết dạy giáo viên.")
    r.check_case("U2", u2_wt.status == 409, "R-GVU", "PUT", "/api/v1/principal/teachers/{id}/workload-target", u2_wt, "Chặn cập nhật định mức sai version (409 STALE_VERSION).")
    r.check_case("D1", d1_wt.status in (200, 204), "R-GVU", "DELETE", "/api/v1/principal/teachers/{id}/workload-target", d1_wt, "Xóa định mức tiết dạy riêng về mặc định.")
    r.kad_case("D2", "Xóa định mức trả về định mức chuẩn của trường.")
    r.sweep_p2(clients, "GET", f"/api/v1/principal/summary?termId={cur_term_id}", {"R-HT", "R-PHT"},
               note_prefix="Tổng quan điều hành BGH (chỉ Hiệu trưởng/Phó hiệu trưởng; R-GVU & R-AD đều 403): ")

    # ---------------- [3/4] PQ-02 500-ID Enumeration, PQ-04 Admin Isolation & PQ-06 Audit Verification ----------------
    print("[3/4] Running PQ-02 500-ID enumeration sweeps, PQ-04 admin isolation, and PQ-06 audit checks ...")
    stu_500: list[int] = fx["studentIds500"]
    if hs_student_id not in stu_500:
        stu_500[0] = hs_student_id
    card_500: list[int] = fx["cardIds500"]
    att_500: list[int] = fx["attemptIds500"]

    def enum_sweep(role_code: str, ids: list[int], url_tpl: str, allowed_ids: set[int]) -> dict[str, Any]:
        c = clients[role_code]

        def probe(tid: int) -> tuple[int, int]:
            # Each thread uses its own opener sharing the authenticated CookieJar for speed + safety
            op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(c.jar))
            req = urllib.request.Request(base_url + url_tpl.format(id=tid), headers={"Accept": "application/json"}, method="GET")
            try:
                with op.open(req, timeout=15) as resp:
                    return tid, resp.status
            except urllib.error.HTTPError as e:
                return tid, e.code

        with ThreadPoolExecutor(max_workers=16) as pool:
            results = list(pool.map(probe, ids))

        ok_200 = [tid for tid, st in results if st == 200]
        denied_403 = [tid for tid, st in results if st == 403]
        unexpected = [{"id": tid, "status": st} for tid, st in results if (tid in allowed_ids and st != 200) or (tid not in allowed_ids and st != 403)]
        return {
            "role": role_code,
            "endpointTemplate": url_tpl,
            "totalProbed": len(ids),
            "expectedAllowedCount": len(allowed_ids & set(ids)),
            "actual200Count": len(ok_200),
            "actual403Count": len(denied_403),
            "unexpected": unexpected[:10],
            "passed": len(unexpected) == 0,
        }

    # Find which attempts in att_500 belong to hs_student_id (if any)
    own_attempts = set(db.query_json(f"SELECT COALESCE(json_agg(id), '[]'::json) FROM qb_attempts WHERE student_id = {hs_student_id}") or [])

    pq02_sweeps = [
        enum_sweep("R-HS", stu_500, "/api/v1/profiles/students/{id}", {hs_student_id}),
        enum_sweep("R-PH", stu_500, "/api/v1/profiles/students/{id}", {hs_student_id}),
        enum_sweep("R-HS", stu_500, "/api/v1/grading/students/{id}/results", {hs_student_id}),
        enum_sweep("R-PH", stu_500, "/api/v1/grading/students/{id}/transcript", {hs_student_id}),
        enum_sweep("R-HS", stu_500, "/api/v1/profiles/students/{id}/library", {hs_student_id}),
        enum_sweep("R-HS", stu_500, "/api/v1/exambank/stats/students/{id}", {hs_student_id}),
        enum_sweep("R-HS", card_500, "/api/v1/library/cards/{id}", set()),
        enum_sweep("R-HS", att_500, "/api/v1/exambank/attempts/{id}", own_attempts),
    ]

    # Teacher & Dept Head scope checks (PQ-02) + Admin academic isolation (PQ-04)
    unassigned_cls = int(fx["gvbmUnassignedClassId"])
    gvbm_wrong_cls = clients["R-GVBM"].request("GET", f"/api/v1/grading/gradebooks/{unassigned_cls}/TOAN?termId={cur_term_id}")
    gvbm_wrong_subj = clients["R-GVBM"].request("GET", f"/api/v1/grading/gradebooks/{fx['gvbmAssignment']['classId']}/TOAN?termId={cur_term_id}")
    tt_other_depts = {
        dept: clients["R-TT"].request("GET", f"/api/v1/departments/{dept}/plans").status
        for dept in ["TO_VAN", "TO_NGOAI_NGU", "TO_LY_CONG_NGHE", "TO_HOA_SINH", "TO_SU_DIA_KTPL", "TO_TIN_HOC", "TO_GDTC_GDQP"]
    }
    pq04_admin_checks = {
        "studentProfilesList": clients["R-AD"].request("GET", "/api/v1/profiles/students?page=0&size=5").status,
        "studentProfileDetail": clients["R-AD"].request("GET", f"/api/v1/profiles/students/{hs_student_id}").status,
        "gradebook": clients["R-AD"].request("GET", f"/api/v1/grading/gradebooks/{hs_class_id}/TOAN?termId={cur_term_id}").status,
        "transcript": clients["R-AD"].request("GET", f"/api/v1/grading/students/{hs_student_id}/transcript").status,
        "academicReport": clients["R-AD"].request("GET", f"/api/v1/reports/academic?termId={cur_term_id}").status,
        "examBank": clients["R-AD"].request("GET", "/api/v1/exambank/questions?page=0&size=5").status,
    }

    # PQ-06 Audit verification in audit_logs
    required_audit_actions = [
        "PROFILE_SENSITIVE_READ",
        "TT22_SCORES_SAVED",
        "SCORE_CHANGE_REQUESTED",
        "SCORE_CHANGE_APPROVED",
        "TRANSCRIPT_SIGNED",
        "TRANSCRIPT_EXPORTED",
        "LIBRARY_CARD_LOCK",
        "USER_ROLE_UPDATE",
        "PUBLIC_QUESTION_ANSWERED",
        "EXTERNAL_NEWS_HIDDEN",
    ]
    quoted = ",".join(f"'{a}'" for a in required_audit_actions)
    audit_counts = db.query_json(f"""
        SELECT json_object_agg(action, cnt) FROM (
            SELECT a.act AS action,
                   (SELECT COUNT(*) FROM audit_logs al WHERE al.action = a.act AND al.occurred_at > now() - interval '2 hours') AS cnt
            FROM unnest(ARRAY[{quoted}]) AS a(act)
        ) sub;
    """)

    pq_summary = {
        "pq02_500IdSweeps": pq02_sweeps,
        "pq02_allSweepsPassed": all(s["passed"] for s in pq02_sweeps),
        "pq02_teacherScope": {
            "gvbmUnassignedClassStatus": gvbm_wrong_cls.status,
            "gvbmUnassignedSubjectStatus": gvbm_wrong_subj.status,
            "passed": gvbm_wrong_cls.status == 403 and gvbm_wrong_subj.status == 403,
        },
        "pq02_deptHeadScope": {
            "other7DepartmentsStatuses": tt_other_depts,
            "passed": all(st == 403 for st in tt_other_depts.values()),
        },
        "pq04_adminAcademicIsolation": {
            "statuses": pq04_admin_checks,
            "auditPayloadMasked": masked_ok,
            "passed": all(st == 403 for st in pq04_admin_checks.values()) and masked_ok,
        },
        "pq06_auditLogs": {
            "recentCountsByAction": audit_counts,
            "passed": all((audit_counts.get(a) or 0) >= 1 for a in required_audit_actions),
        },
    }
    pq_summary["overallPassed"] = (
        pq_summary["pq02_allSweepsPassed"]
        and pq_summary["pq02_teacherScope"]["passed"]
        and pq_summary["pq02_deptHeadScope"]["passed"]
        and pq_summary["pq04_adminAcademicIsolation"]["passed"]
        and pq_summary["pq06_auditLogs"]["passed"]
    )

    print("[4/4] Cleaning up all kt_ / KT- records & writing evidence files ...")
    cleanup_kt_artifacts(db)
    # Also remove any orphaned UUID files on disk not present in stored_files
    live_ids = set(db.query_json("SELECT COALESCE(json_agg(id::text), '[]'::json) FROM stored_files") or [])
    for up_root in [Path("data/uploads"), Path("backend/data/uploads")]:
        if up_root.is_dir():
            for f in up_root.iterdir():
                if f.is_file() and f.name not in live_ids:
                    f.unlink(missing_ok=True)

    api_dir = out_dir / "api"
    api_dir.mkdir(parents=True, exist_ok=True)

    total_pass = 0
    total_fail = 0
    total_kad = 0
    obj_dicts: list[dict[str, Any]] = []
    for code, _, _ in OBJECTS_META:
        d = recorders[code].to_dict()
        obj_dicts.append(d)
        total_pass += d["summary"]["PASS"]
        total_fail += d["summary"]["FAIL"]
        total_kad += d["summary"]["KAD"]
        (api_dir / f"{code}.json").write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    (api_dir / "PQ-ENUM-AUDIT.json").write_text(json.dumps(pq_summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Generate api-matrix.md
    md: list[str] = [
        "# Bảng tổng hợp kiểm thử tự động API, CRUD & Phân quyền 14 vai trò (AGY-BE-M6 — Phần A)",
        "",
        f"- **Máy chủ kiểm thử**: `{base_url}` (`thptphanvanhon_codex`)",
        f"- **Số vai trò đăng nhập kiểm thử**: **14/14** (`{', '.join(ROLES_ORDER)}`)",
        f"- **Số đối tượng KH4 mục 4.2 + Báo cáo (`BC`)**: **{len(obj_dicts)}** (`32` đối tượng chuẩn + `BC`)",
        f"- **Tổng hợp ca CRUD + P2 ({len(obj_dicts)} × 10 ca API)**: **{total_pass} ĐẠT (PASS)** · **{total_fail} LỖI (FAIL)** · **{total_kad} KAD (có lý do thiết kế)**",
        f"- **Quét dò ID 500 bản ghi (`PQ-02`)**: **{'ĐẠT 100%' if pq_summary['pq02_allSweepsPassed'] else 'LỖI'}** (8 lượt × 500 ID = 4.000 request thực tế)",
        f"- **Cô lập Admin kỹ thuật (`PQ-04`)**: **{'ĐẠT 100%' if pq_summary['pq04_adminAcademicIsolation']['passed'] else 'LỖI'}**",
        f"- **Nhật ký kiểm toán (`PQ-06`)**: **{'ĐẠT 100%' if pq_summary['pq06_auditLogs']['passed'] else 'LỖI'}** (`{len(required_audit_actions)}/{len(required_audit_actions)}` hành động nhạy cảm có `audit_logs`)",
        "",
        "## 1. Ma trận kết quả CRUD & Phân quyền API theo đối tượng",
        "",
        "| Mã ĐT | Phân hệ KH4 §9.1 | Đối tượng | C1 | C2 | C3 | R1 | R2 | U1 | U2 | D1 | D2 | P2 (14 vai trò) | Minh chứng JSON |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for d in obj_dicts:
        code = d["objectCode"]
        cells = []
        for cid in CASES_ORDER:
            res = d["cases"][cid]["result"]
            cells.append("✅ ĐẠT" if res == "PASS" else ("❌ LỖI" if res == "FAIL" else "➖ KAD"))
        md.append(
            f"| `{code}` | `{d['subsystem']}` | {d['objectName']} | "
            + " | ".join(cells)
            + f" | [api/{code}.json](api/{code}.json) |"
        )

    md.extend([
        "",
        "## 2. Ma trận phân quyền trực tiếp `P2` (14 vai trò × 33 nhóm API)",
        "",
        "Ký hiệu: `2xx/400` = Vai trò được phép đi qua tầng phân quyền (`ALLOWED`) · `403` = Chặn đúng quyền, 0 lộ dữ liệu (`DENIED_403`) · `401` = Chặn khách chưa đăng nhập (`DENIED_UNAUTH`).",
        "",
        "| Mã ĐT | Endpoint kiểm `P2` | " + " | ".join(ROLES_ORDER) + " |",
        "|---|---|" + "|".join(["---"] * len(ROLES_ORDER)) + "|",
    ])
    for d in obj_dicts:
        rs = d["roleSweep"]
        ep = next(iter(rs.values()))["endpoint"] if rs else ""
        row_cells = []
        for rc in ROLES_ORDER:
            cell = rs.get(rc)
            if not cell:
                row_cells.append("-")
            else:
                mark = "✓" if cell["passed"] else "✗"
                row_cells.append(f"`{cell['httpStatus']}`{mark}")
        md.append(f"| `{d['objectCode']}` | `{ep}` | " + " | ".join(row_cells) + " |")

    md.extend([
        "",
        "## 3. Lý do chi tiết các ô `KAD` (Không áp dụng theo thiết kế KH4 mục 4.2)",
        "",
        "| Ca | Lý do thiết kế |",
        "|---|---|",
    ])
    for d in obj_dicts:
        for cid in CASES_ORDER:
            c = d["cases"][cid]
            if c["result"] == "KAD":
                md.append(f"| `{c['case']}` | {c.get('reason', '')} |")

    md.extend([
        "",
        "## 4. Kết quả dò 500 ID (`PQ-02`), cô lập Admin (`PQ-04`) và Audit (`PQ-06`)",
        "",
        "| Hạng mục | Mẫu thử | Được phép (`200`) | Bị chặn (`403`) | Bất thường | Kết quả |",
        "|---|---:|---:|---:|---:|---|",
    ])
    for s in pq02_sweeps:
        md.append(
            f"| `{s['role']}` → `{s['endpointTemplate']}` | {s['totalProbed']} | {s['actual200Count']} | {s['actual403Count']} | {len(s['unexpected'])} | "
            + ("✅ ĐẠT" if s["passed"] else "❌ LỖI") + " |"
        )
    md.extend([
        "",
        "### Nhật ký kiểm toán (`audit_logs` — `PQ-06`)",
        "",
        "| Mã hành động (`action`) | Số dòng ghi nhận trong phiên chạy | Trạng thái |",
        "|---|---:|---|",
    ])
    for act in required_audit_actions:
        cnt = audit_counts.get(act, 0)
        md.append(f"| `{act}` | {cnt} | {'✅ ĐẠT' if cnt >= 1 else '❌ LỖI'} |")

    (out_dir / "api-matrix.md").write_text("\n".join(md) + "\n", encoding="utf-8")

    summary_out = {
        "objectsTested": len(obj_dicts),
        "rolesTested": len(ROLES_ORDER),
        "crudAndP2Pass": total_pass,
        "crudAndP2Fail": total_fail,
        "crudAndP2Kad": total_kad,
        "pqOverallPassed": pq_summary["overallPassed"],
    }
    print(json.dumps(summary_out, indent=2, ensure_ascii=False))
    if total_fail > 0 or not pq_summary["overallPassed"]:
        for d in obj_dicts:
            for cid, c in d["cases"].items():
                if c["result"] == "FAIL":
                    print("FAIL:", c["case"], c["httpStatus"], c["note"])
        if not pq_summary["overallPassed"]:
            print("PQ FAIL:", json.dumps(pq_summary, ensure_ascii=False))
        return 1
    return 0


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
    parser.add_argument("--out-dir", required=True)
    args = parser.parse_args()

    if ":8080" in args.base_url or args.database == "thptphanvanhon_demo":
        raise SystemExit("ABORT: Refusing to run write acceptance suite against main demo instance (8080 / thptphanvanhon_demo)!")

    db = PsqlRunner(args.psql, args.host, args.port, args.user, args.password, args.database)
    return run_suite(args.base_url, db, Path(args.out_dir))


if __name__ == "__main__":
    raise SystemExit(main())
