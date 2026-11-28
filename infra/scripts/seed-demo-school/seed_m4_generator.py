"""Deterministic M4 data generator for seed-demo-school: V32 dept plans/meetings, V33 190/219/8 digital library + ~600 digital loans & progress, V34 300 titles / 1000 copies / 562 cards / 420 physical loans."""
from __future__ import annotations

from datetime import date, timedelta
import importlib.util
from pathlib import Path
import random


def load_v33_builder(repo_root: Path):
    script_path = repo_root / "infra" / "scripts" / "import-library" / "import_digital_library.py"
    spec = importlib.util.spec_from_file_location("import_digital_library", script_path)
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod.build_payload(repo_root / "phan-van-hon-local" / "thu-vien-so" / "data")


REF_LITERATURE_SEED = [
    ("Truyện Kiều", "Nguyễn Du", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", None),
    ("Số đỏ", "Vũ Trọng Phụng", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 11),
    ("Chí Phèo và tuyển tập truyện ngắn", "Nam Cao", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 11),
    ("Vợ nhặt – Tuyển tập truyện ngắn", "Kim Lân", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 12),
    ("Rừng xà nu", "Nguyễn Trung Thành", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 12),
    ("Chiếc thuyền ngoài xa", "Nguyễn Minh Châu", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 12),
    ("Nhật ký trong tù", "Hồ Chí Minh", "Nhà xuất bản Chính trị quốc gia", "VAN_HOC", "VAN", 11),
    ("Đất rừng phương Nam", "Đoàn Giỏi", "Nhà xuất bản Kim Đồng", "VAN_HOC", "VAN", 10),
    ("Dế Mèn phiêu lưu ký", "Tô Hoài", "Nhà xuất bản Kim Đồng", "VAN_HOC", "VAN", 10),
    ("Tuổi thơ dữ dội", "Phùng Quán", "Nhà xuất bản Kim Đồng", "VAN_HOC", "VAN", 10),
    ("Người lái đò Sông Đà", "Nguyễn Tuân", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 12),
    ("Ai đã đặt tên cho dòng sông?", "Hoàng Phủ Ngọc Tường", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 12),
    ("Tắt đèn", "Ngô Tất Tố", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 10),
    ("Hai đứa trẻ", "Thạch Lam", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 11),
    ("Chữ người tử tù", "Nguyễn Tuân", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 11),
    ("Bình Ngô đại cáo – Nghiên cứu & bình giảng", "Nguyễn Trãi", "Nhà xuất bản Giáo dục Việt Nam", "THAM_KHAO", "VAN", 10),
    ("Thơ mới Việt Nam 1932–1945", "Hoài Thanh – Hoài Chân", "Nhà xuất bản Văn học", "VAN_HOC", "VAN", 11),
]

REF_SUBJECT_TEMPLATES = [
    ("TOAN", "Toán", "Trần Nam Dũng"),
    ("VAN", "Ngữ văn", "Nguyễn Thành Thi"),
    ("ANH", "Tiếng Anh", "Hoàng Văn Vân"),
    ("LY", "Vật lí", "Phạm Nguyễn Thành Vinh"),
    ("HOA", "Hóa học", "Cao Cự Giác"),
    ("SINH", "Sinh học", "Đinh Đoàn Long"),
    ("SU", "Lịch sử", "Hà Minh Hồng"),
    ("DIA", "Địa lí", "Nguyễn Kim Hồng"),
    ("GDCD", "Giáo dục Kinh tế và Pháp luật", "Huỳnh Văn Sơn"),
    ("TIN_HOC", "Tin học", "Hồ Sĩ Đàm"),
    ("CONG_NGHE", "Công nghệ", "Lê Huy Hoàng"),
]


def build_m4_data(base_payload: dict, repo_root: Path, seed_value: int) -> dict:
    rng = random.Random(seed_value + 404)
    v33 = load_v33_builder(repo_root)

    staff = base_payload["staff"]
    students = base_payload["students"]
    studying_students = [s for s in students if s["status"] == "STUDYING"]

    vp_chuyen_mon = next(s["username"] for s in staff if s["role"] == "pho_hieu_truong")
    librarian = next(s["username"] for s in staff if s["role"] == "thu_thu")

    # 1. Department Plans (64) & Meetings (24) + Attendees (126)
    by_dept: dict[str, list[dict]] = {}
    for s in staff:
        if s["subject"] is not None:
            by_dept.setdefault(s["department"], []).append(s)

    dept_plans = []
    dept_meetings = []
    dept_attendees = []

    for d_idx, (dept_id, members) in enumerate(sorted(by_dept.items())):
        head = next(m["username"] for m in members if m["department_role"] == "HEAD")
        deputy = next(m["username"] for m in members if m["department_role"] == "DEPUTY")
        regulars = [m["username"] for m in members if m["department_role"] == "MEMBER"]
        m0 = regulars[0] if regulars else deputy

        plan_specs = [
            ("TEACHING", "YEAR", "2026-2027", f"Kế hoạch dạy học năm học 2026–2027 ({dept_id})",
             "Phân phối chương trình, chuyên đề lựa chọn và kiểm tra đánh giá theo Thông tư 22.",
             "APPROVED_BY_VP", deputy, head, vp_chuyen_mon, "Phê duyệt triển khai toàn tổ", 55, 2),
            ("MEETING", "YEAR", "2026-2027", f"Kế hoạch sinh hoạt chuyên môn năm học 2026–2027 ({dept_id})",
             "Sinh hoạt chuyên môn theo nghiên cứu bài học và xây dựng ngân hàng câu hỏi.",
             "APPROVED_BY_VP", head, None, vp_chuyen_mon, "Đồng ý kế hoạch do Tổ trưởng trình", 60, 1),
            ("TEACHING", "MONTH", "2026-09", f"Kế hoạch chuyên môn tháng 09/2026 ({dept_id})",
             "Ổn định nền nếp đầu năm, thống nhất tiêu chí đánh giá thường xuyên.",
             "APPROVED_BY_VP", m0, head, vp_chuyen_mon, "Đã hoàn thành tốt", 100, 2),
            ("TEACHING", "MONTH", "2026-10", f"Kế hoạch chuyên môn tháng 10/2026 ({dept_id}) – Đã chỉnh sửa sau góp ý",
             "Bổ sung ma trận kiểm tra giữa kỳ I và phân công ra đề minh họa sau khi tiếp thu góp ý.",
             "APPROVED_BY_VP", m0, head, vp_chuyen_mon, "Đã bổ sung đầy đủ sau lần trả lại trước, nhất trí duyệt", 100, 4),
            ("TEACHING", "MONTH", "2026-11", f"Kế hoạch chuyên môn tháng 11/2026 ({dept_id})",
             "Tổ chức thao giảng chào mừng 20/11 và rút kinh nghiệm đề giữa kỳ I.",
             "APPROVED_BY_HEAD", deputy, head, head, "Nhất trí trình BGH phê duyệt", 75, 1),
            ("MEETING", "MONTH", "2026-12", f"Kế hoạch ôn tập cuối học kỳ I tháng 12/2026 ({dept_id})",
             "Đề cương ôn tập cuối kỳ I cho 3 khối 10, 11, 12 và lịch phụ đạo.",
             "SUBMITTED", m0, None, None, None, 25, 1),
            ("TEACHING", "MONTH", "2027-01", f"Kế hoạch chuyên môn tháng 01/2027 ({dept_id})",
             "Sơ kết học kỳ I và triển khai phân phối chương trình học kỳ II.",
             "REJECTED", m0, None, head, "Cần bổ sung danh sách học sinh cần hỗ trợ và lịch thi bù cuối kỳ I", 15, 2),
            ("TEACHING", "MONTH", "2027-02", f"Kế hoạch chuyên môn tháng 02/2027 ({dept_id})",
             "Dự thảo chuyên đề bồi dưỡng học sinh giỏi cấp Thành phố.",
             "DRAFT", deputy, None, None, None, 0, 0),
        ]
        for p_idx, sp in enumerate(plan_specs, 1):
            dept_plans.append({
                "department_id": dept_id,
                "plan_no": p_idx,
                "plan_type": sp[0],
                "period": sp[1],
                "period_value": sp[2],
                "title": sp[3],
                "content": sp[4],
                "status": sp[5],
                "author": sp[6],
                "head_reviewer": sp[7],
                "reviewer": sp[8],
                "review_notes": sp[9],
                "progress_percent": sp[10],
                "version": sp[11],
                "created_at": f"2026-09-{5 + p_idx:02d}T08:00:00+07:00",
                "reviewed_at": f"2026-09-{8 + p_idx:02d}T10:30:00+07:00" if sp[8] else None,
            })

        # Điều 13 khoản 3 Thông tư 15/2026/TT-BGDĐT (Điều lệ trường phổ thông, thay TT32/2020): tổ chuyên môn sinh hoạt ít nhất 01 lần trong 02 tuần.
        # Từ 05/09/2026 đến 28/11/2026 (12 tuần HK1): 6 buổi DONE (2 tuần/lần, đủ biên bản + điểm danh) + 1 buổi SCHEDULED (05/12/2026, chưa có biên bản & chưa điểm danh).
        meeting_specs = [
            (1, "2026-09-12T14:00:00+07:00", f"Phòng họp tổ {d_idx + 1}",
             f"Họp đầu năm học – Tuần 2 ({dept_id})",
             "Thống nhất quy chế chuyên môn, phân công giảng dạy và kế hoạch giáo dục của tổ năm học 2026–2027.",
             "100% thành viên biểu quyết thông qua phân phối chương trình, cụm chuyên đề lựa chọn và tiêu chí ĐĐGtx.",
             "DONE", deputy),
            (2, "2026-09-26T14:00:00+07:00", f"Phòng họp tổ {d_idx + 1}",
             f"Sinh hoạt chuyên môn định kỳ – Tuần 4 ({dept_id})",
             "Nghiên cứu bài học khối 10 CT GDPT 2018 và rà soát tiến độ nhập điểm thường xuyên đợt 1.",
             "Thống nhất thiết kế hoạt động khởi động – vận dụng thực tiễn và phân công dạy minh họa tuần 5.",
             "DONE", m0),
            (3, "2026-10-10T14:00:00+07:00", f"Phòng họp tổ {d_idx + 1}",
             f"Sinh hoạt chuyên môn định kỳ – Tuần 6 ({dept_id})",
             "Xây dựng ma trận, bản đặc tả đề kiểm tra giữa học kỳ I cho 3 khối 10, 11, 12.",
             "Tổ trưởng chốt ma trận đề GK1, phân công ra đề và phản biện chéo bảo mật trong tổ.",
             "DONE", deputy),
            (4, "2026-10-24T14:00:00+07:00", f"Phòng họp tổ {d_idx + 1}",
             f"Sinh hoạt chuyên môn định kỳ – Tuần 8 ({dept_id})",
             "Rút kinh nghiệm tiết dạy minh họa cụm chuyên đề học tập và chuẩn bị coi, chấm kiểm tra giữa kỳ I.",
             "Góp ý hoàn thiện học liệu số dùng chung của tổ; thống nhất biểu điểm chi tiết phần tự luận GK1.",
             "DONE", m0),
            (5, "2026-11-07T14:00:00+07:00", f"Phòng họp tổ {d_idx + 1}",
             f"Sinh hoạt chuyên môn định kỳ – Tuần 10 ({dept_id})",
             "Phân tích phổ điểm giữa học kỳ I, lập danh sách phụ đạo học sinh cần hỗ trợ và phát động thao giảng 20/11.",
             "Hoàn tất thống kê kết quả GK1; phân công giáo viên kèm cặp học sinh có điểm dưới 5,0.",
             "DONE", deputy),
            (6, "2026-11-21T14:00:00+07:00", f"Phòng họp tổ {d_idx + 1}",
             f"Sinh hoạt chuyên môn định kỳ – Tuần 12 ({dept_id})",
             "Tổng kết hội giảng chào mừng Ngày Nhà giáo Việt Nam 20/11 và duyệt ngân hàng câu hỏi ôn tập cuối kỳ I.",
             "Biểu dương các tiết thao giảng đạt loại Tốt; duyệt bổ sung câu hỏi ôn tập lên ngân hàng đề của tổ.",
             "DONE", m0),
            (7, "2026-12-05T14:00:00+07:00", f"Phòng họp tổ {d_idx + 1}",
             f"Sinh hoạt chuyên môn định kỳ – Tuần 14 ({dept_id})",
             "Rà soát tiến độ chương trình học kỳ I và thống nhất ma trận đề kiểm tra cuối học kỳ I.",
             None,
             "SCHEDULED", deputy),
        ]
        for m_no, sched, loc, title, agenda, minutes, m_status, sec in meeting_specs:
            dept_meetings.append({
                "department_id": dept_id,
                "meeting_no": m_no,
                "scheduled_at": sched,
                "location": loc,
                "title": title,
                "agenda": agenda,
                "minutes": minutes,
                "status": m_status,
                "secretary": sec,
                "created_by": head,
            })
            if m_status == "DONE":
                for mem_idx, mem in enumerate(members):
                    att = "PRESENT"
                    note = None
                    if m_no in (2, 5) and mem_idx == len(members) - 1:
                        att = "EXCUSED"
                        note = "Tham gia tập huấn chuyên môn cụm trường THPT"
                    dept_attendees.append({
                        "department_id": dept_id,
                        "meeting_no": m_no,
                        "username": mem["username"],
                        "attendance": att,
                        "note": note,
                    })

    # 2. Physical Book Titles (300 = 219 SGK + 81 Reference/Literature) & Copies (1,000)
    book_titles = []
    for idx, tb in enumerate(v33["textbooks"], 1):
        shelf_row = (idx - 1) // 25 + 1
        book_titles.append({
            "external_id": f"DS-BT-{idx:04d}",
            "isbn": f"978-604-0-{10000 + idx:05d}-{(idx * 7) % 10}",
            "title": tb["title"],
            "authors": "Hội đồng biên soạn SGK CT 2018",
            "publisher": tb["publisher"],
            "publish_year": 2024 + (idx % 3),
            "category": "SGK",
            "subject_id": tb["subject_id"],
            "grade": tb["grade"],
            "shelf_location": f"Kệ SGK-{tb['grade']}-T{shelf_row}",
            "cover_url": tb["cover_url"],
            "description": f"{tb['collection_name']} – Lớp {tb['grade']} ({tb['subject_label']}).",
        })

    for lit in REF_LITERATURE_SEED:
        idx = len(book_titles) + 1
        book_titles.append({
            "external_id": f"DS-BT-{idx:04d}",
            "isbn": f"978-604-2-{20000 + idx:05d}-{(idx * 3) % 10}",
            "title": lit[0],
            "authors": lit[1],
            "publisher": lit[2],
            "publish_year": 2023 + (idx % 3),
            "category": lit[3],
            "subject_id": lit[4],
            "grade": lit[5],
            "shelf_location": f"Kệ VH-{(idx % 4) + 1}",
            "cover_url": None,
            "description": f"Tác phẩm văn học & bình giảng phục vụ học tập THPT: {lit[0]}.",
        })

    kind_labels = [
        "Bồi dưỡng học sinh giỏi",
        "Tuyển tập 250 câu hỏi trắc nghiệm & tự luận",
        "Chuyên đề nâng cao và vận dụng thực tiễn",
        "Hướng dẫn ôn tập kiểm tra định kỳ",
        "Sổ tay kiến thức trọng tâm",
        "Phân dạng và phương pháp giải bài tập",
    ]
    t_cursor = 0
    while len(book_titles) < 300:
        idx = len(book_titles) + 1
        subj_id, subj_name, author_name = REF_SUBJECT_TEMPLATES[t_cursor % len(REF_SUBJECT_TEMPLATES)]
        grade = 10 + (t_cursor // len(REF_SUBJECT_TEMPLATES)) % 3
        klabel = kind_labels[(t_cursor // 3) % len(kind_labels)]
        t_cursor += 1
        book_titles.append({
            "external_id": f"DS-BT-{idx:04d}",
            "isbn": f"978-604-0-{30000 + idx:05d}-{(idx * 9) % 10}",
            "title": f"{klabel} {subj_name} {grade}",
            "authors": f"{author_name} (Chủ biên)",
            "publisher": "Nhà xuất bản Giáo dục Việt Nam" if idx % 2 == 0 else "Nhà xuất bản Đại học Sư phạm TP.HCM",
            "publish_year": 2024 + (idx % 3),
            "category": "THAM_KHAO",
            "subject_id": subj_id,
            "grade": grade,
            "shelf_location": f"Kệ TK-{subj_id[:4]}-{(idx % 3) + 1}",
            "cover_url": None,
            "description": f"Tài liệu tham khảo môn {subj_name} khối {grade} theo Chương trình GDPT 2018.",
        })

    # 1,000 copies: first 100 titles have 4 copies (400), remaining 200 titles have 3 copies (600)
    book_copies = []
    for t_idx, bt in enumerate(book_titles):
        n_copies = 4 if t_idx < 100 else 3
        for c_ord in range(n_copies):
            copy_num = len(book_copies) + 1
            barcode = f"DS-BC-{copy_num:04d}"
            source = "TANG" if copy_num % 9 == 0 else ("KHAC" if copy_num % 19 == 0 else "MUA")
            cond = "NEW" if copy_num % 3 == 0 else ("WORN" if copy_num % 7 == 0 else ("DAMAGED" if copy_num > 995 else "GOOD"))
            status = "RETIRED" if copy_num > 990 else "AVAILABLE"
            book_copies.append({
                "barcode": barcode,
                "title_ext_id": bt["external_id"],
                "acquired_at": "2024-08-15" if copy_num <= 650 else "2025-08-20",
                "source": source,
                "condition": cond,
                "status": status,
                "retired_at": "2026-08-25T09:00:00+07:00" if status == "RETIRED" else None,
            })
    assert len(book_copies) == 1000

    # 3. Library Cards: 504 studying students + 52 staff = 556 current cards + 6 replaced old cards = 562 rows
    old_cards = []
    current_cards = []
    active_student_cards = []
    overdue_eligible_cards = []

    for s_idx, stu in enumerate(studying_students):
        uname = stu["username"]
        num = stu["number"]
        if s_idx < 6:
            old_no = f"DS-TV-OLD-{s_idx + 1:04d}"
            old_cards.append({
                "card_no": old_no,
                "username": uname,
                "card_type": "STUDENT",
                "status": "REPLACED",
                "issued_at": "2025-09-05T08:00:00+07:00",
                "expires_at": "2026-08-31T23:59:59+07:00",
                "locked_at": "2026-09-10T09:00:00+07:00",
                "locked_reason": "Cấp lại thẻ mới do hỏng/mất thẻ cũ",
                "issued_by": librarian,
            })
            card_no = f"DS-TV-HS-{num:04d}-R1"
            current_cards.append({
                "card_no": card_no,
                "username": uname,
                "card_type": "STUDENT",
                "status": "ACTIVE",
                "issued_at": "2026-09-10T09:05:00+07:00",
                "expires_at": "2027-08-31T23:59:59+07:00",
                "locked_at": None,
                "locked_reason": None,
                "replaced_old_card_no": old_no,
                "issued_by": librarian,
            })
            active_student_cards.append(card_no)
        elif s_idx < 12:
            card_no = f"DS-TV-HS-{num:04d}"
            current_cards.append({
                "card_no": card_no,
                "username": uname,
                "card_type": "STUDENT",
                "status": "LOCKED",
                "issued_at": "2026-09-05T08:00:00+07:00",
                "expires_at": "2027-08-31T23:59:59+07:00",
                "locked_at": "2026-11-20T10:00:00+07:00",
                "locked_reason": "Đang giữ sách quá hạn chưa hoàn trả",
                "replaced_old_card_no": None,
                "issued_by": librarian,
            })
            overdue_eligible_cards.append(card_no)
        elif s_idx < 18:
            card_no = f"DS-TV-HS-{num:04d}"
            current_cards.append({
                "card_no": card_no,
                "username": uname,
                "card_type": "STUDENT",
                "status": "EXPIRED",
                "issued_at": "2025-09-05T08:00:00+07:00",
                "expires_at": "2026-08-31T23:59:59+07:00",
                "locked_at": None,
                "locked_reason": None,
                "replaced_old_card_no": None,
                "issued_by": librarian,
            })
        else:
            card_no = f"DS-TV-HS-{num:04d}"
            current_cards.append({
                "card_no": card_no,
                "username": uname,
                "card_type": "STUDENT",
                "status": "ACTIVE",
                "issued_at": "2026-09-05T08:00:00+07:00",
                "expires_at": "2027-08-31T23:59:59+07:00",
                "locked_at": None,
                "locked_reason": None,
                "replaced_old_card_no": None,
                "issued_by": librarian,
            })
            active_student_cards.append(card_no)

    staff_cards = []
    for stf in staff:
        ctype = "STAFF" if stf["position"] == "NHAN_VIEN" else "TEACHER"
        card_no = f"DS-TV-CB-{stf['number']:04d}"
        current_cards.append({
            "card_no": card_no,
            "username": stf["username"],
            "card_type": ctype,
            "status": "ACTIVE",
            "issued_at": "2026-09-01T08:00:00+07:00",
            "expires_at": "2029-08-31T23:59:59+07:00",
            "locked_at": None,
            "locked_reason": None,
            "replaced_old_card_no": None,
            "issued_by": librarian,
        })
        staff_cards.append(card_no)

    # 4. Loan Requests (48) & Physical Loans (420: 310 RETURNED + 72 BORROWED + 30 OVERDUE + 8 LOST)
    copy_by_barcode = {cp["barcode"]: cp for cp in book_copies}
    loan_requests = []
    req_statuses = (
        ["FULFILLED"] * 18
        + ["PENDING"] * 10
        + ["APPROVED"] * 8
        + ["REJECTED"] * 6
        + ["CANCELLED"] * 6
    )
    for r_idx, r_st in enumerate(req_statuses, 1):
        c_no = active_student_cards[(r_idx * 5) % len(active_student_cards)]
        t_ext = book_titles[(r_idx * 7) % 250]["external_id"]
        req_day = date(2026, 10, 1) + timedelta(days=r_idx % 45)
        reviewed = r_st in ("FULFILLED", "APPROVED", "REJECTED")
        loan_requests.append({
            "req_no": r_idx,
            "card_no": c_no,
            "title_ext_id": t_ext,
            "requested_at": f"{req_day.isoformat()}T09:15:00+07:00",
            "status": r_st,
            "reviewer": librarian if reviewed else None,
            "reviewed_at": f"{(req_day + timedelta(days=1)).isoformat()}T10:00:00+07:00" if reviewed else None,
            "notes": "Hết bản rỗi trong tuần kiểm tra" if r_st == "REJECTED" else "Đăng ký mượn sách học tập",
        })

    loans = []
    anchor_today = date(2026, 11, 28)

    # 4a. 310 RETURNED loans (copies 1..310, past dates in 2025-2026, 45 late returns with exact late_days, 35 renewed)
    all_borrower_cards = active_student_cards + staff_cards
    for i in range(310):
        loan_no = len(loans) + 1
        c_no = all_borrower_cards[(i * 3) % len(all_borrower_cards)]
        is_staff = c_no.startswith("DS-TV-CB-")
        base_days = 30 if is_staff else 14
        renew_cnt = 1 if (i % 9 == 0) else 0
        renew_days = (14 if is_staff else 7) if renew_cnt else 0
        b_date = date(2025, 9, 15) + timedelta(days=(i * 3) % 360)
        due_date = b_date + timedelta(days=base_days + renew_days)
        if i < 45:
            # Trả trễ 1..16 ngày -> late_days khớp 100% (returned_date - due_date)
            late = 1 + (i % 16)
            ret_date = due_date + timedelta(days=late)
        else:
            # Trả đúng hạn / trước hạn -> late_days = 0
            early = (i % 5)
            ret_date = due_date - timedelta(days=early)
            late = 0
        barcode = f"DS-BC-{(i % 310) + 1:04d}"
        req_no = (i + 1) if i < 18 else None
        ret_cond = "WORN" if i % 17 == 0 else "GOOD"
        loans.append({
            "loan_no": loan_no,
            "card_no": c_no,
            "barcode": barcode,
            "req_no": req_no,
            "borrowed_at": f"{b_date.isoformat()}T08:30:00+07:00",
            "due_at": f"{due_date.isoformat()}T16:30:00+07:00",
            "returned_at": f"{ret_date.isoformat()}T15:00:00+07:00",
            "renew_count": renew_cnt,
            "return_condition": ret_cond,
            "late_days": late,
            "status": "RETURNED",
            "handled_by": librarian,
            "notes": None,
        })

    # 4b. 72 currently BORROWED loans:
    # - 36 SGK copies (DS-BC-0401..0436) borrowed for the whole school year -> due_at = 2027-05-31
    # - 36 reference/literature copies (DS-BC-0761..0796) borrowed for 14 days -> due_at = b_date + 14 days
    for i in range(72):
        loan_no = len(loans) + 1
        c_no = active_student_cards[i]
        if i < 36:
            b_date = date(2026, 9, 8) + timedelta(days=i % 10)
            due_date = date(2027, 5, 31)
            barcode = f"DS-BC-{401 + i:04d}"
            renew_c = 0
        else:
            b_date = date(2026, 11, 20) + timedelta(days=i % 7)
            due_date = b_date + timedelta(days=14)  # 2026-12-04 .. 2026-12-10 (> 2026-11-28)
            barcode = f"DS-BC-{761 + (i - 36):04d}"
            renew_c = 1 if i % 10 == 0 else 0
        copy_by_barcode[barcode]["status"] = "BORROWED"
        loans.append({
            "loan_no": loan_no,
            "card_no": c_no,
            "barcode": barcode,
            "req_no": None,
            "borrowed_at": f"{b_date.isoformat()}T09:00:00+07:00",
            "due_at": f"{due_date.isoformat()}T16:30:00+07:00",
            "returned_at": None,
            "renew_count": renew_c,
            "return_condition": None,
            "late_days": 0,
            "status": "BORROWED",
            "handled_by": librarian,
            "notes": None,
        })

    # 4c. 30 currently OVERDUE reference loans (distinct copies DS-BC-0801..0830, distinct cards: 6 locked + 24 active[100..123])
    overdue_cards = overdue_eligible_cards + active_student_cards[100:124]
    for i in range(30):
        loan_no = len(loans) + 1
        c_no = overdue_cards[i]
        b_date = date(2026, 10, 26) + timedelta(days=i % 12)
        due_date = b_date + timedelta(days=14)  # 2026-11-09 .. 2026-11-20 (< 2026-11-28)
        late = (anchor_today - due_date).days
        assert late > 0
        barcode = f"DS-BC-{801 + i:04d}"
        copy_by_barcode[barcode]["status"] = "BORROWED"
        loans.append({
            "loan_no": loan_no,
            "card_no": c_no,
            "barcode": barcode,
            "req_no": None,
            "borrowed_at": f"{b_date.isoformat()}T08:45:00+07:00",
            "due_at": f"{due_date.isoformat()}T16:30:00+07:00",
            "returned_at": None,
            "renew_count": 0,
            "return_condition": None,
            "late_days": late,
            "status": "OVERDUE",
            "handled_by": librarian,
            "notes": "Quá hạn trả sách tham khảo",
        })

    # 4d. 8 LOST reference loans (distinct copies DS-BC-0851..0858)
    for i in range(8):
        loan_no = len(loans) + 1
        c_no = active_student_cards[150 + i]
        b_date = date(2026, 9, 25) + timedelta(days=i * 2)
        due_date = b_date + timedelta(days=14)
        late = (date(2026, 10, 28) - due_date).days
        barcode = f"DS-BC-{851 + i:04d}"
        copy_by_barcode[barcode]["status"] = "LOST"
        loans.append({
            "loan_no": loan_no,
            "card_no": c_no,
            "barcode": barcode,
            "req_no": None,
            "borrowed_at": f"{b_date.isoformat()}T09:30:00+07:00",
            "due_at": f"{due_date.isoformat()}T16:30:00+07:00",
            "returned_at": None,
            "renew_count": 0,
            "return_condition": None,
            "late_days": max(0, late),
            "status": "LOST",
            "handled_by": librarian,
            "notes": "Học sinh báo mất sách, đang làm thủ tục đền bù bản mới",
        })
    assert len(loans) == 420

    # 5. Digital Loans (600) & Reading Progress (480) on 190 GDL books
    gdl_books = v33["books"]
    digital_loans = []
    reading_progress = []
    used_active_pairs: set[tuple[str, int]] = set()
    used_progress_pairs: set[tuple[str, int]] = set()

    for i in range(600):
        stu = studying_students[(i * 7) % len(studying_students)]
        bk = gdl_books[(i * 11 + i // 190) % len(gdl_books)]
        uname = stu["username"]
        post_id = bk["post_id"]
        page_cnt = max(1, bk["page_count"])

        if i < 240 and (uname, post_id) not in used_active_pairs:
            used_active_pairs.add((uname, post_id))
            b_day = date(2026, 11, 18) + timedelta(days=i % 9)
            d_day = b_day + timedelta(days=14)
            st = "ACTIVE"
            ret_at = None
        elif i < 500:
            b_day = date(2026, 9, 10) + timedelta(days=i % 50)
            d_day = b_day + timedelta(days=14)
            r_day = b_day + timedelta(days=3 + (i % 9))
            st = "RETURNED"
            ret_at = f"{r_day.isoformat()}T19:00:00+07:00"
        else:
            b_day = date(2026, 9, 15) + timedelta(days=i % 35)
            d_day = b_day + timedelta(days=14)
            st = "EXPIRED"
            ret_at = f"{d_day.isoformat()}T20:00:00+07:00"

        digital_loans.append({
            "loan_ord": i + 1,
            "username": uname,
            "post_id": post_id,
            "borrowed_at": f"{b_day.isoformat()}T20:00:00+07:00",
            "due_at": f"{d_day.isoformat()}T20:00:00+07:00",
            "returned_at": ret_at,
            "status": st,
        })

        if len(reading_progress) < 480 and (uname, post_id) not in used_progress_pairs:
            used_progress_pairs.add((uname, post_id))
            p_idx = (i * 3 + 1) % page_cnt
            pct = round(((p_idx + 1) * 100.0) / page_cnt, 2)
            reading_progress.append({
                "username": uname,
                "post_id": post_id,
                "page_index": p_idx,
                "location": f"page:{p_idx + 1}",
                "percent": pct,
                "updated_at": f"{b_day.isoformat()}T20:30:00+07:00",
            })

    return {
        "v33": v33,
        "dept_plans": dept_plans,
        "dept_meetings": dept_meetings,
        "dept_attendees": dept_attendees,
        "book_titles": book_titles,
        "book_copies": book_copies,
        "old_cards": old_cards,
        "current_cards": current_cards,
        "loan_requests": loan_requests,
        "loans": loans,
        "digital_loans": digital_loans,
        "reading_progress": reading_progress,
    }
