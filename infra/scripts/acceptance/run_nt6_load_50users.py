"""NT-6 Realistic 50-Concurrent-User Role-Based Load Test (KH5 + KH6 Full Stack).

Simulates 50 distinct demo_school_* users concurrently across 7 school roles
(Students, Guardians, Teachers/GVCN, BGH/Registrar, Office/Accountant,
Librarian/Health, Supervisor) for 5 minutes (default 300s), exercising:
  - Login + CSRF/Session lifecycle (Spring Session JDBC)
  - Timetable, Gradebook/Transcript, Attendance, Library
  - AI Assistant Tier-1 personal/operational queries (0 Gemini calls)
  - M8 Lesson Logs & Centralized Exams, M9 Health/Fees/Facilities/Notifications
  - M10 Admissions, M11 Retest/Graduation, M12A/M12B Emulation/Correspondence/
    Staff Leave/Parent Meetings/Evaluations/Clubs/SDO Reports.

Designed to be run by Claude during NT-6 with PostgreSQL slow-query logging
enabled (`log_min_duration_statement = 500`). Never logs passwords or session cookies.

Usage (do NOT run while another E2E suite is mutating :8080):
  python infra/scripts/acceptance/run_nt6_load_50users.py \\
      --base-url http://127.0.0.1:8080 \\
      --duration 300 \\
      --concurrency 50 \\
      --output docs/coordination/2026-11-27/evidence/NT-6/db/load-50users.json \\
      --markdown-output docs/coordination/2026-11-27/evidence/NT-6/db/load-50users.md

Quick structural check without hitting the server:
  python infra/scripts/acceptance/run_nt6_load_50users.py --dry-run
"""
from __future__ import annotations

import argparse
import asyncio
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import random
import statistics
import sys
import time
from typing import Any
import urllib.parse

import httpx


@dataclass(frozen=True)
class ActionSpec:
    label: str
    method: str
    path_template: str
    body: dict[str, Any] | None = None
    is_ai: bool = False


@dataclass(frozen=True)
class VirtualUserSpec:
    vu_id: int
    username: str
    role: str
    actions: tuple[ActionSpec, ...]


@dataclass
class Sample:
    role: str
    label: str
    status: int
    elapsed_ms: float
    ok: bool
    error_kind: str | None = None


@dataclass
class BootstrapContext:
    current_year_id: int
    prior_year_id: int
    current_term_id: int


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, math.ceil((pct / 100.0) * len(ordered)) - 1))
    return round(ordered[idx], 2)


def summarize_samples(samples: list[Sample], elapsed_s: float) -> dict[str, Any]:
    latencies = [s.elapsed_ms for s in samples]
    total = len(samples)
    ok_cnt = sum(1 for s in samples if s.ok)
    s4xx = sum(1 for s in samples if 400 <= s.status < 500)
    s5xx = sum(1 for s in samples if s.status >= 500)
    net_err = sum(1 for s in samples if s.status == 0)
    err_cnt = total - ok_cnt
    return {
        "requests": total,
        "ok2xx": ok_cnt,
        "http4xx": s4xx,
        "http5xx": s5xx,
        "networkErrors": net_err,
        "failures": err_cnt,
        "errorRate": round(err_cnt / total, 5) if total else 0.0,
        "rps": round(total / elapsed_s, 2) if elapsed_s > 0 else 0.0,
        "minMs": round(min(latencies), 2) if latencies else 0.0,
        "avgMs": round(statistics.fmean(latencies), 2) if latencies else 0.0,
        "p50Ms": percentile(latencies, 50.0),
        "p95Ms": percentile(latencies, 95.0),
        "p99Ms": percentile(latencies, 99.0),
        "maxMs": round(max(latencies), 2) if latencies else 0.0,
    }


def build_role_roster(concurrency: int) -> list[VirtualUserSpec]:
    """Build up to 50 distinct demo_school_* virtual users mirroring real school traffic."""
    student_actions = (
        ActionSpec("student.timetable_me", "GET", "/api/v1/timetable/me?termId={termId}"),
        ActionSpec("student.transcript", "GET", "/api/v1/grading/students/{userId}/transcript"),
        ActionSpec("student.attendance", "GET", "/api/v1/attendance-records?studentId={userId}&size=20"),
        ActionSpec("student.library_titles", "GET", "/api/v1/library/physical/titles?page=0&size=20"),
        ActionSpec("student.library_me", "GET", "/api/v1/library/me/overview"),
        ActionSpec("student.fees_me", "GET", "/api/v1/fees/me"),
        ActionSpec("student.exam_me", "GET", "/api/v1/exam-sessions/me"),
        ActionSpec("student.clubs", "GET", "/api/v1/clubs"),
        ActionSpec("student.notifications_unread", "GET", "/api/v1/notifications/unread-count"),
        ActionSpec("student.ai_tier1_tkb", "POST", "/api/v1/ai/ask", {"question": "Hôm nay em học gì?"}, is_ai=True),
        ActionSpec("student.ai_tier1_fees", "POST", "/api/v1/ai/ask", {"question": "Khoản phải nộp và đã nộp năm học này của em?"}, is_ai=True),
        ActionSpec("student.ai_tier1_clubs", "POST", "/api/v1/ai/ask", {"question": "Em đang tham gia câu lạc bộ nào?"}, is_ai=True),
    )
    guardian_actions = (
        ActionSpec("guardian.my_links", "GET", "/api/v1/guardians/my-links"),
        ActionSpec("guardian.timetable_me", "GET", "/api/v1/timetable/me?termId={termId}"),
        ActionSpec("guardian.fees_me", "GET", "/api/v1/fees/me"),
        ActionSpec("guardian.health_me", "GET", "/api/v1/health/me"),
        ActionSpec("guardian.parent_meetings", "GET", "/api/v1/parent-meetings"),
        ActionSpec("guardian.notifications_inbox", "GET", "/api/v1/notifications?page=1&size=20"),
        ActionSpec("guardian.notifications_unread", "GET", "/api/v1/notifications/unread-count"),
        ActionSpec("guardian.ai_tier1_tkb", "POST", "/api/v1/ai/ask", {"question": "Hôm nay con tôi học những môn gì?"}, is_ai=True),
        ActionSpec("guardian.ai_tier1_fees", "POST", "/api/v1/ai/ask", {"question": "Khoản phải nộp và đã nộp năm học này của con tôi?"}, is_ai=True),
    )
    teacher_actions = (
        ActionSpec("teacher.timetable_me", "GET", "/api/v1/timetable/me?termId={termId}"),
        ActionSpec("teacher.lesson_logs_my", "GET", "/api/v1/lesson-logs/my-lessons"),
        ActionSpec("teacher.lesson_logs_today", "GET", "/api/v1/lesson-logs/my-today"),
        ActionSpec("teacher.proctoring", "GET", "/api/v1/exam-sessions/me/proctoring"),
        ActionSpec("teacher.staff_leaves", "GET", "/api/v1/staff-leaves"),
        ActionSpec("teacher.work_calendar", "GET", "/api/v1/work-calendar"),
        ActionSpec("teacher.staff_evaluations", "GET", "/api/v1/staff-evaluations"),
        ActionSpec("teacher.parent_meetings", "GET", "/api/v1/parent-meetings"),
        ActionSpec("teacher.notifications_unread", "GET", "/api/v1/notifications/unread-count"),
        ActionSpec("teacher.ai_tier1_schedule", "POST", "/api/v1/ai/ask", {"question": "Lịch dạy hôm nay và cả tuần của tôi thế nào?"}, is_ai=True),
        ActionSpec("teacher.ai_tier1_sub", "POST", "/api/v1/ai/ask", {"question": "Các tiết dạy thay tôi được phân công?"}, is_ai=True),
    )
    bgh_actions = (
        ActionSpec("bgh.classes", "GET", "/api/v1/classes?academicYearId={yearId}"),
        ActionSpec("bgh.admission_campaigns", "GET", "/api/v1/admission/campaigns"),
        ActionSpec("bgh.graduation_exams", "GET", "/api/v1/graduation/exams"),
        ActionSpec("bgh.retest_cases", "GET", "/api/v1/retest/years/{priorYearId}/cases"),
        ActionSpec("bgh.emulation_ranking", "GET", "/api/v1/emulation/weekly-ranking"),
        ActionSpec("bgh.correspondence", "GET", "/api/v1/correspondence"),
        ActionSpec("bgh.staff_leaves", "GET", "/api/v1/staff-leaves"),
        ActionSpec("bgh.sdo_reports", "GET", "/api/v1/sdo-reports/periods"),
        ActionSpec("bgh.fees_stats", "GET", "/api/v1/fees/stats"),
        ActionSpec("bgh.facilities_stats", "GET", "/api/v1/facilities/stats"),
        ActionSpec("bgh.ai_tier1_att", "POST", "/api/v1/ai/ask", {"question": "Tỉ lệ chuyên cần toàn trường tuần này là bao nhiêu?"}, is_ai=True),
        ActionSpec("bgh.ai_tier1_leaves", "POST", "/api/v1/ai/ask", {"question": "Hiện có bao nhiêu đơn nghỉ phép chờ duyệt?"}, is_ai=True),
        ActionSpec("bgh.ai_tier1_corr", "POST", "/api/v1/ai/ask", {"question": "Hiện có bao nhiêu công văn quá hạn chưa hoàn thành?"}, is_ai=True),
    )
    registrar_actions = (
        ActionSpec("registrar.classes", "GET", "/api/v1/classes?academicYearId={yearId}"),
        ActionSpec("registrar.admission_campaigns", "GET", "/api/v1/admission/campaigns"),
        ActionSpec("registrar.graduation_exams", "GET", "/api/v1/graduation/exams"),
        ActionSpec("registrar.retest_cases", "GET", "/api/v1/retest/years/{priorYearId}/cases"),
        ActionSpec("registrar.correspondence", "GET", "/api/v1/correspondence"),
        ActionSpec("registrar.sdo_reports", "GET", "/api/v1/sdo-reports/periods"),
        ActionSpec("registrar.notifications_unread", "GET", "/api/v1/notifications/unread-count"),
    )
    office_actions = (
        ActionSpec("office.correspondence", "GET", "/api/v1/correspondence"),
        ActionSpec("office.work_calendar", "GET", "/api/v1/work-calendar"),
        ActionSpec("office.facilities_rooms", "GET", "/api/v1/facilities/rooms"),
        ActionSpec("office.facilities_assets", "GET", "/api/v1/facilities/assets?page=1&size=20"),
        ActionSpec("office.facilities_bookings", "GET", "/api/v1/facilities/bookings"),
    )
    accountant_actions = (
        ActionSpec("accountant.fees_categories", "GET", "/api/v1/fees/categories"),
        ActionSpec("accountant.fees_invoices", "GET", "/api/v1/fees/invoices?page=1&size=20"),
        ActionSpec("accountant.fees_stats", "GET", "/api/v1/fees/stats"),
        ActionSpec("accountant.fees_exemptions", "GET", "/api/v1/fees/exemptions"),
    )
    librarian_actions = (
        ActionSpec("librarian.dashboard", "GET", "/api/v1/library/admin/dashboard"),
        ActionSpec("librarian.titles", "GET", "/api/v1/library/physical/titles?page=0&size=20"),
        ActionSpec("librarian.loans", "GET", "/api/v1/library/loans?page=0&size=20"),
        ActionSpec("librarian.requests", "GET", "/api/v1/library/loan-requests?page=0&size=20"),
        ActionSpec("librarian.ai_tier1", "POST", "/api/v1/ai/ask", {"question": "Hiện có bao nhiêu sách mượn quá hạn và yêu cầu chờ duyệt?"}, is_ai=True),
    )
    health_actions = (
        ActionSpec("health.profiles", "GET", "/api/v1/health/profiles?page=1&size=20"),
        ActionSpec("health.checkups", "GET", "/api/v1/health/checkups"),
        ActionSpec("health.visits", "GET", "/api/v1/health/visits"),
    )
    supervisor_actions = (
        ActionSpec("supervisor.emulation_criteria", "GET", "/api/v1/emulation/criteria"),
        ActionSpec("supervisor.emulation_entries", "GET", "/api/v1/emulation/entries"),
        ActionSpec("supervisor.emulation_ranking", "GET", "/api/v1/emulation/weekly-ranking"),
        ActionSpec("supervisor.attendance_sessions", "GET", "/api/v1/attendance-sessions?size=20"),
    )

    base_roster: list[tuple[str, str, tuple[ActionSpec, ...]]] = []
    # 22 Students (0337..0358 — active current-year cohort)
    for i in range(337, 359):
        base_roster.append((f"demo_school_student_{i:04d}", "STUDENT", student_actions))
    # 10 Guardians (odd indices 0337..0355 — active current-year guardians)
    for i in range(337, 357, 2):
        base_roster.append((f"demo_school_guardian_{i:04d}", "GUARDIAN", guardian_actions))
    # 10 Teachers / GVCN (0001..0010)
    for i in range(1, 11):
        base_roster.append((f"demo_school_staff_{i:04d}", "TEACHER", teacher_actions))
    # 2 BGH + 1 Registrar
    base_roster.append(("demo_school_staff_0043", "BGH", bgh_actions))
    base_roster.append(("demo_school_staff_0044", "BGH", bgh_actions))
    base_roster.append(("demo_school_staff_0046", "REGISTRAR", registrar_actions))
    # 2 Office / Accountant
    base_roster.append(("demo_school_staff_0047", "OFFICE", office_actions))
    base_roster.append(("demo_school_staff_0050", "ACCOUNTANT", accountant_actions))
    # 2 Librarian / Health
    base_roster.append(("demo_school_staff_0049", "LIBRARIAN", librarian_actions))
    base_roster.append(("demo_school_staff_0051", "HEALTH", health_actions))
    # 1 Supervisor
    base_roster.append(("demo_school_staff_0052", "SUPERVISOR", supervisor_actions))

    specs: list[VirtualUserSpec] = []
    for idx in range(concurrency):
        uname, role, acts = base_roster[idx % len(base_roster)]
        specs.append(VirtualUserSpec(vu_id=idx + 1, username=uname, role=role, actions=acts))
    return specs


def extract_csrf(client: httpx.AsyncClient) -> str:
    raw = client.cookies.get("XSRF-TOKEN")
    return urllib.parse.unquote(raw) if raw else ""


async def login_client(
    client: httpx.AsyncClient, username: str, password: str, role: str
) -> tuple[Sample, int | None]:
    t0 = time.perf_counter()
    try:
        for attempt in range(2):
            try:
                await client.get("/api/v1/auth/csrf")
                break
            except httpx.ConnectTimeout:
                if attempt == 1:
                    raise
                await asyncio.sleep(0.5)
        tok = extract_csrf(client)
        t0 = time.perf_counter()
        resp = await client.post(
            "/api/v1/auth/login",
            json={"username": username, "password": password},
            headers={"X-XSRF-TOKEN": tok} if tok else {},
        )
        ms = (time.perf_counter() - t0) * 1000.0
        ok = resp.status_code == 200
        user_id: int | None = None
        if ok:
            # Refresh CSRF token bound to the newly authenticated session
            await client.get("/api/v1/auth/csrf")
            me = await client.get("/api/v1/auth/me")
            if me.status_code == 200:
                data = me.json().get("data") or {}
                if isinstance(data, dict) and data.get("id") is not None:
                    user_id = int(data["id"])
        return Sample(role=role, label="auth.login", status=resp.status_code, elapsed_ms=ms, ok=ok), user_id
    except Exception as exc:
        ms = (time.perf_counter() - t0) * 1000.0
        return Sample(role=role, label="auth.login", status=0, elapsed_ms=ms, ok=False, error_kind=type(exc).__name__), None


async def fetch_bootstrap_context(base_url: str, password: str) -> BootstrapContext:
    limits = httpx.Limits(max_connections=10, max_keepalive_connections=5)
    async with httpx.AsyncClient(base_url=base_url, timeout=20.0, limits=limits, trust_env=False) as client:
        login_sample, _ = await login_client(client, "demo_school_staff_0043", password, "BOOTSTRAP")
        if not login_sample.ok:
            raise RuntimeError(f"Bootstrap login failed with HTTP {login_sample.status}")
        years_resp = await client.get("/api/v1/academic-years")
        if years_resp.status_code != 200:
            raise RuntimeError(f"Failed to load academic years: HTTP {years_resp.status_code}")
        years = years_resp.json().get("data") or []
        if not years:
            raise RuntimeError("No academic years found in target database")
        cur_year = next((y for y in years if y.get("isCurrent") or y.get("current")), years[-1])
        cur_year_id = int(cur_year["id"])
        prior_candidates = [y for y in years if int(y["id"]) != cur_year_id]
        prior_year_id = int(prior_candidates[-1]["id"]) if prior_candidates else cur_year_id

        terms_resp = await client.get(f"/api/v1/academic-years/{cur_year_id}/terms")
        if terms_resp.status_code != 200:
            raise RuntimeError(f"Failed to load terms for year {cur_year_id}: HTTP {terms_resp.status_code}")
        terms = terms_resp.json().get("data") or []
        cur_term = next((t for t in terms if t.get("isCurrent") or t.get("current")), terms[0])
        return BootstrapContext(
            current_year_id=cur_year_id,
            prior_year_id=prior_year_id,
            current_term_id=int(cur_term["id"]),
        )


async def run_virtual_user(
    vu: VirtualUserSpec,
    base_url: str,
    password: str,
    ctx: BootstrapContext,
    deadline: float,
    think_ms: int,
    ai_cooldown_s: float,
    start_stagger_s: float,
) -> list[Sample]:
    rng = random.Random(20261128 + vu.vu_id)
    samples: list[Sample] = []
    if start_stagger_s > 0:
        await asyncio.sleep(rng.uniform(0.0, start_stagger_s))

    limits = httpx.Limits(max_connections=4, max_keepalive_connections=2)
    async with httpx.AsyncClient(
        base_url=base_url,
        timeout=httpx.Timeout(connect=20.0, read=25.0, write=10.0, pool=15.0),
        limits=limits,
        trust_env=False,
        headers={"Accept": "application/json"},
    ) as client:
        login_sample, user_id = await login_client(client, vu.username, password, vu.role)
        samples.append(login_sample)
        if not login_sample.ok:
            return samples

        uid_str = str(user_id) if user_id is not None else ""
        last_ai_ts = 0.0
        step_idx = rng.randrange(len(vu.actions))

        while time.monotonic() < deadline:
            action = vu.actions[step_idx % len(vu.actions)]
            step_idx += 1

            # Respect auth AI rate limit (30 rpm/user) so we measure real Tier-1 throughput
            now = time.monotonic()
            if action.is_ai and (now - last_ai_ts) < ai_cooldown_s:
                continue

            if "{userId}" in action.path_template and not uid_str:
                continue

            path = action.path_template.format(
                yearId=ctx.current_year_id,
                priorYearId=ctx.prior_year_id,
                termId=ctx.current_term_id,
                userId=uid_str,
            )

            t0 = time.perf_counter()
            try:
                if action.method == "POST":
                    tok = extract_csrf(client)
                    resp = await client.post(
                        path,
                        json=action.body,
                        headers={"X-XSRF-TOKEN": tok} if tok else {},
                    )
                else:
                    resp = await client.get(path)
                ms = (time.perf_counter() - t0) * 1000.0
                if action.is_ai:
                    last_ai_ts = time.monotonic()
                ok = 200 <= resp.status_code < 300
                if ok and action.is_ai:
                    payload = resp.json().get("data") or {}
                    # Ensure Tier-1 answered without touching external Gemini LLM
                    if payload.get("llmUsed") is True:
                        ok = False
                samples.append(
                    Sample(
                        role=vu.role,
                        label=action.label,
                        status=resp.status_code,
                        elapsed_ms=ms,
                        ok=ok,
                        error_kind=None if ok else f"HTTP_{resp.status_code}",
                    )
                )
            except Exception as exc:
                ms = (time.perf_counter() - t0) * 1000.0
                samples.append(
                    Sample(
                        role=vu.role,
                        label=action.label,
                        status=0,
                        elapsed_ms=ms,
                        ok=False,
                        error_kind=type(exc).__name__,
                    )
                )

            if think_ms > 0 and time.monotonic() < deadline:
                jitter = rng.uniform(0.75, 1.25)
                await asyncio.sleep((think_ms / 1000.0) * jitter)

    return samples


def render_markdown(report: dict[str, Any]) -> str:
    ov = report["overall"]
    lines = [
        "# NT-6 Báo cáo Kiểm thử Tải 50 Người dùng Đồng thời",
        "",
        f"- **Thời điểm chạy (UTC):** `{report['startedAtUtc']}` → `{report['finishedAtUtc']}`",
        f"- **Đích kiểm thử:** `{report['baseUrl']}`",
        f"- **Cấu hình:** `{report['concurrency']}` người dùng đồng thời · `{report['durationSeconds']}s` (thực tế `{report['actualDurationSeconds']}s`) · think-time `{report['thinkMs']}ms`",
        f"- **Kết luận ngưỡng NT-6 (`0` HTTP 5xx, tỷ lệ lỗi < 1%, `p95 < 2000 ms`):** **{'ĐẠT' if report['passed'] else 'KHÔNG ĐẠT'}**",
        "",
        "## 1. Tổng hợp toàn cục",
        "",
        "| Tổng request | Thành công (2xx) | Lỗi 4xx | Lỗi 5xx | Lỗi mạng | Tỷ lệ lỗi | RPS | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |",
        "|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        f"| {ov['requests']} | {ov['ok2xx']} | {ov['http4xx']} | {ov['http5xx']} | {ov['networkErrors']} | {ov['errorRate']*100:.2f}% | {ov['rps']} | {ov['p50Ms']} | {ov['p95Ms']} | {ov['p99Ms']} | {ov['maxMs']} |",
        "",
        "## 2. Theo vai trò",
        "",
        "| Vai trò | Số VU | Request | Lỗi 5xx | Lỗi tổng | p50 (ms) | p95 (ms) | Max (ms) |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for role, stats in sorted(report["byRole"].items()):
        vu_cnt = report["roleDistribution"].get(role, 0)
        lines.append(
            f"| `{role}` | {vu_cnt} | {stats['requests']} | {stats['http5xx']} | {stats['failures']} | {stats['p50Ms']} | {stats['p95Ms']} | {stats['maxMs']} |"
        )
    lines.extend([
        "",
        "## 3. Theo nhóm API / thao tác (sắp theo p95 giảm dần)",
        "",
        "| Thao tác | Request | Lỗi | p50 (ms) | p95 (ms) | Max (ms) |",
        "|---|---:|---:|---:|---:|---:|",
    ])
    for label, stats in sorted(report["byEndpoint"].items(), key=lambda kv: kv[1]["p95Ms"], reverse=True):
        lines.append(
            f"| `{label}` | {stats['requests']} | {stats['failures']} | {stats['p50Ms']} | {stats['p95Ms']} | {stats['maxMs']} |"
        )
    return "\n".join(lines) + "\n"


async def async_main(args: argparse.Namespace) -> int:
    parsed = urllib.parse.urlparse(args.base_url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        print("Invalid --base-url (must be http(s)://host:port)", file=sys.stderr)
        return 2

    roster = build_role_roster(args.concurrency)
    role_counts: dict[str, int] = defaultdict(int)
    for vu in roster:
        role_counts[vu.role] += 1

    if args.dry_run:
        plan = {
            "mode": "DRY_RUN",
            "baseUrl": args.base_url,
            "concurrency": len(roster),
            "distinctAccounts": len({v.username for v in roster}),
            "durationSeconds": args.duration,
            "thinkMs": args.think_ms,
            "aiCooldownSeconds": args.ai_cooldown_s,
            "roleDistribution": dict(sorted(role_counts.items())),
            "totalDistinctEndpoints": len({a.label for v in roster for a in v.actions}) + 1,
        }
        print(json.dumps(plan, ensure_ascii=False, indent=2))
        return 0

    password = args.password or os.getenv("DEMO_PASSWORD", "Demo@2026")
    base_url = args.base_url.rstrip("/")

    ctx = await fetch_bootstrap_context(base_url, password)
    started_utc = datetime.now(timezone.utc).isoformat()
    t_start = time.monotonic()
    deadline = t_start + args.duration

    stagger = min(5.0, max(0.0, args.duration / 20.0))
    tasks = [
        asyncio.create_task(
            run_virtual_user(
                vu=vu,
                base_url=base_url,
                password=password,
                ctx=ctx,
                deadline=deadline,
                think_ms=args.think_ms,
                ai_cooldown_s=args.ai_cooldown_s,
                start_stagger_s=stagger,
            )
        )
        for vu in roster
    ]
    per_vu_results = await asyncio.gather(*tasks)
    actual_duration = round(time.monotonic() - t_start, 2)
    finished_utc = datetime.now(timezone.utc).isoformat()

    all_samples = [s for batch in per_vu_results for s in batch]
    by_role_raw: dict[str, list[Sample]] = defaultdict(list)
    by_ep_raw: dict[str, list[Sample]] = defaultdict(list)
    error_breakdown: dict[str, int] = defaultdict(int)
    for s in all_samples:
        by_role_raw[s.role].append(s)
        by_ep_raw[s.label].append(s)
        if not s.ok:
            key = f"{s.label}:{s.error_kind or s.status}"
            error_breakdown[key] += 1

    overall = summarize_samples(all_samples, actual_duration)
    by_role = {k: summarize_samples(v, actual_duration) for k, v in sorted(by_role_raw.items())}
    by_endpoint = {k: summarize_samples(v, actual_duration) for k, v in sorted(by_ep_raw.items())}

    passed = (
        overall["requests"] > 0
        and overall["http5xx"] == 0
        and overall["networkErrors"] == 0
        and overall["errorRate"] < 0.01
        and overall["p95Ms"] < 2000.0
    )

    report = {
        "status": "MEASURED",
        "baseUrl": base_url,
        "startedAtUtc": started_utc,
        "finishedAtUtc": finished_utc,
        "concurrency": len(roster),
        "durationSeconds": args.duration,
        "actualDurationSeconds": actual_duration,
        "thinkMs": args.think_ms,
        "aiCooldownSeconds": args.ai_cooldown_s,
        "bootstrapContext": {
            "currentYearId": ctx.current_year_id,
            "priorYearId": ctx.prior_year_id,
            "currentTermId": ctx.current_term_id,
        },
        "roleDistribution": dict(sorted(role_counts.items())),
        "overall": overall,
        "byRole": by_role,
        "byEndpoint": by_endpoint,
        "errorBreakdown": dict(sorted(error_breakdown.items())),
        "passed": passed,
    }

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    if args.markdown_output:
        md_path = Path(args.markdown_output)
        md_path.parent.mkdir(parents=True, exist_ok=True)
        md_path.write_text(render_markdown(report), encoding="utf-8")

    print(json.dumps({"passed": passed, "overall": overall, "errorBreakdown": report["errorBreakdown"]}, ensure_ascii=False, indent=2))
    return 0 if passed else 1


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="NT-6 50-Concurrent-User Role-Based Load Test for THPT Phan Van Hon")
    p.add_argument("--base-url", default="http://127.0.0.1:8080", help="Target backend origin (default http://127.0.0.1:8080)")
    p.add_argument("--duration", type=int, default=300, help="Load duration in seconds (default 300 = 5 minutes)")
    p.add_argument("--concurrency", type=int, default=50, help="Concurrent virtual users (default 50)")
    p.add_argument("--password", default="", help="Demo password (falls back to DEMO_PASSWORD env or Demo@2026; never logged)")
    p.add_argument("--think-ms", type=int, default=400, help="Average think time between requests in ms (default 400)")
    p.add_argument("--ai-cooldown-s", type=float, default=6.0, help="Min seconds between /api/v1/ai/ask calls per VU (default 6.0)")
    p.add_argument("--output", default="", help="Optional JSON report output path")
    p.add_argument("--markdown-output", default="", help="Optional Markdown report output path")
    p.add_argument("--dry-run", action="store_true", help="Print validated 50-user role plan and exit without sending traffic")
    return p.parse_args(argv)


if __name__ == "__main__":
    raise SystemExit(asyncio.run(async_main(parse_args())))
