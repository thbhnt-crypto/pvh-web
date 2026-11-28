"""Idempotent importer for the VNHSGE dataset (Dao et al., arXiv:2305.12199) into V35 qb_questions / qb_options,
plus generator for sample-questions.xlsx."""
from __future__ import annotations

import argparse
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from xml.sax.saxutils import escape as xml_escape
import zipfile

SUBJECT_MAP = {
    "Mathematics": ("TOAN", "TO_TOAN"),
    "Literature": ("VAN", "TO_VAN"),
    "English": ("ANH", "TO_NGOAI_NGU"),
    "Physics": ("LY", "TO_LY_CONG_NGHE"),
    "Chemistry": ("HOA", "TO_HOA_SINH"),
    "Biology": ("SINH", "TO_HOA_SINH"),
    "History": ("SU", "TO_SU_DIA_KTPL"),
    "Geography": ("DIA", "TO_SU_DIA_KTPL"),
    "CivicEducation": ("GDCD", "TO_SU_DIA_KTPL"),
}

OPT_SPLIT_RE = re.compile(r"(?:^|\n|\t|\s{2,})([ABCD])\s*[\.\)\:]\s*", re.MULTILINE)
EXPLAIN_CHOICE_RE = re.compile(
    r"(?:chọn|đáp\s*án)\s*(?:là|:)?\s*([ABCD])\b", re.IGNORECASE | re.UNICODE
)


def split_image_refs(raw: str, split_name: str, folder_name: str) -> list[str]:
    if not raw or not raw.strip():
        return []
    out = []
    for part in re.split(r"[;\r\n]+", raw):
        cleaned = re.sub(r"/\s+", "/", part.strip().replace("\\", "/"))
        if cleaned:
            out.append(f"{split_name}/{folder_name}/{cleaned}")
    return out


def extract_stem_and_options(question_text: str) -> tuple[str, list[tuple[str, str]]]:
    text = (question_text or "").strip()
    matches = list(OPT_SPLIT_RE.finditer(text))
    by_label = {}
    for m in matches:
        lbl = m.group(1)
        if lbl not in by_label:
            by_label[lbl] = m
    if all(k in by_label for k in ("A", "B", "C", "D")):
        ordered = [by_label[k] for k in ("A", "B", "C", "D")]
        if ordered[0].start() < ordered[1].start() < ordered[2].start() < ordered[3].start():
            stem = text[: ordered[0].start()].strip()
            if not stem:
                stem = text
            opts = []
            for idx, m in enumerate(ordered):
                end_pos = ordered[idx + 1].start() if idx + 1 < 4 else len(text)
                opt_text = text[m.end() : end_pos].strip() or f"Phương án {m.group(1)}"
                opts.append((m.group(1), opt_text))
            return stem, opts
    return (text or "(Xem hình minh họa câu hỏi)"), [
        ("A", "Phương án A"),
        ("B", "Phương án B"),
        ("C", "Phương án C"),
        ("D", "Phương án D"),
    ]


def parse_vnhsge_dataset(vnhsge_root: Path) -> tuple[list[dict], dict[str, int]]:
    json_root = vnhsge_root / "Dataset" / "VNHSGE-V" / "JSON format"
    if not json_root.is_dir():
        raise FileNotFoundError(f"Không tìm thấy thư mục JSON format tại: {json_root}")

    questions: list[dict] = []
    source_counts: dict[str, int] = {}

    for split_dir in sorted(json_root.iterdir()):
        if not split_dir.is_dir():
            continue
        split_name = split_dir.name
        for subj_dir in sorted(split_dir.iterdir()):
            if not subj_dir.is_dir() or subj_dir.name not in SUBJECT_MAP:
                continue
            folder_name = subj_dir.name
            subj_id, dept_id = SUBJECT_MAP[folder_name]
            for jf in sorted(subj_dir.glob("*.json")):
                items = json.loads(jf.read_text(encoding="utf-8-sig"))
                source_counts[subj_id] = source_counts.get(subj_id, 0) + len(items)
                for idx, it in enumerate(items, start=1):
                    if folder_name == "Literature":
                        content = str(it.get("Câu hỏi", "")).strip()
                        hint = str(it.get("Gợi ý trả lời") or it.get("Gọi ý trả lời") or "").strip()
                        ans = str(it.get("Đáp án", "")).strip()
                        source_ref = f"{split_name}/{folder_name}/{jf.stem}#{idx}"
                        questions.append({
                            "subject_id": subj_id,
                            "department_id": dept_id,
                            "grade": 12,
                            "topic": f"Đề thi THPT Quốc gia ({jf.stem})",
                            "type": "ESSAY",
                            "content": content,
                            "question_image_refs": [],
                            "answer_image_refs": [],
                            "answer_key": hint or ans,
                            "explanation": ans or hint,
                            "difficulty": None,
                            "source": "VNHSGE",
                            "source_ref": source_ref,
                            "status": "APPROVED",
                            "options": [],
                        })
                    else:
                        raw_id = str(it.get("ID", "")).strip()
                        source_ref = f"{split_name}/{folder_name}/{jf.stem}#{idx}" + (f":{raw_id}" if raw_id else "")
                        q_imgs = split_image_refs(str(it.get("Image_Question", "") or ""), split_name, folder_name)
                        a_imgs = split_image_refs(str(it.get("Image_Answer", "") or ""), split_name, folder_name)
                        explanation = str(it.get("Explanation", "") or "").strip()
                        choice = str(it.get("Choice", "") or "").strip().upper()
                        if choice not in ("A", "B", "C", "D"):
                            m = EXPLAIN_CHOICE_RE.search(explanation)
                            choice = m.group(1).upper() if m else ""
                        stem, opts = extract_stem_and_options(str(it.get("Question", "") or ""))
                        status = "APPROVED" if choice in ("A", "B", "C", "D") else "DRAFT"
                        questions.append({
                            "subject_id": subj_id,
                            "department_id": dept_id,
                            "grade": 12,
                            "topic": f"Đề luyện thi THPT ({jf.stem})",
                            "type": "MCQ",
                            "content": stem,
                            "question_image_refs": q_imgs,
                            "answer_image_refs": a_imgs,
                            "answer_key": choice,
                            "explanation": explanation,
                            "difficulty": None,
                            "source": "VNHSGE",
                            "source_ref": source_ref,
                            "status": status,
                            "options": [
                                {"ordinal": o_idx, "label": lbl, "content": opt_txt, "is_correct": (lbl == choice)}
                                for o_idx, (lbl, opt_txt) in enumerate(opts, start=1)
                            ],
                        })
    return questions, source_counts


def write_sample_xlsx(target_path: Path) -> None:
    rows = [
        ["type", "difficulty", "topic", "content", "optionA", "optionB", "optionC", "optionD", "answerKey", "explanation"],
        ["MCQ", "NB", "Hàm số", "Đạo hàm của hàm số y = x^4 - 2x^2 là:", "y' = 4x^3 - 4x", "y' = 4x^3 - 2x", "y' = x^3 - 4x", "y' = 4x^2 - 4x", "A", "Áp dụng công thức đạo hàm hàm lũy thừa."],
        ["TRUE_FALSE_4", "TH", "Khối đa diện", "Cho hình lập phương cạnh a. Xét tính đúng sai của các phát biểu sau:", "Thể tích hình lập phương bằng a^3.", "Đường chéo hình lập phương bằng a√2.", "Diện tích toàn phần bằng 6a^2.", "Thể tích khối chóp bốn đỉnh bằng a^3/2.", "a:T,b:F,c:T,d:F", "Đường chéo chính bằng a√3."],
        ["SHORT_ANSWER", "VD", "Logarit", "Nghiệm của phương trình log_2(x - 1) = 3 bằng bao nhiêu?", "", "", "", "", "9", "x - 1 = 2^3 = 8 => x = 9."],
        ["ESSAY", "VDC", "Ứng dụng tích phân", "Tính diện tích hình phẳng giới hạn bởi y = x^2 và y = 2x + 3.", "", "", "", "", "32/3", "Giao điểm x = -1, x = 3; tích phân ∫(-1..3)(2x+3-x^2)dx = 32/3."],
    ]
    cols = "ABCDEFGHIJ"
    sheet_rows = []
    for r_idx, row in enumerate(rows, start=1):
        cells = []
        for c_idx, val in enumerate(row):
            ref = f"{cols[c_idx]}{r_idx}"
            cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{xml_escape(val)}</t></is></c>')
        sheet_rows.append(f'<row r="{r_idx}">{"".join(cells)}</row>')

    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<sheetData>{"".join(sheet_rows)}</sheetData></worksheet>'
    )
    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="Questions" sheetId="1" r:id="rId1"/></sheets></workbook>'
    )
    wb_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        '</Relationships>'
    )
    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        '</Relationships>'
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        '</Types>'
    )
    target_path.parent.mkdir(parents=True, exist_ok=True)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", root_rels)
        zf.writestr("xl/workbook.xml", workbook_xml)
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels)
        zf.writestr("xl/worksheets/sheet1.xml", sheet_xml)
    target_path.write_bytes(buf.getvalue())


def copy_escape(val: str | None) -> str:
    if val is None:
        return "\\N"
    return (
        val.replace("\\", "\\\\")
        .replace("\t", "\\t")
        .replace("\r", "\\r")
        .replace("\n", "\\n")
    )


def import_via_psql(questions: list[dict], args) -> dict:
    psql = shutil.which(args.psql) or args.psql
    q_lines = []
    o_lines = []
    for q in questions:
        q_lines.append("\t".join([
            copy_escape(q["subject_id"]),
            str(q["grade"]),
            copy_escape(q["topic"]),
            copy_escape(q["type"]),
            copy_escape(q["content"]),
            copy_escape(json.dumps(q["question_image_refs"], ensure_ascii=False)),
            copy_escape(json.dumps(q["answer_image_refs"], ensure_ascii=False)),
            copy_escape(q["answer_key"]),
            copy_escape(q["explanation"]),
            copy_escape(q["difficulty"]),
            copy_escape(q["source"]),
            copy_escape(q["source_ref"]),
            copy_escape(q["department_id"]),
            copy_escape(q["status"]),
        ]))
        for opt in q["options"]:
            o_lines.append("\t".join([
                copy_escape(q["source_ref"]),
                str(opt["ordinal"]),
                copy_escape(opt["label"]),
                copy_escape(opt["content"]),
                "t" if opt["is_correct"] else "f",
            ]))

    sql = "\n".join([
        "BEGIN;",
        "CREATE TEMP TABLE stg_vnhsge_q (subject_id text, grade smallint, topic text, type text, content text, q_imgs jsonb, a_imgs jsonb, answer_key text, explanation text, difficulty text, source text, source_ref text, department_id text, status text) ON COMMIT DROP;",
        "CREATE TEMP TABLE stg_vnhsge_opt (source_ref text, ordinal smallint, label text, content text, is_correct boolean) ON COMMIT DROP;",
        "COPY stg_vnhsge_q FROM STDIN;",
        *q_lines,
        "\\.",
        "COPY stg_vnhsge_opt FROM STDIN;",
        *o_lines,
        "\\.",
        """INSERT INTO qb_questions (subject_id, grade, topic, type, content, question_image_refs, answer_image_refs,
            answer_key, explanation, difficulty, source, source_ref, department_id, status)
           SELECT subject_id, grade, topic, type, content, q_imgs, a_imgs, answer_key, explanation, difficulty,
                  source, source_ref, department_id, status
           FROM stg_vnhsge_q
           ON CONFLICT (source, source_ref) WHERE source_ref IS NOT NULL
           DO UPDATE SET subject_id = EXCLUDED.subject_id, grade = EXCLUDED.grade, topic = EXCLUDED.topic,
               type = EXCLUDED.type, content = EXCLUDED.content, question_image_refs = EXCLUDED.question_image_refs,
               answer_image_refs = EXCLUDED.answer_image_refs, answer_key = EXCLUDED.answer_key,
               explanation = EXCLUDED.explanation, difficulty = EXCLUDED.difficulty,
               department_id = EXCLUDED.department_id, status = EXCLUDED.status, deleted_at = NULL;""",
        """DELETE FROM qb_options o USING qb_questions q, stg_vnhsge_q s
           WHERE o.question_id = q.id AND q.source = 'VNHSGE' AND q.source_ref = s.source_ref;""",
        """INSERT INTO qb_options (question_id, ordinal, label, content, is_correct)
           SELECT q.id, s.ordinal, s.label, s.content, s.is_correct
           FROM stg_vnhsge_opt s
           JOIN qb_questions q ON q.source = 'VNHSGE' AND q.source_ref = s.source_ref;""",
        """SELECT json_object_agg(subject_id, cnt ORDER BY subject_id) FROM (
               SELECT subject_id, count(*) AS cnt FROM qb_questions WHERE source = 'VNHSGE' AND deleted_at IS NULL GROUP BY subject_id
           ) t;""",
        "COMMIT;",
    ]) + "\n"

    env = os.environ.copy()
    env["PGCLIENTENCODING"] = "UTF8"
    if "PGPASSWORD" not in env and "POSTGRES_PASSWORD" in env:
        env["PGPASSWORD"] = env["POSTGRES_PASSWORD"]
    cmd = [
        psql, "-X", "-w", "-q", "-A", "-t", "--set=ON_ERROR_STOP=1",
        "--host", args.host, "--port", str(args.port), "--username", args.user, "--dbname", args.database,
    ]
    res = subprocess.run(cmd, input=sql.encode("utf-8"), capture_output=True, env=env, timeout=180, check=False)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="replace"))
    out = res.stdout.decode("utf-8").strip().splitlines()[-1]
    return json.loads(out)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--vnhsge-dir", default=os.environ.get("EXAMBANK_VNHSGE_DIR", r"C:\pvh-native\datasets\vnhsge"))
    parser.add_argument("--database", default=os.environ.get("POSTGRES_DB", "thptphanvanhon_codex"))
    parser.add_argument("--host", default=os.environ.get("POSTGRES_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("POSTGRES_PORT", "55432")))
    parser.add_argument("--user", default=os.environ.get("POSTGRES_USER", "postgres"))
    parser.add_argument("--psql", default=os.environ.get("PVH_PSQL", r"C:\pvh-native\postgres17\pgsql\bin\psql.exe"))
    parser.add_argument("--generate-sample-xlsx", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    here = Path(__file__).resolve().parent
    if args.generate_sample_xlsx:
        xlsx_path = here / "samples" / "sample-questions.xlsx"
        write_sample_xlsx(xlsx_path)
        print(f"Generated {xlsx_path} ({xlsx_path.stat().st_size} bytes)")
        if args.dry_run:
            return 0

    questions, source_counts = parse_vnhsge_dataset(Path(args.vnhsge_dir))
    if args.dry_run:
        print(json.dumps({"total": len(questions), "bySubject": source_counts}, ensure_ascii=False, indent=2))
        return 0

    db_counts = import_via_psql(questions, args)
    matched = db_counts == source_counts
    print(json.dumps({
        "totalImported": sum(db_counts.values()),
        "matched100Percent": matched,
        "sourceCounts": source_counts,
        "dbCounts": db_counts,
    }, ensure_ascii=False, indent=2))
    return 0 if matched else 1


if __name__ == "__main__":
    raise SystemExit(main())
