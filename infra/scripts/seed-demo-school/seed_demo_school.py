"""Create the synthetic M2+M3+M4+M5 school dataset on an explicitly guarded local demo database."""
import argparse
import json
import os
from pathlib import Path
import random
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
IMPORT_VNHSGE_DIR = HERE.parent / "import-vnhsge"
for _p in (str(HERE), str(IMPORT_VNHSGE_DIR)):
    if _p not in sys.path:
        sys.path.insert(0, _p)
from import_vnhsge import import_via_psql, parse_vnhsge_dataset  # noqa: E402
from seed_m4_generator import build_m4_data  # noqa: E402
from seed_m5_generator import build_m5_copy_sql  # noqa: E402
REPO_ROOT = HERE.parent.parent.parent
SEED = 27112026
YEARS = (2024, 2025, 2026)
CURRENT = YEARS[-1]
PER_CLASS = 42
DEFAULT_DEMO_PASSWORD = "Demo@2026"

FAMILY_NAMES = ["Nguyễn", "Trần", "Lê", "Phạm", "Huỳnh", "Võ", "Phan", "Đặng", "Bùi", "Đỗ", "Hồ", "Mai", "Lý"]
FEMALE_MIDDLE = ["Thị", "Ngọc", "Minh", "Hồng", "Bảo", "Thanh", "Khánh"]
MALE_MIDDLE = ["Văn", "Minh", "Đức", "Gia", "Nhật", "Hữu", "Hoàng"]
FEMALE_NAMES = ["Anh", "Chi", "Hà", "Hân", "Hương", "Linh", "Mai", "My", "Ngân", "Nhi", "Thảo", "Trâm", "Vy"]
MALE_NAMES = ["An", "Bảo", "Đạt", "Duy", "Hải", "Hiếu", "Hùng", "Khang", "Long", "Nam", "Phúc", "Quân", "Trí"]
ADDRESSES = ["Xã Bà Điểm, TP.HCM", "Xã Hóc Môn, TP.HCM", "Phường Đông Hưng Thuận, TP.HCM", "Phường Trung Mỹ Tây, TP.HCM"]

SUBJECTS = {
    "TO_TOAN": ("Tổ Toán", {"TOAN": 6}),
    "TO_VAN": ("Tổ Ngữ văn", {"VAN": 6}),
    "TO_NGOAI_NGU": ("Tổ Ngoại ngữ", {"ANH": 5}),
    "TO_TIN_HOC": ("Tổ Tin học", {"TIN_HOC": 3}),
    "TO_LY_CONG_NGHE": ("Tổ Vật lí – Công nghệ", {"LY": 3, "CONG_NGHE": 2}),
    "TO_HOA_SINH": ("Tổ Hóa – Sinh", {"HOA": 3, "SINH": 3}),
    "TO_SU_DIA_KTPL": ("Tổ Sử – Địa – GDKT&PL", {"SU": 2, "DIA": 2, "GDCD": 2}),
    "TO_GDTC_GDQP": ("Tổ GDTC – GDQP-AN", {"THE_DUC": 3, "QPAN": 2}),
}
OFFICES = {"VAN_PHONG": "Văn phòng", "GIAM_THI": "Giám thị", "BGH": "Ban Giám hiệu"}
SUPPORT = [
    ("giao_vu", "VAN_PHONG"), ("van_phong", "VAN_PHONG"), ("van_phong", "VAN_PHONG"),
    ("thu_thu", "VAN_PHONG"), ("ke_toan", "VAN_PHONG"), ("y_te", "VAN_PHONG"), ("giam_thi", "GIAM_THI"),
]

CURRICULUM_META = {
    "TOAN": ("SCORE", 105, 3, True),
    "VAN": ("SCORE", 105, 3, True),
    "ANH": ("SCORE", 105, 3, False),
    "SU": ("SCORE", 52, 2, False),
    "THE_DUC": ("COMMENT", 70, 2, False),
    "QPAN": ("SCORE", 35, 1, False),
    "HDTN_HN": ("COMMENT", 105, 3, False),
    "GD_DIA_PHUONG": ("COMMENT", 35, 1, False),
    "LY": ("SCORE", 70, 2, False),
    "HOA": ("SCORE", 70, 2, False),
    "SINH": ("SCORE", 70, 2, False),
    "DIA": ("SCORE", 70, 2, False),
    "GDCD": ("SCORE", 70, 2, False),
    "TIN_HOC": ("SCORE", 70, 2, False),
    "CONG_NGHE": ("SCORE", 70, 2, False),
    "CHUYEN_DE": ("SCORE", 105, 3, False),
}

COMPULSORY_SUBJECTS = ["TOAN", "VAN", "ANH", "SU", "THE_DUC", "QPAN", "HDTN_HN", "GD_DIA_PHUONG"]
COMBINATIONS = [
    {"code": "DS-KHTN-1", "name": "Tổ hợp KHTN 1 (Lí – Hóa – Sinh – Tin)",
     "subjects": ["LY", "HOA", "SINH", "TIN_HOC"], "study_topics": ["TOAN", "LY", "HOA"]},
    {"code": "DS-KHTN-2", "name": "Tổ hợp KHTN 2 (Lí – Hóa – Tin – Công nghệ)",
     "subjects": ["LY", "HOA", "TIN_HOC", "CONG_NGHE"], "study_topics": ["TOAN", "LY", "HOA"]},
    {"code": "DS-KHXH-1", "name": "Tổ hợp KHXH 1 (Địa – GDKT&PL – Tin – Công nghệ)",
     "subjects": ["DIA", "GDCD", "TIN_HOC", "CONG_NGHE"], "study_topics": ["VAN", "DIA", "GDCD"]},
    {"code": "DS-KHXH-2", "name": "Tổ hợp KHXH 2 (Lí – Địa – GDKT&PL – Sinh)",
     "subjects": ["LY", "DIA", "GDCD", "SINH"], "study_topics": ["VAN", "SU", "DIA"]},
]


def person(rng, category, number, birth_year, gender, surname=None):
    female = gender == "FEMALE"
    middle = rng.choice(FEMALE_MIDDLE if female else MALE_MIDDLE)
    given = rng.choice(FEMALE_NAMES if female else MALE_NAMES)
    last = surname or rng.choice(FAMILY_NAMES)
    username = f"demo_school_{category}_{number:04d}"
    return {
        "username": username, "email": username + "@demo.example.test",
        "last_name": last, "middle_name": middle, "first_name": given, "full_name": f"{last} {middle} {given}",
        "birth": f"{birth_year}-{rng.randint(1,12):02d}-{rng.randint(1,28):02d}", "gender": gender,
        "address": rng.choice(ADDRESSES),
        "phone": f"000{ {'staff': 1, 'student': 2, 'guardian': 3, 'parent': 4}[category] }{number:06d}",
    }


def staff_data(rng):
    staff = []
    pools = {}
    roster = []
    for department, (_, subjects) in SUBJECTS.items():
        rank = 0
        for subject, count in subjects.items():
            pool = []
            for _ in range(count):
                number = len(staff) + 1
                person_row = person(rng, "staff", number, 1975 + number % 22, "FEMALE" if number % 2 else "MALE")
                rank += 1
                position, role = {1: ("TO_TRUONG", "to_truong"), 2: ("TO_PHO", "to_pho")}.get(
                    rank, ("GIAO_VIEN", "teacher"))
                staff.append(person_row | {
                    "number": number, "department": department, "subject": subject, "position": position, "role": role,
                    "department_role": {1: "HEAD", 2: "DEPUTY"}.get(rank, "MEMBER"),
                })
                pool.append(person_row["username"])
                roster.append(person_row["username"])
            pools[subject] = pool
    for role, position, department in [
        ("hieu_truong", "HIEU_TRUONG", "BGH"),
        ("pho_hieu_truong", "PHO_HIEU_TRUONG", "BGH"),
        ("pho_hieu_truong", "PHO_HIEU_TRUONG", "BGH"),
        *((role, "NHAN_VIEN", department) for role, department in SUPPORT),
    ]:
        number = len(staff) + 1
        staff.append(person(rng, "staff", number, 1974 + number % 26, "FEMALE" if number % 2 else "MALE") | {
            "number": number, "department": department, "subject": None, "position": position, "role": role,
            "department_role": "MEMBER",
        })
    return staff, pools, roster


def build_rooms():
    rooms = []
    for position in range(12):
        floor = 1 + position // 4
        num = position % 4 + 1
        code = f"DS-P{floor}0{num}"
        rooms.append({"code": code, "name": f"Phòng {floor}0{num}", "type": "CLASSROOM", "capacity": 45})
    rooms.append({"code": "DS-LAB01", "name": "Phòng Tin học 1", "type": "LAB", "capacity": 45})
    rooms.append({"code": "DS-LAB02", "name": "Phòng Thí nghiệm KHTN", "type": "LAB", "capacity": 45})
    rooms.append({"code": "DS-GYM01", "name": "Nhà đa năng 1", "type": "GYM", "capacity": 45})
    rooms.append({"code": "DS-GYM02", "name": "Sân thể chất 2", "type": "GYM", "capacity": 45})
    return rooms


def school_data():
    rng = random.Random(SEED)
    staff, pools, teachers = staff_data(rng)
    students, families, guardians, enrollments, history = [], [], [], [], []
    guardian_by_student = {}
    for cohort in range(2022, CURRENT + 1):
        for index in range(4 * PER_CLASS):
            number = len(students) + 1
            person_row = person(rng, "student", number, cohort - 15, "FEMALE" if index % 2 else "MALE")
            username = person_row["username"]
            active = cohort + 2 >= CURRENT
            status = "STUDYING" if active else "GRADUATED"
            students.append(person_row | {"number": number, "cohort": cohort, "status": status})
            letter = index // PER_CLASS + 1
            previous = None
            for year in YEARS:
                grade = year - cohort + 10
                if not 10 <= grade <= 12:
                    continue
                class_name = f"{grade}A{letter}"
                enrollments.append({"student": username, "year": year, "class_name": class_name,
                                    "status": "GRADUATED" if grade == 12 and not active else "STUDYING"})
                history.append({"student": username, "year": year, "from_year": year - 1 if previous else None,
                                "from_class": previous, "to_class": class_name, "effective": f"{year}-09-05",
                                "from_status": "STUDYING" if previous else None, "to_status": "STUDYING",
                                "reason": "Lên lớp" if previous else ("Nhập học lớp 10" if grade == 10 else "Tiếp tục học")})
                previous = class_name
                if grade == 12 and not active:
                    history.append({"student": username, "year": year, "from_year": year,
                                    "from_class": class_name, "to_class": None, "effective": f"{year+1}-05-31",
                                    "from_status": "STUDYING", "to_status": "GRADUATED", "reason": "Đã tốt nghiệp"})
            father = person(rng, "parent", number * 2, cohort - 42, "MALE", person_row["last_name"])
            mother_account = active and index % 2 == 0
            mother = person(rng, "guardian" if mother_account else "parent",
                            number if mother_account else number * 2 - 1, cohort - 39, "FEMALE")
            if mother_account:
                guardians.append(mother | {"student": username})
                guardian_by_student[username] = mother["username"]
            for member, relation in ((father, "FATHER"), (mother, "MOTHER")):
                primary = relation == "MOTHER"
                families.append({"student": username, "relation": relation, "full_name": member["full_name"],
                                 "birth_year": int(member["birth"][:4]), "phone": member["phone"],
                                 "email": member["email"], "occupation": "Nhân viên" if primary else "Kỹ thuật viên",
                                 "primary": primary, "guardian": mother["username"] if primary and mother_account else None})

    rooms = build_rooms()
    gddp_pool = pools["DIA"] + pools["GDCD"]
    chuyen_de_pool = pools["TOAN"] + pools["VAN"]

    classes, assignments = [], []
    for year in YEARS:
        year_idx = year - YEARS[0]
        for position in range(12):
            grade = 10 + position // 4
            combo_idx = position % 4
            combo = COMBINATIONS[combo_idx]
            name = f"{grade}A{combo_idx + 1}"
            homeroom = teachers[(year_idx * 12 + position) % len(teachers)]
            session = "AFTERNOON" if grade == 10 else "MORNING"
            room_code = rooms[position]["code"]
            classes.append({
                "year": year, "name": name, "grade": grade, "teacher": homeroom,
                "number": position + 1, "session": session, "room_code": room_code,
                "combination_code": combo["code"], "study_topics": combo["study_topics"],
            })
            class_subjects = COMPULSORY_SUBJECTS + combo["subjects"] + ["CHUYEN_DE"]
            for subject in class_subjects:
                if subject == "HDTN_HN":
                    assigned = homeroom
                elif subject == "GD_DIA_PHUONG":
                    assigned = gddp_pool[(position + year_idx) % len(gddp_pool)]
                elif subject == "CHUYEN_DE":
                    assigned = chuyen_de_pool[(position + year_idx) % len(chuyen_de_pool)]
                else:
                    pool = pools[subject]
                    assigned = pool[(position + year_idx) % len(pool)]
                assignments.append({"year": year, "class_name": name, "subject": subject, "teacher": assigned})

    departments = [{"id": code, "name": dept[0], "type": "ACADEMIC"} for code, dept in SUBJECTS.items()]
    departments += [{"id": code, "name": label, "type": "ADMINISTRATIVE"} for code, label in OFFICES.items()]
    return {
        "staff": staff, "students": students, "guardians": guardians, "families": families,
        "enrollments": enrollments, "history": history, "classes": classes, "assignments": assignments,
        "departments": departments, "rooms": rooms, "combinations": COMBINATIONS,
        "_teachers": teachers, "_guardian_by_student": guardian_by_student,
    }


def find_crypto_jar():
    m2 = Path.home() / ".m2" / "repository" / "org" / "springframework" / "security" / "spring-security-crypto"
    if m2.is_dir():
        jars = sorted(
            p for p in m2.rglob("spring-security-crypto-*.jar")
            if not p.name.endswith(("-sources.jar", "-javadoc.jar"))
        )
        if jars:
            return str(jars[-1])
    raise ValueError("Không tìm thấy spring-security-crypto trong ~/.m2; hãy build backend trước.")


def ensure_java_engine_classpath():
    crypto_jar = find_crypto_jar()
    temp_dir = tempfile.TemporaryDirectory(prefix="pvh_seed_m3_")
    tpath = Path(temp_dir.name)
    for src in (
        REPO_ROOT / "backend" / "src" / "main" / "java" / "vn" / "edu" / "thptphanvanhon" / "backend" / "modules" / "grading" / "service" / "Tt22Calculator.java",
        REPO_ROOT / "backend" / "src" / "main" / "java" / "vn" / "edu" / "thptphanvanhon" / "backend" / "modules" / "timetable" / "TimetableSolver.java",
        HERE / "SeedM3Engine.java",
    ):
        shutil.copy2(src, tpath / src.name)
    javac = shutil.which("javac") or "javac"
    comp = subprocess.run(
        [javac, "--release", "21", "-encoding", "UTF-8", "-cp", crypto_jar, "-d", ".",
         "Tt22Calculator.java", "TimetableSolver.java", "SeedM3Engine.java"],
        cwd=temp_dir.name, check=False, capture_output=True,
    )
    if comp.returncode != 0:
        temp_dir.cleanup()
        raise RuntimeError("Biên dịch SeedM3Engine thất bại: " + comp.stderr.decode("utf-8", errors="replace"))
    return f"{temp_dir.name}{os.pathsep}{crypto_jar}", temp_dir


def resolve_bcrypt_hash(classpath):
    explicit = os.environ.get("PVH_DEMO_SCHOOL_BCRYPT", "")
    if explicit:
        if not re.fullmatch(r"\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}", explicit):
            raise ValueError("PVH_DEMO_SCHOOL_BCRYPT phải là hash BCrypt.")
        return explicit
    password = os.environ.get("DEMO_SCHOOL_PASSWORD") or os.environ.get("PVH_DEMO_SCHOOL_PASSWORD") or DEFAULT_DEMO_PASSWORD
    if len(password.encode("utf-8")) > 72:
        raise ValueError("DEMO_SCHOOL_PASSWORD tối đa 72 byte UTF-8.")
    java_exe = shutil.which("java") or "java"
    child_env = os.environ.copy()
    child_env["PVH_DEMO_SCHOOL_PASSWORD"] = password
    res = subprocess.run(
        [java_exe, "-Dfile.encoding=UTF-8", "-cp", classpath, "SeedM3Engine", "--bcrypt-only"],
        capture_output=True, env=child_env, timeout=30, check=False,
    )
    if res.returncode != 0:
        raise RuntimeError("Băm mật khẩu thất bại: " + res.stderr.decode("utf-8", errors="replace"))
    hashed = res.stdout.decode("utf-8").strip()
    if not re.fullmatch(r"\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}", hashed):
        raise ValueError("Không sinh được BCrypt hợp lệ cho DEMO_SCHOOL_PASSWORD.")
    return hashed


def run_m3_engine(classpath, payload):
    lines = []
    for idx, room in enumerate(payload["rooms"], start=1):
        lines.append(f"ROOM\t{room['code']}\t{idx}")
    for idx, t_uname in enumerate(payload["_teachers"], start=1):
        lines.append(f"TEACHER\t{t_uname}\t{idx}")
    for cls in payload["classes"]:
        lines.append(
            f"CLASS\t{cls['year']}\t{cls['name']}\t{cls['grade']}\t{cls['session']}\t"
            f"{cls['room_code']}\t{cls['teacher']}\t{cls['combination_code']}\t{','.join(cls['study_topics'])}"
        )
    for assign in payload["assignments"]:
        mode, ppy, ppw, pref_double = CURRICULUM_META[assign["subject"]]
        is_compulsory = assign["subject"] in COMPULSORY_SUBJECTS
        lines.append(
            f"ASSIGN\t{assign['year']}\t{assign['class_name']}\t{assign['subject']}\t"
            f"{assign['teacher']}\t{mode}\t{ppy}\t{ppw}\t{'true' if pref_double else 'false'}\t"
            f"{'true' if is_compulsory else 'false'}"
        )
    g_map = payload["_guardian_by_student"]
    for enr in payload["enrollments"]:
        guardian = g_map.get(enr["student"], "")
        lines.append(f"ENROLL\t{enr['student']}\t{enr['year']}\t{enr['class_name']}\t{enr['status']}\t{guardian}")

    java_exe = shutil.which("java") or "java"
    res = subprocess.run(
        [java_exe, "-Dfile.encoding=UTF-8", "-cp", classpath, "SeedM3Engine"],
        input=("\n".join(lines) + "\n").encode("utf-8"),
        capture_output=True, timeout=60, check=False,
    )
    if res.returncode != 0:
        raise RuntimeError("SeedM3Engine thất bại: " + res.stderr.decode("utf-8", errors="replace"))
    return res.stdout.decode("utf-8")


def sql_literal(value):
    return "'" + value.replace("'", "''") + "'"


def validated_connection(args):
    if os.environ.get("SPRING_PROFILES_ACTIVE") != "demo":
        raise ValueError("Cần profile demo.")
    if args.host not in ("127.0.0.1", "::1", "localhost"):
        raise ValueError("Seed chỉ dùng PostgreSQL cục bộ.")
    if not re.fullmatch(r"thptphanvanhon_codex|[a-z][a-z0-9_]*_demo", args.database or ""):
        raise ValueError("Database phải là thptphanvanhon_codex hoặc có hậu tố _demo.")
    if not 1 <= args.port <= 65535:
        raise ValueError("Cổng PostgreSQL không hợp lệ.")
    return shutil.which(args.psql) or (str(Path(args.psql).resolve()) if Path(args.psql).is_file() else None)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", default=os.environ.get("POSTGRES_DB"))
    parser.add_argument("--host", default=os.environ.get("POSTGRES_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("POSTGRES_PORT", "5432")))
    parser.add_argument("--user", default=os.environ.get("POSTGRES_USER", "postgres"))
    parser.add_argument("--psql", default=os.environ.get("PVH_PSQL", "psql"))
    parser.add_argument("--vnhsge-dir", default=os.environ.get("EXAMBANK_VNHSGE_DIR", r"C:\pvh-native\datasets\vnhsge"))
    parser.add_argument("--reset", action="store_true")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.reset and args.verify:
        parser.error("--verify chỉ đọc và không dùng với --reset.")
    temp_holder = None
    try:
        psql = validated_connection(args)
        if not psql:
            raise ValueError("Không tìm thấy psql; chỉ định --psql.")
        args.psql = psql
        verify = (HERE / "verify-demo-school.sql").read_text(encoding="utf-8")
        guard = (HERE / "guard.sql").read_text(encoding="utf-8").replace("{{database}}", sql_literal(args.database))
        guard += """
DO $m11_schema_guard$
BEGIN
    IF to_regclass('public.admission_demo_deliveries') IS NULL
        OR to_regclass('public.graduation_archive_years') IS NULL
        OR to_regclass('public.sdo_reporting_periods') IS NULL
        OR to_regclass('public.class_emulation_entries') IS NULL
        OR to_regclass('public.staff_substitutions') IS NULL
        OR to_regclass('public.user_login_aliases') IS NULL
        OR to_regclass('public.account_activation_tokens') IS NULL THEN
        RAISE EXCEPTION 'Cần migrations CODEX-M11, CODEX-M12B (V47-V48), AGY-BE-M12A (V49) và M13 (V50) trước khi nạp dữ liệu' USING ERRCODE='P2530';
    END IF;
END
$m11_schema_guard$;
"""
        if args.verify:
            verify_milestones = [(HERE / name).read_text(encoding="utf-8")
                                 for name in ("verify_m10.sql", "verify_m11.sql", "verify_m12b.sql", "verify_m12a.sql", "verify_m13.sql")]
            sql = "\n".join(["BEGIN READ ONLY;", guard, verify, *verify_milestones, "COMMIT;"])
        else:
            vnhsge_path = Path(args.vnhsge_dir)
            if not (vnhsge_path / "Dataset" / "VNHSGE-V" / "JSON format").is_dir():
                raise ValueError(f"Không tìm thấy bộ dữ liệu VNHSGE tại: {vnhsge_path}")
            # Ensure 17,054 VNHSGE catalog questions exist before seeding exams/attempts
            chk_env = os.environ.copy()
            chk_env["PGCLIENTENCODING"] = "UTF8"
            if "PGPASSWORD" not in chk_env and "POSTGRES_PASSWORD" in chk_env:
                chk_env["PGPASSWORD"] = chk_env["POSTGRES_PASSWORD"]
            cnt_res = subprocess.run(
                [psql, "-X", "-w", "-q", "-A", "-t", "--set=ON_ERROR_STOP=1",
                 "--host", args.host, "--port", str(args.port), "--username", args.user, "--dbname", args.database,
                 "-c", "BEGIN READ ONLY;\n" + guard + "\nSELECT count(*) FROM qb_questions WHERE source='VNHSGE' AND deleted_at IS NULL;\nCOMMIT;"],
                capture_output=True, env=chk_env, timeout=30, check=False,
            )
            if cnt_res.returncode == 0:
                lines_out = [ln.strip() for ln in cnt_res.stdout.decode("utf-8", errors="replace").splitlines() if ln.strip().isdigit()]
                if not lines_out or int(lines_out[-1]) < 17054:
                    vnhsge_qs, _ = parse_vnhsge_dataset(vnhsge_path)
                    import_via_psql(vnhsge_qs, args)

            classpath, temp_holder = ensure_java_engine_classpath()
            bcrypt = resolve_bcrypt_hash(classpath)
            payload = school_data()
            m3_copy = run_m3_engine(classpath, payload)
            m5_copy, _ = build_m5_copy_sql(payload, vnhsge_path, SEED)
            public_payload = {k: v for k, v in payload.items() if not k.startswith("_")}
            public_payload["m4"] = build_m4_data(payload, REPO_ROOT, SEED)
            seed = (HERE / "seed.sql").read_text(encoding="utf-8")
            supplied = sql_literal(bcrypt)
            data = sql_literal(json.dumps(public_payload, ensure_ascii=False, separators=(",", ":")))
            seed = (
                seed.replace("{{payload}}", data)
                .replace("{{bcrypt}}", supplied)
                .replace("{{m3_copy}}", m3_copy)
                .replace("{{m5_copy}}", m5_copy)
            )
            reset = "\n".join((HERE / name).read_text(encoding="utf-8")
                              for name in ("reset_m13.sql", "reset_m12a.sql", "reset_m12b.sql", "reset_m11.sql", "reset_m10.sql", "reset.sql")) if args.reset else ""
            extensions = [(HERE / name).read_text(encoding="utf-8")
                          for name in ("seed_m10.sql", "seed_m9.sql", "seed_m11.sql", "seed_m12b.sql", "seed_m12a.sql", "seed_m13.sql")]
            sql = "\n".join(["BEGIN;", guard, "SELECT pg_advisory_xact_lock(96125027);",
                             seed.replace("{{reset}}", reset), *extensions, "COMMIT;"])
    except ValueError as failure:
        print(str(failure), file=sys.stderr)
        return 2
    finally:
        if temp_holder is not None:
            temp_holder.cleanup()

    sql = "SET search_path TO public, pg_temp;\n" + sql
    env = os.environ.copy()
    for key in ("PGHOSTADDR", "PGSERVICE", "PGSERVICEFILE", "PGOPTIONS"):
        env.pop(key, None)
    env["PGCLIENTENCODING"] = "UTF8"
    if "PGPASSWORD" not in env and "POSTGRES_PASSWORD" in env:
        env["PGPASSWORD"] = env["POSTGRES_PASSWORD"]
    cmd = [psql, "-X", "-w", "-q", "-A", "-t", "--set=ON_ERROR_STOP=1",
           "--set=VERBOSITY=sqlstate", "--host", args.host, "--port", str(args.port),
           "--username", args.user, "--dbname", args.database]
    result = subprocess.run(cmd, input=sql.encode("utf-8"), capture_output=True, env=env, timeout=180, check=False)
    if result.returncode:
        err_text = result.stderr.decode("utf-8", errors="replace")
        codes = re.findall(r"(?:ERROR|FATAL):\s+([0-9A-Z]{5})\b", err_text)
        suffix = " SQLSTATE=" + ",".join(codes) if codes else ""
        print("Dừng seed/verify. Kiểm tra điều kiện demo, migrations và kết nối." + suffix, file=sys.stderr)
        return result.returncode
    output = result.stdout.decode("utf-8").strip()
    if args.verify:
        original, m10, m11, m12b, m12a, m13 = (json.loads(line) for line in output.splitlines() if line.strip())
        original["checks"].update(m10["checks"])
        original["checks"].update(m11["checks"])
        original["checks"].update(m12b["checks"])
        original["checks"].update(m12a["checks"])
        original["checks"].update(m13["checks"])
        original["milestones"] = {"M10": m10, "M11": m11, "M12B": m12b, "M12A": m12a, "M13": m13}
        print(json.dumps(original, ensure_ascii=False, sort_keys=True))
        return 0 if all(original["checks"].values()) else 3
    print(output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
