"""Create the synthetic M2 people dataset on an explicitly guarded local demo database."""
import argparse
import json
import os
from pathlib import Path
import random
import re
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
SEED = 27112026
YEARS = (2024, 2025, 2026)
CURRENT = YEARS[-1]
PER_CLASS = 42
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


def school_data():
    rng = random.Random(SEED)
    staff, pools, teachers = staff_data(rng)
    students, families, guardians, enrollments, history = [], [], [], [], []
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
            for member, relation in ((father, "FATHER"), (mother, "MOTHER")):
                primary = relation == "MOTHER"
                families.append({"student": username, "relation": relation, "full_name": member["full_name"],
                                 "birth_year": int(member["birth"][:4]), "phone": member["phone"],
                                 "email": member["email"], "occupation": "Nhân viên" if primary else "Kỹ thuật viên",
                                 "primary": primary, "guardian": mother["username"] if primary and mother_account else None})
    classes, assignments = [], []
    for year in YEARS:
        for position in range(12):
            grade = 10 + position // 4
            name = f"{grade}A{position % 4 + 1}"
            teacher = teachers[((year - YEARS[0]) * 12 + position) % len(teachers)]
            classes.append({"year": year, "name": name, "grade": grade, "teacher": teacher, "number": position + 1})
            for subject, pool in pools.items():
                teacher = pool[(position + year - YEARS[0]) % len(pool)]
                assignments.append({"year": year, "class_name": name, "subject": subject, "teacher": teacher})
    departments = [{"id": code, "name": dept[0], "type": "ACADEMIC"} for code, dept in SUBJECTS.items()]
    departments += [{"id": code, "name": label, "type": "ADMINISTRATIVE"} for code, label in OFFICES.items()]
    return {"staff": staff, "students": students, "guardians": guardians, "families": families,
            "enrollments": enrollments, "history": history, "classes": classes, "assignments": assignments,
            "departments": departments}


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
    parser.add_argument("--reset", action="store_true")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.reset and args.verify:
        parser.error("--verify chỉ đọc và không dùng với --reset.")
    try:
        psql = validated_connection(args)
        if not psql:
            raise ValueError("Không tìm thấy psql; chỉ định --psql.")
        bcrypt = os.environ.get("PVH_DEMO_SCHOOL_BCRYPT", "")
        if bcrypt and not re.fullmatch(r"\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}", bcrypt):
            raise ValueError("PVH_DEMO_SCHOOL_BCRYPT phải là hash BCrypt.")
    except ValueError as failure:
        print(str(failure), file=sys.stderr)
        return 2
    verify = (HERE / "verify-demo-school.sql").read_text(encoding="utf-8")
    guard = (HERE / "guard.sql").read_text(encoding="utf-8").replace("{{database}}", sql_literal(args.database))
    if args.verify:
        sql = "BEGIN READ ONLY;\n" + guard + "\n" + verify + "\nCOMMIT;\n"
    else:
        seed = (HERE / "seed.sql").read_text(encoding="utf-8")
        supplied = sql_literal(bcrypt or "DISABLED")
        data = sql_literal(json.dumps(school_data(), ensure_ascii=False, separators=(",", ":")))
        seed = seed.replace("{{payload}}", data).replace("{{bcrypt}}", supplied)
        reset = (HERE / "reset.sql").read_text(encoding="utf-8") if args.reset else ""
        sql = "BEGIN;\n" + guard + "\nSELECT pg_advisory_xact_lock(96125027);\n" + seed + "\nCOMMIT;\n"
        sql = sql.replace("{{reset}}", reset)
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
    result = subprocess.run(cmd, input=sql.encode("utf-8"), capture_output=True, env=env, timeout=120, check=False)
    if result.returncode:
        codes = re.findall(r"(?:ERROR|FATAL):\s+([0-9A-Z]{5})\b", result.stderr.decode("utf-8", errors="replace"))
        suffix = " SQLSTATE=" + ",".join(codes) if codes else ""
        print("Dừng seed/verify. Kiểm tra điều kiện demo, migrations và kết nối." + suffix, file=sys.stderr)
        return result.returncode
    output = result.stdout.decode("utf-8").strip()
    print(output)
    if args.verify and not all(json.loads(output)["checks"].values()):
        return 3
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
