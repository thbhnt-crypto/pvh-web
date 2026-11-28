"""Deterministic M5 Exam Bank dataset generator for seed_demo_school.py.

Builds:
- 80 teacher-authored classified questions (DS-Q-0001..0080) across NB/TH/VD/VDC and
  MCQ / TRUE_FALSE_4 / SHORT_ANSWER / ESSAY types.
- 32 teacher exams (DS-EXAM-001..032) across all 8 academic departments and 9 subjects
  (combining real VNHSGE source_ref questions + teacher questions, including DS-EXAM-001
  with 40 questions assigned to 42-student Grade 12 classes for the <2s benchmark).
- 1,512 student practice attempts (168 Grade 12 students x 9 assigned exams) simulated
  from student ability and graded with the exact MOET 2025 ExamGradingEngine rules
  (including both GRADED essay attempts and SUBMITTED essay attempts pending manual grading).
"""
from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
import json
from pathlib import Path
import random
import sys
import zlib

IMPORT_DIR = Path(__file__).resolve().parent.parent / "import-vnhsge"
if str(IMPORT_DIR) not in sys.path:
    sys.path.insert(0, str(IMPORT_DIR))
from import_vnhsge import copy_escape, parse_vnhsge_dataset  # noqa: E402


SUBJECT_DEPT = {
    "TOAN": "TO_TOAN",
    "VAN": "TO_VAN",
    "ANH": "TO_NGOAI_NGU",
    "TIN_HOC": "TO_TIN_HOC",
    "LY": "TO_LY_CONG_NGHE",
    "HOA": "TO_HOA_SINH",
    "SINH": "TO_HOA_SINH",
    "SU": "TO_SU_DIA_KTPL",
    "DIA": "TO_SU_DIA_KTPL",
    "GDCD": "TO_SU_DIA_KTPL",
}

SUBJECT_TOPICS = {
    "TOAN": ("Ứng dụng đạo hàm khảo sát hàm số", "Nguyên hàm – Tích phân", "Hình học Oxyz", "Xác suất có điều kiện"),
    "VAN": ("Nghị luận xã hội", "Nghị luận văn học hiện đại", "Đọc hiểu văn bản thông tin", "Thơ Việt Nam hiện đại"),
    "ANH": ("Ngữ pháp & Mệnh đề quan hệ", "Đọc hiểu học thuật", "Từ vựng chủ đề Giáo dục & Công nghệ", "Viết lại câu đồng nghĩa"),
    "TIN_HOC": ("Cấu trúc dữ liệu & Thuật toán", "Cơ sở dữ liệu quan hệ SQL", "Mạng máy tính & An toàn thông tin", "Trí tuệ nhân tạo cơ bản"),
    "LY": ("Vật lí nhiệt", "Khí lí tưởng", "Từ trường & Cảm ứng điện từ", "Vật lí hạt nhân"),
    "HOA": ("Ester – Lipid", "Carbohydrate & Hợp chất chứa Nitrogen", "Polymer", "Pin điện & Điện phân"),
    "SINH": ("Di truyền phân tử", "Di truyền nhiễm sắc thể", "Tiến hóa sinh học", "Sinh thái học quần xã"),
    "SU": ("Cách mạng tháng Tám 1945", "Kháng chiến bảo vệ Tổ quốc 1945–1975", "Công cuộc Đổi mới từ 1986", "Quan hệ quốc tế hiện đại"),
    "DIA": ("Địa lí tự nhiên Việt Nam", "Địa lí dân cư & Đô thị hóa", "Chuyển dịch cơ cấu kinh tế", "Phát triển bền vững vùng kinh tế"),
    "GDCD": ("Tăng trưởng & Phát triển kinh tế", "Hội nhập kinh tế quốc tế", "Bảo hiểm & An sinh xã hội", "Quyền và nghĩa vụ công dân"),
}


def q_round(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def grade_auto(q_type: str, max_pts: Decimal, answer_key: str, student_ans: str) -> tuple[Decimal | None, bool | None]:
    if q_type == "ESSAY":
        return None, None
    if q_type == "MCQ":
        ok = bool(answer_key) and answer_key.strip().upper() == (student_ans or "").strip().upper()
        return (q_round(max_pts) if ok else Decimal("0.00")), ok
    if q_type == "SHORT_ANSWER":
        norm_key = (answer_key or "").strip().lower().replace(",", ".")
        norm_ans = (student_ans or "").strip().lower().replace(",", ".")
        ok = bool(norm_key) and norm_key == norm_ans
        return (q_round(max_pts) if ok else Decimal("0.00")), ok
    if q_type == "TRUE_FALSE_4":
        exp = dict(part.split(":") for part in answer_key.split(","))
        act = dict(part.split(":") for part in student_ans.split(",")) if student_ans else {}
        correct_cnt = sum(1 for k in ("a", "b", "c", "d") if exp.get(k) == act.get(k))
        ratio = {0: Decimal("0.00"), 1: Decimal("0.10"), 2: Decimal("0.25"), 3: Decimal("0.50"), 4: Decimal("1.00")}[correct_cnt]
        return q_round(max_pts * ratio), (correct_cnt == 4)
    return Decimal("0.00"), False


def build_teacher_questions(staff_rows: list[dict]) -> list[dict]:
    """Generate 80 deterministic teacher questions (8 per subject across 10 subjects)."""
    head_by_dept = {s["department"]: s["username"] for s in staff_rows if s["department_role"] == "HEAD"}
    teachers_by_subj: dict[str, list[str]] = {}
    for s in staff_rows:
        if s["subject"]:
            teachers_by_subj.setdefault(s["subject"], []).append(s["username"])

    out: list[dict] = []
    q_seq = 0
    # Pattern per subject (8 questions): 2 MCQ (NB, TH), 3 TRUE_FALSE_4 (TH, VD, VDC), 2 SHORT_ANSWER (TH, VD), 1 ESSAY (VDC)
    spec_pattern = [
        ("MCQ", "NB", "APPROVED"),
        ("MCQ", "TH", "SHARED"),
        ("TRUE_FALSE_4", "TH", "APPROVED"),
        ("TRUE_FALSE_4", "VD", "APPROVED"),
        ("TRUE_FALSE_4", "VDC", "APPROVED"),
        ("SHORT_ANSWER", "TH", "APPROVED"),
        ("SHORT_ANSWER", "VD", "APPROVED"),
        ("ESSAY", "VDC", "APPROVED"),
    ]

    for subj, dept in SUBJECT_DEPT.items():
        t_pool = teachers_by_subj[subj]
        head_user = head_by_dept[dept]
        topics = SUBJECT_TOPICS[subj]
        for i, (q_type, diff, status) in enumerate(spec_pattern):
            q_seq += 1
            code = f"DS-Q-{q_seq:04d}"
            owner = t_pool[i % len(t_pool)]
            topic = topics[i % len(topics)]
            reviewer = head_user if status == "APPROVED" else None
            reviewed_at = "2026-10-12 09:00:00+07" if status == "APPROVED" else None
            review_notes = "Câu hỏi đạt chuẩn ma trận đặc tả năm học 2026–2027." if status == "APPROVED" else None

            if q_type == "MCQ":
                correct_lbl = ("A", "B", "C", "D")[q_seq % 4]
                content = f"[{subj} – {diff}] Câu hỏi trắc nghiệm chuyên đề {topic} (mã {code}): Chọn phát biểu đúng nhất."
                options = [
                    {"ordinal": idx + 1, "label": lbl,
                     "content": f"Phương án {lbl} của {code} ({'đúng chuẩn kiến thức' if lbl == correct_lbl else 'nhiễu phân tích'})",
                     "is_correct": lbl == correct_lbl}
                    for idx, lbl in enumerate(("A", "B", "C", "D"))
                ]
                answer_key = correct_lbl
                explanation = f"Căn cứ kiến thức trọng tâm chuyên đề {topic}, đáp án đúng là {correct_lbl}."
            elif q_type == "TRUE_FALSE_4":
                pattern_tf = [
                    ("a", (q_seq + 0) % 2 == 0),
                    ("b", (q_seq + 1) % 2 == 0),
                    ("c", (q_seq + 0) % 3 != 0),
                    ("d", (q_seq + 2) % 3 == 0),
                ]
                content = f"[{subj} – {diff}] Cho ngữ liệu thực tiễn thuộc chủ đề {topic} ({code}). Xét tính đúng/sai của 4 nhận định sau:"
                options = [
                    {"ordinal": idx + 1, "label": lbl,
                     "content": f"Nhận định {lbl}) Phân tích khía cạnh thứ {idx + 1} của chủ đề {topic}.",
                     "is_correct": is_t}
                    for idx, (lbl, is_t) in enumerate(pattern_tf)
                ]
                answer_key = ",".join(f"{lbl}:{'T' if is_t else 'F'}" for lbl, is_t in pattern_tf)
                explanation = f"Đáp án chuẩn 4 ý theo định dạng tốt nghiệp THPT mới: {answer_key}."
            elif q_type == "SHORT_ANSWER":
                num_val = str(12 + (q_seq * 3) % 85)
                content = f"[{subj} – {diff}] Bài toán trả lời ngắn chủ đề {topic} ({code}): Tính giá trị biểu thức đặc trưng (làm tròn đến hàng đơn vị)."
                options = []
                answer_key = num_val
                explanation = f"Thiết lập công thức chuẩn chủ đề {topic}, tính được kết quả bằng {num_val}."
            else:  # ESSAY
                content = f"[{subj} – {diff}] Câu hỏi tự luận vận dụng cao chủ đề {topic} ({code}): Phân tích, lập luận và trình bày lời giải chi tiết."
                options = []
                answer_key = f"Biểu điểm chấm {code}: (1) Nêu đúng cơ sở lý thuyết (25%); (2) Lập luận chặt chẽ, tính toán chính xác (50%); (3) Liên hệ thực tiễn/kết luận (25%)."
                explanation = f"Hướng dẫn chấm chi tiết của tổ {dept} cho câu {code}."

            out.append({
                "source_ref": code,
                "subject_id": subj,
                "department_id": dept,
                "grade": 12,
                "topic": topic,
                "type": q_type,
                "difficulty": diff,
                "content": content,
                "answer_key": answer_key,
                "explanation": explanation,
                "owner": owner,
                "status": status,
                "reviewer": reviewer,
                "reviewed_at": reviewed_at,
                "review_notes": review_notes,
                "options": options,
            })
    return out


def build_m5_copy_sql(payload: dict, vnhsge_dir: Path, seed: int = 27112026) -> tuple[str, dict]:
    """Return PostgreSQL COPY blocks for M5 staging tables + metadata summary."""
    rng = random.Random(seed + 505)
    vnhsge_questions, vnhsge_counts = parse_vnhsge_dataset(vnhsge_dir)

    # Index APPROVED VNHSGE questions by subject
    vnhsge_by_subj: dict[str, list[dict]] = {}
    for q in vnhsge_questions:
        if q["status"] == "APPROVED":
            vnhsge_by_subj.setdefault(q["subject_id"], []).append(q)

    teacher_questions = build_teacher_questions(payload["staff"])
    tq_by_subj_type: dict[tuple[str, str], list[dict]] = {}
    for tq in teacher_questions:
        if tq["status"] == "APPROVED":
            tq_by_subj_type.setdefault((tq["subject_id"], tq["type"]), []).append(tq)

    head_by_dept = {s["department"]: s["username"] for s in payload["staff"] if s["department_role"] == "HEAD"}
    teachers_by_subj: dict[str, list[str]] = {}
    for s in payload["staff"]:
        if s["subject"]:
            teachers_by_subj.setdefault(s["subject"], []).append(s["username"])

    # Active Grade 12 classes & rosters in 2026-2027
    g12_rosters: dict[str, list[str]] = {f"12A{i}": [] for i in range(1, 5)}
    for enr in payload["enrollments"]:
        if enr["year"] == 2026 and enr["class_name"] in g12_rosters and enr["status"] == "STUDYING":
            g12_rosters[enr["class_name"]].append(enr["student"])
    for cname in g12_rosters:
        g12_rosters[cname].sort()

    # Deterministic student ability in [0.42, 0.94]
    student_skill: dict[str, float] = {}
    for st_row in payload["students"]:
        uname = st_row["username"]
        raw_skill = 0.70 + rng.gauss(0.0, 0.11)
        student_skill[uname] = max(0.42, min(0.94, raw_skill))

    # Build 32 exams across all 8 departments (including TIN_HOC / GDTC-QPAN via TIN_HOC & 9 VNHSGE subjects)
    # Specifically:
    # - 14 assigned APPROVED exams on Grade 12 classes (tuned so total attempts = 1,512 across 168 Grade 12 students!)
    # - 8 department-bank APPROVED exams (not assigned yet, shared in library)
    # - 6 SHARED exams (awaiting department head review)
    # - 4 DRAFT exams (private teacher drafts)
    exam_specs = [
        # --- Assigned Grade 12 exams generating 1,512 attempts (9 exams per class * 168 students = 1,512!) ---
        # 1. Benchmark 40-question Math Mock Exam -> assigned to ALL 4 classes (12A1..12A4 = 168 attempts; 12A1 has 42 students!)
        {"code": "DS-EXAM-001", "subj": "TOAN", "type": "MOCK", "dur": 90, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề thi thử Tốt nghiệp THPT 2027 — Môn Toán (Đợt 1, 40 câu)",
         "vnhsge_n": 34, "tf_n": 3, "sa_n": 2, "essay_n": 0, "mcq_extra": 1,
         "classes": ["12A1", "12A2", "12A3", "12A4"], "open": "2026-10-15 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},
        # 2. Math Quiz 15p -> all 4 classes (168 attempts)
        {"code": "DS-EXAM-002", "subj": "TOAN", "type": "QUIZ15", "dur": 20, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề ôn tập 15 phút Giải tích 12 — Cực trị & Tiệm cận hàm số",
         "vnhsge_n": 12, "tf_n": 2, "sa_n": 2, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A1", "12A2", "12A3", "12A4"], "open": "2026-10-01 07:00:00+07", "close": "2026-11-15 23:59:00+07", "max_att": 2, "take_all": True, "grade_essay": True},
        # 3. English Mock -> all 4 classes (168 attempts)
        {"code": "DS-EXAM-003", "subj": "ANH", "type": "MOCK", "dur": 50, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề luyện thi Tốt nghiệp THPT 2027 — Tiếng Anh (Đề số 1)",
         "vnhsge_n": 25, "tf_n": 0, "sa_n": 0, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A1", "12A2", "12A3", "12A4"], "open": "2026-10-20 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},
        # 4. English Practice -> all 4 classes (168 attempts)
        {"code": "DS-EXAM-004", "subj": "ANH", "type": "PRACTICE", "dur": 35, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Chuyên đề Đọc hiểu & Ngữ pháp Tiếng Anh 12 HK1",
         "vnhsge_n": 18, "tf_n": 2, "sa_n": 0, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A1", "12A2", "12A3", "12A4"], "open": "2026-11-01 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},
        # 5. History Midterm Practice -> all 4 classes (168 attempts)
        {"code": "DS-EXAM-005", "subj": "SU", "type": "MIDTERM", "dur": 45, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề ôn tập Giữa kỳ I Lịch sử 12 — Thế giới & Việt Nam 1945–1975",
         "vnhsge_n": 16, "tf_n": 3, "sa_n": 0, "essay_n": 0, "mcq_extra": 1,
         "classes": ["12A1", "12A2", "12A3", "12A4"], "open": "2026-10-25 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 2, "take_all": True, "grade_essay": True},
        # 6. Literature Essay Practice (GRADED essays for 12A1, 12A2; SUBMITTED pending manual grading for 12A3, 12A4!) -> 168 attempts
        {"code": "DS-EXAM-006", "subj": "VAN", "type": "MIDTERM", "dur": 90, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề luyện viết Nghị luận xã hội & Đọc hiểu Ngữ văn 12 HK1",
         "vnhsge_n": 2, "tf_n": 0, "sa_n": 0, "essay_n": 1, "mcq_extra": 0,
         "classes": ["12A1", "12A2", "12A3", "12A4"], "open": "2026-11-05 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 2, "take_all": True, "grade_essay": "HALF"},

        # --- Combination-specific exams so EVERY class gets 3 more completed exams (= 9 * 168 = 1,512 total attempts!) ---
        # Physics: 12A1, 12A2, 12A4 (3 * 42 = 126 attempts)
        {"code": "DS-EXAM-007", "subj": "LY", "type": "MOCK", "dur": 50, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề ôn tập Vật lí 12 — Vật lí nhiệt & Khí lí tưởng",
         "vnhsge_n": 16, "tf_n": 3, "sa_n": 2, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A1", "12A2", "12A4"], "open": "2026-11-02 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},
        # Chemistry: 12A1, 12A2 (2 * 42 = 84 attempts)
        {"code": "DS-EXAM-008", "subj": "HOA", "type": "MOCK", "dur": 50, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề ôn tập Hóa học 12 — Ester, Lipid & Carbohydrate",
         "vnhsge_n": 16, "tf_n": 3, "sa_n": 2, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A1", "12A2"], "open": "2026-11-04 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},
        # Biology: 12A1, 12A4 (2 * 42 = 84 attempts)
        {"code": "DS-EXAM-009", "subj": "SINH", "type": "PRACTICE", "dur": 45, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề luyện tập Sinh học 12 — Cơ chế di truyền & Biến dị",
         "vnhsge_n": 16, "tf_n": 3, "sa_n": 1, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A1", "12A4"], "open": "2026-11-08 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},
        # Informatics: 12A2, 12A3 (2 * 42 = 84 attempts)
        {"code": "DS-EXAM-010", "subj": "TIN_HOC", "type": "PRACTICE", "dur": 45, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề thực hành trắc nghiệm Tin học 12 — SQL & Mạng máy tính",
         "vnhsge_n": 0, "tf_n": 3, "sa_n": 2, "essay_n": 0, "mcq_extra": 1,
         "classes": ["12A2", "12A3"], "open": "2026-11-09 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},
        # Geography: 12A3, 12A4 (2 * 42 = 84 attempts)
        {"code": "DS-EXAM-011", "subj": "DIA", "type": "MOCK", "dur": 50, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề ôn tập Địa lí 12 — Tự nhiên & Dân cư Việt Nam",
         "vnhsge_n": 16, "tf_n": 3, "sa_n": 1, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A3", "12A4"], "open": "2026-11-10 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},
        # Civic Education (GDKT&PL): 12A3 (1 * 42 = 42 attempts)
        {"code": "DS-EXAM-012", "subj": "GDCD", "type": "MOCK", "dur": 50, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề ôn tập GDKT&PL 12 — Tăng trưởng kinh tế & Hội nhập quốc tế",
         "vnhsge_n": 18, "tf_n": 2, "sa_n": 0, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A3"], "open": "2026-11-12 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": True, "grade_essay": True},

        # --- Open / Upcoming assigned exams with 0 attempts so students also see fresh untouched assignments ---
        {"code": "DS-EXAM-013", "subj": "TOAN", "type": "FINAL", "dur": 90, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề cương ôn tập Cuối học kỳ I Toán 12 (Đề mở luyện tập)",
         "vnhsge_n": 20, "tf_n": 3, "sa_n": 2, "essay_n": 1, "mcq_extra": 0,
         "classes": ["12A1", "12A2", "12A3", "12A4"], "open": "2026-11-25 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 3, "take_all": False, "grade_essay": False},
        {"code": "DS-EXAM-014", "subj": "ANH", "type": "FINAL", "dur": 60, "status": "APPROVED", "vis": "STUDENTS",
         "title": "Đề thi thử Cuối học kỳ I Tiếng Anh 12 (Sắp mở)",
         "vnhsge_n": 30, "tf_n": 0, "sa_n": 0, "essay_n": 0, "mcq_extra": 0,
         "classes": ["12A1", "12A2", "12A3", "12A4"], "open": "2027-04-15 07:00:00+07", "close": "2027-05-31 23:59:00+07", "max_att": 2, "take_all": False, "grade_essay": False},

        # --- 8 Department-Approved Shared Exams (status=APPROVED, visibility=DEPARTMENT) ---
        {"code": "DS-EXAM-015", "subj": "TOAN", "type": "MOCK", "dur": 90, "status": "APPROVED", "vis": "DEPARTMENT",
         "title": "Đề nguồn Tổ Toán — Khảo sát chất lượng lớp 12 đợt 2", "vnhsge_n": 25, "tf_n": 3, "sa_n": 2, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-016", "subj": "VAN", "type": "FINAL", "dur": 120, "status": "APPROVED", "vis": "DEPARTMENT",
         "title": "Đề nguồn Tổ Ngữ văn — Cuối học kỳ I khối 12", "vnhsge_n": 3, "tf_n": 0, "sa_n": 0, "essay_n": 1, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-017", "subj": "ANH", "type": "MOCK", "dur": 50, "status": "APPROVED", "vis": "DEPARTMENT",
         "title": "Đề nguồn Tổ Ngoại ngữ — Luyện chuyên sâu Từ vựng & Đọc hiểu", "vnhsge_n": 25, "tf_n": 0, "sa_n": 0, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-018", "subj": "LY", "type": "FINAL", "dur": 50, "status": "APPROVED", "vis": "DEPARTMENT",
         "title": "Đề nguồn Tổ Lý – CN — Cuối học kỳ I Vật lí 12", "vnhsge_n": 18, "tf_n": 3, "sa_n": 2, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-019", "subj": "HOA", "type": "FINAL", "dur": 50, "status": "APPROVED", "vis": "DEPARTMENT",
         "title": "Đề nguồn Tổ Hóa – Sinh — Cuối học kỳ I Hóa học 12", "vnhsge_n": 18, "tf_n": 3, "sa_n": 2, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-020", "subj": "SINH", "type": "MOCK", "dur": 50, "status": "APPROVED", "vis": "DEPARTMENT",
         "title": "Đề nguồn Tổ Hóa – Sinh — Thi thử Tốt nghiệp Sinh học 12", "vnhsge_n": 20, "tf_n": 3, "sa_n": 2, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-021", "subj": "SU", "type": "FINAL", "dur": 50, "status": "APPROVED", "vis": "DEPARTMENT",
         "title": "Đề nguồn Tổ Sử – Địa – GDKT&PL — Cuối kỳ I Lịch sử 12", "vnhsge_n": 20, "tf_n": 3, "sa_n": 0, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-022", "subj": "DIA", "type": "FINAL", "dur": 50, "status": "APPROVED", "vis": "DEPARTMENT",
         "title": "Đề nguồn Tổ Sử – Địa – GDKT&PL — Cuối kỳ I Địa lí 12", "vnhsge_n": 20, "tf_n": 3, "sa_n": 1, "essay_n": 0, "mcq_extra": 0, "classes": []},

        # --- 6 SHARED Exams Pending Department Head Approval (status=SHARED, visibility=DEPARTMENT) ---
        {"code": "DS-EXAM-023", "subj": "TOAN", "type": "PRACTICE", "dur": 45, "status": "SHARED", "vis": "DEPARTMENT",
         "title": "Đề chia sẻ chờ duyệt — Chuyên đề Hình học không gian Oxyz", "vnhsge_n": 15, "tf_n": 2, "sa_n": 2, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-024", "subj": "VAN", "type": "PRACTICE", "dur": 90, "status": "SHARED", "vis": "DEPARTMENT",
         "title": "Đề chia sẻ chờ duyệt — Đọc hiểu văn bản nghị luận hiện đại", "vnhsge_n": 2, "tf_n": 0, "sa_n": 0, "essay_n": 1, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-025", "subj": "LY", "type": "QUIZ15", "dur": 15, "status": "SHARED", "vis": "DEPARTMENT",
         "title": "Đề chia sẻ chờ duyệt — Kiểm tra 15 phút Từ trường", "vnhsge_n": 10, "tf_n": 2, "sa_n": 0, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-026", "subj": "HOA", "type": "QUIZ15", "dur": 15, "status": "SHARED", "vis": "DEPARTMENT",
         "title": "Đề chia sẻ chờ duyệt — Kiểm tra 15 phút Hợp chất chứa Nitrogen", "vnhsge_n": 10, "tf_n": 2, "sa_n": 0, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-027", "subj": "GDCD", "type": "FINAL", "dur": 45, "status": "SHARED", "vis": "DEPARTMENT",
         "title": "Đề chia sẻ chờ duyệt — Đề cương Cuối kỳ I GDKT&PL 12", "vnhsge_n": 18, "tf_n": 2, "sa_n": 0, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-028", "subj": "TIN_HOC", "type": "MIDTERM", "dur": 45, "status": "SHARED", "vis": "DEPARTMENT",
         "title": "Đề chia sẻ chờ duyệt — Ôn tập Truy vấn SQL & Thiết kế CSDL", "vnhsge_n": 0, "tf_n": 3, "sa_n": 2, "essay_n": 1, "mcq_extra": 1, "classes": []},

        # --- 4 Private Teacher DRAFT Exams (status=DRAFT, visibility=OWNER) ---
        {"code": "DS-EXAM-029", "subj": "VAN", "type": "MOCK", "dur": 120, "status": "DRAFT", "vis": "OWNER",
         "title": "Bản nháp — Đề thi thử Tốt nghiệp THPT Ngữ văn 12 (Đợt 2)", "vnhsge_n": 2, "tf_n": 0, "sa_n": 0, "essay_n": 1, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-030", "subj": "SINH", "type": "QUIZ15", "dur": 15, "status": "DRAFT", "vis": "OWNER",
         "title": "Bản nháp — Trắc nghiệm nhanh Di truyền quần thể", "vnhsge_n": 10, "tf_n": 1, "sa_n": 1, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-031", "subj": "SU", "type": "QUIZ15", "dur": 15, "status": "DRAFT", "vis": "OWNER",
         "title": "Bản nháp — Kiểm tra 15 phút ASEAN và Liên Hợp Quốc", "vnhsge_n": 12, "tf_n": 0, "sa_n": 0, "essay_n": 0, "mcq_extra": 0, "classes": []},
        {"code": "DS-EXAM-032", "subj": "DIA", "type": "QUIZ15", "dur": 15, "status": "DRAFT", "vis": "OWNER",
         "title": "Bản nháp — Kiểm tra 15 phút Chuyển dịch cơ cấu ngành kinh tế", "vnhsge_n": 12, "tf_n": 0, "sa_n": 0, "essay_n": 0, "mcq_extra": 0, "classes": []},
    ]

    # Rolling cursors per VNHSGE subject so different exams pick diverse real questions
    vnhsge_cursor: dict[str, int] = {k: 0 for k in vnhsge_by_subj}

    q_copy_lines: list[str] = []
    opt_copy_lines: list[str] = []
    for tq in teacher_questions:
        q_copy_lines.append("\t".join([
            copy_escape(tq["source_ref"]),
            copy_escape(tq["subject_id"]),
            str(tq["grade"]),
            copy_escape(tq["topic"]),
            copy_escape(tq["type"]),
            copy_escape(tq["difficulty"]),
            copy_escape(tq["content"]),
            copy_escape(tq["answer_key"]),
            copy_escape(tq["explanation"]),
            copy_escape(tq["owner"]),
            copy_escape(tq["department_id"]),
            copy_escape(tq["status"]),
            copy_escape(tq["reviewer"]),
            copy_escape(tq["reviewed_at"]),
            copy_escape(tq["review_notes"]),
        ]))
        for opt in tq["options"]:
            opt_copy_lines.append("\t".join([
                copy_escape(tq["source_ref"]),
                str(opt["ordinal"]),
                copy_escape(opt["label"]),
                copy_escape(opt["content"]),
                "t" if opt["is_correct"] else "f",
            ]))

    exam_copy_lines: list[str] = []
    eq_copy_lines: list[str] = []
    asg_copy_lines: list[str] = []
    att_copy_lines: list[str] = []
    ans_copy_lines: list[str] = []

    att_seq = 0
    graded_attempts = 0
    pending_essay_attempts = 0

    for ex_idx, spec in enumerate(exam_specs, start=1):
        subj = spec["subj"]
        dept = SUBJECT_DEPT[subj]
        t_pool = teachers_by_subj[subj]
        owner = t_pool[(ex_idx - 1) % len(t_pool)]
        head_user = head_by_dept[dept]
        reviewer = head_user if spec["status"] == "APPROVED" else None
        reviewed_at = "2026-10-14 14:00:00+07" if spec["status"] == "APPROVED" else None
        review_notes = "Tổ trưởng chuyên môn đã thẩm định nội dung và ma trận đề." if spec["status"] == "APPROVED" else None

        # Select questions for this exam
        chosen_q: list[dict] = []
        vn_pool = vnhsge_by_subj.get(subj, [])
        vn_n = spec["vnhsge_n"]
        if vn_n > 0:
            cur = vnhsge_cursor[subj]
            for k in range(vn_n):
                q_item = vn_pool[(cur + k) % len(vn_pool)]
                chosen_q.append({
                    "source": "VNHSGE",
                    "source_ref": q_item["source_ref"],
                    "type": q_item["type"],
                    "answer_key": q_item["answer_key"],
                })
            vnhsge_cursor[subj] = (cur + vn_n) % len(vn_pool)

        for extra_type, extra_key in (("MCQ", "mcq_extra"), ("TRUE_FALSE_4", "tf_n"), ("SHORT_ANSWER", "sa_n"), ("ESSAY", "essay_n")):
            cnt = spec[extra_key]
            if cnt > 0:
                pool_t = tq_by_subj_type[(subj, extra_type)]
                for k in range(cnt):
                    tq_item = pool_t[k % len(pool_t)]
                    chosen_q.append({
                        "source": "TEACHER",
                        "source_ref": tq_item["source_ref"],
                        "type": tq_item["type"],
                        "answer_key": tq_item["answer_key"],
                    })

        # Assign exact points summing to 10.00
        total_pts = Decimal("10.00")
        n_q = len(chosen_q)
        base_pt = (total_pts / Decimal(n_q)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        pts_list = [base_pt] * n_q
        pts_list[-1] = total_pts - base_pt * Decimal(n_q - 1)

        created_at = f"2026-10-{(ex_idx % 20) + 1:02d} 08:30:00+07"
        exam_copy_lines.append("\t".join([
            copy_escape(spec["code"]),
            copy_escape(spec["title"]),
            copy_escape(f"Đề ôn tập môn {subj} khối 12 thuộc ngân hàng đề tổ {dept}."),
            copy_escape(subj),
            "12",
            copy_escape(spec["type"]),
            str(spec["dur"]),
            str(total_pts),
            copy_escape(spec["vis"]),
            copy_escape(spec["status"]),
            str(20261100 + ex_idx),
            copy_escape(owner),
            copy_escape(dept),
            copy_escape(reviewer),
            copy_escape(reviewed_at),
            copy_escape(review_notes),
            copy_escape(created_at),
        ]))

        for ord_no, (q_entry, pt_val) in enumerate(zip(chosen_q, pts_list), start=1):
            eq_copy_lines.append("\t".join([
                copy_escape(spec["code"]),
                copy_escape(q_entry["source"]),
                copy_escape(q_entry["source_ref"]),
                str(ord_no),
                str(pt_val),
            ]))

        for cls_name in spec["classes"]:
            asg_copy_lines.append("\t".join([
                copy_escape(spec["code"]),
                copy_escape(cls_name),
                copy_escape(spec["open"]),
                copy_escape(spec["close"]),
                str(spec["max_att"]),
                copy_escape(owner),
            ]))

            if not spec.get("take_all"):
                continue

            roster = g12_rosters[cls_name]
            for st_idx, st_uname in enumerate(roster):
                att_seq += 1
                skill = student_skill[st_uname]
                # Small deterministic subject affinity (CRC32, independent of PYTHONHASHSEED)
                crc = zlib.crc32(f"{st_uname}:{subj}".encode("utf-8"))
                subj_bias = (((crc & 0xFF) / 255.0) - 0.5) * 0.12
                p_right = max(0.30, min(0.96, skill + subj_bias))

                day_num = 10 + ((ex_idx + st_idx) % 16)
                hour_num = 14 + (st_idx % 6)
                min_num = (st_idx * 7) % 45
                started_at = f"2026-11-{day_num:02d} {hour_num:02d}:{min_num:02d}:00+07"
                submitted_at = f"2026-11-{day_num:02d} {hour_num:02d}:{min_num + 14:02d}:30+07"
                expires_at = f"2026-11-{day_num:02d} {hour_num + 1:02d}:{min_num:02d}:00+07"

                auto_sum = Decimal("0.00")
                manual_sum = Decimal("0.00")
                has_essay = False
                should_grade_essay = (
                    spec["grade_essay"] is True
                    or (spec["grade_essay"] == "HALF" and cls_name in ("12A1", "12A2"))
                )

                for q_entry, pt_val in zip(chosen_q, pts_list):
                    qt = q_entry["type"]
                    akey = q_entry["answer_key"]
                    if qt == "MCQ":
                        if rng.random() < p_right:
                            s_ans = akey
                        else:
                            wrongs = [c for c in ("A", "B", "C", "D") if c != akey]
                            s_ans = rng.choice(wrongs)
                        sc, is_ok = grade_auto(qt, pt_val, akey, s_ans)
                        auto_sum += sc
                        ans_copy_lines.append("\t".join([
                            str(att_seq), copy_escape(q_entry["source"]), copy_escape(q_entry["source_ref"]),
                            copy_escape(s_ans), "t" if is_ok else "f", str(sc), "\\N", "\\N", "\\N",
                        ]))
                    elif qt == "TRUE_FALSE_4":
                        exp_map = dict(p.split(":") for p in akey.split(","))
                        chosen_tf = []
                        for sub_k in ("a", "b", "c", "d"):
                            exp_v = exp_map[sub_k]
                            got_v = exp_v if rng.random() < p_right else ("F" if exp_v == "T" else "T")
                            chosen_tf.append(f"{sub_k}:{got_v}")
                        s_ans = ",".join(chosen_tf)
                        sc, is_ok = grade_auto(qt, pt_val, akey, s_ans)
                        auto_sum += sc
                        ans_copy_lines.append("\t".join([
                            str(att_seq), copy_escape(q_entry["source"]), copy_escape(q_entry["source_ref"]),
                            copy_escape(s_ans), "t" if is_ok else "f", str(sc), "\\N", "\\N", "\\N",
                        ]))
                    elif qt == "SHORT_ANSWER":
                        s_ans = akey if rng.random() < (p_right * 0.88) else str(int(akey) + rng.choice((-2, -1, 1, 2)))
                        sc, is_ok = grade_auto(qt, pt_val, akey, s_ans)
                        auto_sum += sc
                        ans_copy_lines.append("\t".join([
                            str(att_seq), copy_escape(q_entry["source"]), copy_escape(q_entry["source_ref"]),
                            copy_escape(s_ans), "t" if is_ok else "f", str(sc), "\\N", "\\N", "\\N",
                        ]))
                    else:  # ESSAY
                        has_essay = True
                        s_ans = f"Bài làm tự luận của học sinh {st_uname}: Phân tích luận điểm trọng tâm, dẫn chứng tiêu biểu và rút ra bài học nhận thức."
                        if should_grade_essay:
                            ratio = Decimal(str(round(max(0.50, min(0.95, p_right)), 2)))
                            m_sc = q_round(pt_val * ratio)
                            manual_sum += m_sc
                            ans_copy_lines.append("\t".join([
                                str(att_seq), copy_escape(q_entry["source"]), copy_escape(q_entry["source_ref"]),
                                copy_escape(s_ans), "t" if m_sc >= pt_val * Decimal("0.5") else "f",
                                str(m_sc), copy_escape("Bố cục rõ ràng, lập luận phù hợp yêu cầu đề."),
                                copy_escape(owner), copy_escape("2026-11-26 16:00:00+07"),
                            ]))
                        else:
                            ans_copy_lines.append("\t".join([
                                str(att_seq), copy_escape(q_entry["source"]), copy_escape(q_entry["source_ref"]),
                                copy_escape(s_ans), "\\N", "\\N", "\\N", "\\N", "\\N",
                            ]))

                if has_essay and not should_grade_essay:
                    att_status = "SUBMITTED"
                    manual_str = "\\N"
                    final_str = "\\N"
                    pending_essay_attempts += 1
                else:
                    att_status = "GRADED"
                    manual_str = str(manual_sum) if has_essay else "0.00"
                    final_str = str(q_round(auto_sum + manual_sum))
                    graded_attempts += 1

                att_copy_lines.append("\t".join([
                    str(att_seq),
                    copy_escape(spec["code"]),
                    copy_escape(cls_name),
                    copy_escape(st_uname),
                    "1",
                    copy_escape(started_at),
                    copy_escape(expires_at),
                    copy_escape(submitted_at),
                    str(100000 + att_seq),
                    str(q_round(auto_sum)),
                    manual_str,
                    final_str,
                    copy_escape(att_status),
                ]))

    blocks = [
        "COPY ds_stage_qb_questions(source_ref, subject_id, grade, topic, type, difficulty, content, answer_key, explanation, owner, department_id, status, reviewer, reviewed_at, review_notes) FROM STDIN;",
        *q_copy_lines,
        "\\.",
        "COPY ds_stage_qb_options(source_ref, ordinal, label, content, is_correct) FROM STDIN;",
        *opt_copy_lines,
        "\\.",
        "COPY ds_stage_qb_exams(external_code, title, description, subject_id, grade, exam_type, duration_min, total_points, visibility, status, generator_seed, owner, department_id, reviewer, reviewed_at, review_notes, created_at) FROM STDIN;",
        *exam_copy_lines,
        "\\.",
        "COPY ds_stage_qb_exam_questions(external_code, q_source, q_source_ref, ordinal, points) FROM STDIN;",
        *eq_copy_lines,
        "\\.",
        "COPY ds_stage_qb_assignments(external_code, class_name, open_at, close_at, max_attempts, assigned_by) FROM STDIN;",
        *asg_copy_lines,
        "\\.",
        "COPY ds_stage_qb_attempts(seq, external_code, class_name, student, attempt_no, started_at, expires_at, submitted_at, shuffle_seed, auto_score, manual_score, final_score, status) FROM STDIN;",
        *att_copy_lines,
        "\\.",
        "COPY ds_stage_qb_answers(att_seq, q_source, q_source_ref, answer, is_correct, score, teacher_comment, graded_by, graded_at) FROM STDIN;",
        *ans_copy_lines,
        "\\.",
    ]

    meta = {
        "vnhsgeTotal": sum(vnhsge_counts.values()),
        "vnhsgeBySubject": vnhsge_counts,
        "teacherQuestions": len(teacher_questions),
        "exams": len(exam_specs),
        "attempts": att_seq,
        "gradedAttempts": graded_attempts,
        "pendingEssayAttempts": pending_essay_attempts,
    }
    return "\n".join(blocks) + "\n", meta


if __name__ == "__main__":
    print(json.dumps({"module": "seed_m5_generator", "ready": True}))
