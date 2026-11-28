"""Rehydrate VNHSGE from a verified upstream checkout, keeping existing database IDs."""

from __future__ import annotations

import importlib.util
import json
import re
from pathlib import Path

UPSTREAM = "https://github.com/Xdao85/VNHSGE.git"
PAPER = "https://arxiv.org/abs/2305.12199"
DATA_DIR = "Dataset/VNHSGE-V"
MASK = "[VNHSGE: restore from source]"

# The Java startup importer uses String.strip and ASCII regex whitespace.
JAVA_WHITESPACE = "".join(map(chr, [
    *range(9, 14), *range(28, 33), 5760, *range(8192, 8199), *range(8200, 8203),
    8232, 8233, 8287, 12288,
]))
OPTION_MARKER = re.compile(
    r"(?:^|\r\n|(?<=\r)(?!\n)|(?<=[\u0085\u2028\u2029])|\n|\t|(?a:\s{2,}))"
    r"([ABCD])(?a:\s*)[.):](?a:\s*)", re.MULTILINE,
)
EXPLANATION_CHOICE = re.compile(r"(?:chọn|đáp(?a:\s*)án)(?a:\s*)(?:là|:)?(?a:\s*)([ABCD])(?a:\b)", re.I)


def java_text(value):
    return "" if value is None else str(value).strip(JAVA_WHITESPACE)


def java_options(question):
    markers = {}
    for match in OPTION_MARKER.finditer(question):
        markers.setdefault(match[1], match)
    if tuple(markers) == ("A", "B", "C", "D"):
        matches = list(markers.values())
        stem = java_text(question[:matches[0].start()]) or question
        return stem, [
            java_text(question[match.end():matches[index + 1].start() if index < 3 else len(question)])
            or f"Phương án {match[1]}"
            for index, match in enumerate(matches)
        ]
    return question or "(Xem hình minh họa câu hỏi)", [f"Phương án {label}" for label in "ABCD"]


def java_catalog(root, subjects):
    for source in sorted((root / DATA_DIR / "JSON format").glob("*/*/*.json")):
        subject = source.parent.name
        if subject not in subjects:
            continue
        items = json.loads(source.read_text(encoding="utf-8-sig"))
        for index, item in enumerate(items, start=1):
            ref = f"{source.parent.parent.name}/{subject}/{source.stem}#{index}"
            if subject == "Literature":
                hint = java_text(item.get("Gợi ý trả lời", item.get("Gọi ý trả lời")))
                answer = java_text(item.get("Đáp án"))
                yield ref, java_text(item.get("Câu hỏi")), hint or answer or None, answer or hint or None, []
                continue
            raw_id = java_text(item.get("ID"))
            if raw_id:
                ref += f":{raw_id}"
            explanation = java_text(item.get("Explanation"))
            answer = java_text(item.get("Choice")).upper()
            if answer not in ("A", "B", "C", "D"):
                match = EXPLANATION_CHOICE.search(explanation)
                answer = match[1].upper() if match else ""
            stem, options = java_options(java_text(item.get("Question")))
            yield ref, stem, answer or None, explanation or None, [
                (index, content, answer == label)
                for index, (label, content) in enumerate(zip("ABCD", options), start=1)
            ]


def load_importer(repo):
    path = repo / "infra/scripts/import-vnhsge/import_vnhsge.py"
    module = importlib.util.module_from_spec(spec := importlib.util.spec_from_file_location("import_vnhsge", path))
    spec.loader.exec_module(module)
    return module


def rehydrate_sql(repo: Path, dataset: Path, parser: str) -> bytes:
    importer = load_importer(repo)
    if parser == "java":
        catalog = java_catalog(dataset, importer.SUBJECT_MAP)
    elif parser == "python":
        questions, _ = importer.parse_vnhsge_dataset(dataset)
        catalog = (
            (q["source_ref"], q["content"], q["answer_key"], q["explanation"],
             [(o["ordinal"], o["content"], o["is_correct"]) for o in q["options"]])
            for q in questions
        )
    else:
        raise ValueError("Bộ nhập VNHSGE trong fingerprint không được hỗ trợ.")

    def copy_row(parts):
        return "\t".join(importer.copy_escape(None if part is None else str(part)) for part in parts)

    question_rows, option_rows = [], []
    for ref, content, answer, explanation, options in catalog:
        question_rows.append(copy_row((ref, content, answer, explanation)))
        option_rows.extend(copy_row((ref, ordinal, text, correct)) for ordinal, text, correct in options)

    return "\n".join([
        "COPY release_questions FROM STDIN;", *question_rows, r"\.",
        "COPY release_options FROM STDIN;", *option_rows, r"\.", "",
    ]).encode("utf-8")


CATALOG_TEMPS = b"""
CREATE TEMP TABLE release_questions (ref text PRIMARY KEY, content text, answer text, explanation text);
CREATE TEMP TABLE release_options (ref text, ordinal smallint, content text, correct bool, PRIMARY KEY (ref, ordinal));
"""



# Compare while building to reject a local catalog that is different from the pinned
# source. Restore assigns the same fields in place so attempts, exams and IDs survive.
CATALOG_MATCH = """
SELECT NOT EXISTS (
    SELECT FROM public.qb_questions q LEFT JOIN release_questions s ON s.ref = q.source_ref
    WHERE q.source = 'VNHSGE' AND (s.ref IS NULL OR
        (q.content, q.answer_key, q.explanation) IS DISTINCT FROM (s.content, s.answer, s.explanation))
) AND NOT EXISTS (
    SELECT FROM public.qb_options o JOIN public.qb_questions q ON q.id = o.question_id
    LEFT JOIN release_options s ON (s.ref, s.ordinal) = (q.source_ref, o.ordinal)
    WHERE q.source = 'VNHSGE' AND (s.ref IS NULL OR
        (o.content, o.is_correct) IS DISTINCT FROM (s.content, s.correct))
);
"""
REHYDRATE = """
UPDATE public.qb_questions q
SET content = s.content, answer_key = s.answer, explanation = s.explanation
FROM release_questions s WHERE q.source = 'VNHSGE' AND q.source_ref = s.ref;
UPDATE public.qb_options o
SET content = s.content, is_correct = s.correct
FROM public.qb_questions q JOIN release_options s ON s.ref = q.source_ref
WHERE q.source = 'VNHSGE' AND q.id = o.question_id AND o.ordinal = s.ordinal;
"""
