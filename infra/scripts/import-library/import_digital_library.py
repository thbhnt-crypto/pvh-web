"""Import digital library catalogue (190 GDL books, 219 textbooks, 8 OpenStax resources) from phan-van-hon-local/thu-vien-so/data into PostgreSQL V33 tables."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parent.parent.parent
DEFAULT_DATA_DIR = REPO_ROOT / "phan-van-hon-local" / "thu-vien-so" / "data"

SUBJECT_MAP = {
    "Toán": "TOAN",
    "Ngữ văn": "VAN",
    "Tiếng Anh": "ANH",
    "Vật lí": "LY",
    "Hóa học": "HOA",
    "Sinh học": "SINH",
    "Lịch sử": "SU",
    "Địa lí": "DIA",
    "Giáo dục Kinh tế và Pháp luật": "GDCD",
    "Tin học": "TIN_HOC",
    "Công nghệ": "CONG_NGHE",
    "Giáo dục thể chất": "THE_DUC",
    "Giáo dục Quốc phòng": "QPAN",
    "Âm nhạc": "AM_NHAC",
    "Mĩ thuật": "MI_THUAT",
    "Hoạt động trải nghiệm": "HDTN_HN",
}


def find_psql() -> str:
    env_psql = os.environ.get("PVH_PSQL")
    if env_psql and Path(env_psql).is_file():
        return env_psql
    native_bin = os.environ.get("NATIVE_PG_BIN")
    if native_bin:
        cand = Path(native_bin) / "psql.exe"
        if cand.is_file():
            return str(cand)
    default_win = Path("C:/pvh-native/postgres17/pgsql/bin/psql.exe")
    if default_win.is_file():
        return str(default_win)
    found = shutil.which("psql")
    if found:
        return found
    raise RuntimeError("Không tìm thấy psql. Hãy đặt PVH_PSQL hoặc NATIVE_PG_BIN.")


def sql_literal(val: str) -> str:
    return "'" + val.replace("'", "''") + "'"


def build_payload(data_dir: Path) -> dict:
    open_books_raw = json.loads((data_dir / "open-books.json").read_text("utf-8"))
    raw_books = open_books_raw.get("books", [])
    readers = open_books_raw.get("readers", {})
    fetched_at = open_books_raw.get("fetchedAt", "2026-11-27T15:34:33Z")

    gdl_books = []
    categories_seen = []
    for idx, b in enumerate(raw_books):
        post_id = int(b["postId"])
        reader = readers.get(str(post_id), {})
        credits = reader.get("credits") or b.get("credits") or []
        pages = reader.get("pages") or []
        authors = ", ".join(c["name"] for c in credits if str(c.get("role", "")).lower() == "author" and c.get("name"))
        illustrators = ", ".join(c["name"] for c in credits if "illustrator" in str(c.get("role", "")).lower() and c.get("name"))
        has_audio = any(
            blk.get("type") == "audio"
            for pg in pages
            for blk in (pg.get("blocks") or [])
        )
        level = (b.get("level") or "").strip()
        cat_name = level or "Sách tiếng Việt"
        if cat_name not in categories_seen:
            categories_seen.append(cat_name)

        gdl_books.append({
            "ordinal": idx,
            "external_id": str(post_id),
            "post_id": post_id,
            "h5p_id": int(b["h5pId"]),
            "book_code": b.get("bookId") or f"gdl-{post_id}",
            "title": b.get("title") or "",
            "authors": authors or None,
            "illustrators": illustrators or None,
            "language": b.get("language") or "vi",
            "level": level,
            "categories": cat_name,
            "summary": b.get("description") or "",
            "publisher": b.get("publisher") or "",
            "reader_publisher": reader.get("publisher") or b.get("publisher") or "",
            "reader_type": b.get("readerType") or "",
            "license": b.get("licenseName") or "",
            "license_url": b.get("licenseUrl") or "",
            "license_slug": b.get("licenseSlug") or "",
            "license_source": b.get("licenseSource") or "",
            "license_evidence": reader.get("licenseEvidence") or "",
            "updated_text": b.get("updated") or "",
            "source_url": b.get("source") or "",
            "cover_url": b.get("cover") or "",
            "epub_url": b.get("epub") or "",
            "has_epub": True,
            "has_audio": has_audio,
            "page_count": len(pages),
            "credits": credits,
            "pages": pages,
        })

    categories = [
        {"id": f"CAT_{i + 1:02d}", "name": name, "ordinal": i}
        for i, name in enumerate(categories_seen)
    ]

    tb_dir = data_dir / "textbook-metadata"
    textbooks_by_id: dict[str, dict] = {}
    for grade in (10, 11, 12):
        for collection in ("thong-nhat", "khac"):
            file_path = tb_dir / f"{grade}-{collection}.json"
            catalog_data = json.loads(file_path.read_text("utf-8"))
            for ord_idx, item in enumerate(catalog_data.get("books", [])):
                tb_id = str(item["id"])
                reader_file = tb_dir / f"reader-{tb_id}.json"
                reader_pages = None
                reader_source = None
                page_cnt = None
                if reader_file.is_file():
                    rdata = json.loads(reader_file.read_text("utf-8"))
                    reader_pages = rdata.get("pages")
                    reader_source = rdata.get("source")
                    page_cnt = rdata.get("count") or (len(reader_pages) if reader_pages else None)
                subj_label = item.get("subject") or "Môn học khác"
                textbooks_by_id[tb_id] = {
                    "id": tb_id,
                    "grade": int(item["grade"]),
                    "subject_id": SUBJECT_MAP.get(subj_label),
                    "subject_label": subj_label,
                    "series": item.get("collection") or collection,
                    "collection_name": item.get("collectionName") or (
                        "Bộ SGK thống nhất" if collection == "thong-nhat" else "Các bộ SGK khác"
                    ),
                    "ordinal": ord_idx,
                    "publisher": item.get("publisher") or "Nhà xuất bản Giáo dục Việt Nam",
                    "language": item.get("language") or "Tiếng Việt",
                    "title": item.get("title") or "",
                    "external_ref": item.get("sourcePath") or "",
                    "cover_url": item.get("cover") or "",
                    "cover_source": item.get("coverSource") or "",
                    "page_count": page_cnt,
                    "source_url": item.get("source") or "",
                    "pages": reader_pages,
                    "reader_source_url": reader_source,
                }

    fallback_resource_pages = {
        "physics": 875,
        "statistics": 871,
        "algebra-and-trigonometry-2e": 1467,
        "precalculus-2e": 1411,
        "chemistry-2e": 1203,
        "concepts-biology": 613,
        "biology-2e": 1475,
        "introduction-python-programming": 397,
    }
    res_raw = json.loads((data_dir / "thpt-resources.json").read_text("utf-8"))
    res_cache = data_dir / "resource-cache"
    resources = []
    for idx, item in enumerate(res_raw.get("resources", [])):
        slug = item["id"]
        digest = hashlib.sha256((item["pdf"] + item.get("updated", "")).encode("utf-8")).hexdigest()[:16]
        cache_info = res_cache / f"{slug}-{digest}.json"
        pages_cnt = item.get("pages") if item.get("pages") is not None else fallback_resource_pages.get(slug)
        if cache_info.is_file():
            try:
                pages_cnt = json.loads(cache_info.read_text("utf-8")).get("pages", pages_cnt)
            except ValueError:
                pass
        resources.append({
            "slug": slug,
            "ordinal": idx,
            "title": item.get("title") or "",
            "original_title": item.get("originalTitle") or "",
            "subject": item.get("subject") or "",
            "language": item.get("language") or "Tiếng Anh",
            "provider": "OPENSTAX",
            "publisher": item.get("publisher") or "OpenStax",
            "source_url": item.get("source") or "",
            "license": item.get("licenseName") or "",
            "license_url": item.get("licenseUrl") or "",
            "cover_url": item.get("cover") or "",
            "pdf_url": item.get("pdf") or "",
            "online_reader": item.get("onlineReader") or "",
            "updated_text": item.get("updated") or "",
            "authors": item.get("authors") or [],
            "metadata_checked_at": item.get("metadataCheckedAt"),
            "page_count": pages_cnt,
            "summary": item.get("description") or "",
        })

    if len(gdl_books) != 190 or len(textbooks_by_id) != 219 or len(resources) != 8:
        raise RuntimeError(
            f"Số lượng nguồn không khớp mốc chuẩn 190/219/8: books={len(gdl_books)}, textbooks={len(textbooks_by_id)}, resources={len(resources)}"
        )

    local_pages_file = data_dir / "local-pages.json"
    captured_routes = len(json.loads(local_pages_file.read_text("utf-8"))) if local_pages_file.is_file() else 0

    return {
        "fetchedAt": fetched_at,
        "capturedRoutes": captured_routes,
        "categories": categories,
        "books": gdl_books,
        "textbooks": list(textbooks_by_id.values()),
        "resources": resources,
    }


IMPORT_SQL = """
BEGIN;
CREATE TEMP TABLE lib_import_input ON COMMIT DROP AS
SELECT {{payload}}::jsonb AS data;

INSERT INTO lib_categories (id, name, ordinal)
SELECT x.id, x.name, x.ordinal
FROM lib_import_input, jsonb_to_recordset(data->'categories') AS x(id text, name text, ordinal int)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, ordinal = EXCLUDED.ordinal;

INSERT INTO lib_books (
    source, external_id, post_id, h5p_id, book_code, ordinal, title, authors, illustrators,
    language, level, categories, summary, publisher, reader_publisher, reader_type,
    license, license_url, license_slug, license_source, license_evidence, updated_text,
    source_url, cover_url, epub_url, has_epub, has_audio, page_count, credits_json, pages_json, published
)
SELECT
    'GDL', x.external_id, x.post_id, x.h5p_id, x.book_code, x.ordinal, x.title, x.authors, x.illustrators,
    x.language, x.level, x.categories, x.summary, x.publisher, x.reader_publisher, x.reader_type,
    x.license, x.license_url, x.license_slug, x.license_source, x.license_evidence, x.updated_text,
    x.source_url, x.cover_url, x.epub_url, x.has_epub, x.has_audio, x.page_count, x.credits, x.pages, TRUE
FROM lib_import_input, jsonb_to_recordset(data->'books') AS x(
    ordinal int, external_id text, post_id int, h5p_id int, book_code text, title text,
    authors text, illustrators text, language text, level text, categories text, summary text,
    publisher text, reader_publisher text, reader_type text, license text, license_url text,
    license_slug text, license_source text, license_evidence text, updated_text text,
    source_url text, cover_url text, epub_url text, has_epub boolean, has_audio boolean,
    page_count int, credits jsonb, pages jsonb
)
ON CONFLICT (source, external_id) DO UPDATE SET
    post_id = EXCLUDED.post_id,
    h5p_id = EXCLUDED.h5p_id,
    book_code = EXCLUDED.book_code,
    ordinal = EXCLUDED.ordinal,
    title = EXCLUDED.title,
    authors = EXCLUDED.authors,
    illustrators = EXCLUDED.illustrators,
    language = EXCLUDED.language,
    level = EXCLUDED.level,
    categories = EXCLUDED.categories,
    summary = EXCLUDED.summary,
    publisher = EXCLUDED.publisher,
    reader_publisher = EXCLUDED.reader_publisher,
    reader_type = EXCLUDED.reader_type,
    license = EXCLUDED.license,
    license_url = EXCLUDED.license_url,
    license_slug = EXCLUDED.license_slug,
    license_source = EXCLUDED.license_source,
    license_evidence = EXCLUDED.license_evidence,
    updated_text = EXCLUDED.updated_text,
    source_url = EXCLUDED.source_url,
    cover_url = EXCLUDED.cover_url,
    epub_url = EXCLUDED.epub_url,
    has_epub = EXCLUDED.has_epub,
    has_audio = EXCLUDED.has_audio,
    page_count = EXCLUDED.page_count,
    credits_json = EXCLUDED.credits_json,
    pages_json = EXCLUDED.pages_json,
    published = TRUE,
    deleted_at = NULL;

INSERT INTO lib_textbooks (
    id, grade, subject_id, subject_label, series, collection_name, ordinal,
    publisher, language, title, external_ref, cover_url, cover_source,
    page_count, source_url, pages_json, reader_source_url
)
SELECT
    x.id, x.grade::smallint,
    CASE WHEN EXISTS (SELECT 1 FROM subjects s WHERE s.id = x.subject_id) THEN x.subject_id ELSE NULL END,
    x.subject_label, x.series, x.collection_name, x.ordinal,
    x.publisher, x.language, x.title, x.external_ref, x.cover_url, x.cover_source,
    x.page_count, x.source_url, x.pages, x.reader_source_url
FROM lib_import_input, jsonb_to_recordset(data->'textbooks') AS x(
    id text, grade int, subject_id text, subject_label text, series text, collection_name text,
    ordinal int, publisher text, language text, title text, external_ref text,
    cover_url text, cover_source text, page_count int, source_url text,
    pages jsonb, reader_source_url text
)
ON CONFLICT (id) DO UPDATE SET
    grade = EXCLUDED.grade,
    subject_id = EXCLUDED.subject_id,
    subject_label = EXCLUDED.subject_label,
    series = EXCLUDED.series,
    collection_name = EXCLUDED.collection_name,
    ordinal = EXCLUDED.ordinal,
    publisher = EXCLUDED.publisher,
    language = EXCLUDED.language,
    title = EXCLUDED.title,
    external_ref = EXCLUDED.external_ref,
    cover_url = EXCLUDED.cover_url,
    cover_source = EXCLUDED.cover_source,
    page_count = COALESCE(EXCLUDED.page_count, lib_textbooks.page_count),
    source_url = EXCLUDED.source_url,
    pages_json = COALESCE(EXCLUDED.pages_json, lib_textbooks.pages_json),
    reader_source_url = COALESCE(EXCLUDED.reader_source_url, lib_textbooks.reader_source_url);

INSERT INTO lib_resources (
    slug, ordinal, title, original_title, subject, language, provider, publisher,
    source_url, license, license_url, cover_url, pdf_url, online_reader,
    updated_text, authors_json, metadata_checked_at, page_count, summary
)
SELECT
    x.slug, x.ordinal, x.title, x.original_title, x.subject, x.language, x.provider, x.publisher,
    x.source_url, x.license, x.license_url, x.cover_url, x.pdf_url, x.online_reader,
    x.updated_text, x.authors, x.metadata_checked_at, x.page_count, x.summary
FROM lib_import_input, jsonb_to_recordset(data->'resources') AS x(
    slug text, ordinal int, title text, original_title text, subject text, language text,
    provider text, publisher text, source_url text, license text, license_url text,
    cover_url text, pdf_url text, online_reader text, updated_text text,
    authors jsonb, metadata_checked_at double precision, page_count int, summary text
)
ON CONFLICT (slug) DO UPDATE SET
    ordinal = EXCLUDED.ordinal,
    title = EXCLUDED.title,
    original_title = EXCLUDED.original_title,
    subject = EXCLUDED.subject,
    language = EXCLUDED.language,
    provider = EXCLUDED.provider,
    publisher = EXCLUDED.publisher,
    source_url = EXCLUDED.source_url,
    license = EXCLUDED.license,
    license_url = EXCLUDED.license_url,
    cover_url = EXCLUDED.cover_url,
    pdf_url = EXCLUDED.pdf_url,
    online_reader = EXCLUDED.online_reader,
    updated_text = EXCLUDED.updated_text,
    authors_json = EXCLUDED.authors_json,
    metadata_checked_at = EXCLUDED.metadata_checked_at,
    page_count = EXCLUDED.page_count,
    summary = EXCLUDED.summary;

INSERT INTO lib_settings (key, value_json)
SELECT 'catalog_meta', jsonb_build_object(
    'fetchedAt', data->>'fetchedAt',
    'cached', false,
    'capturedRoutes', (data->>'capturedRoutes')::int
)
FROM lib_import_input
ON CONFLICT (key) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = CURRENT_TIMESTAMP;

SELECT json_build_object(
    'lib_books', (SELECT count(*) FROM lib_books WHERE deleted_at IS NULL),
    'lib_textbooks', (SELECT count(*) FROM lib_textbooks),
    'lib_textbooks_thong_nhat', (SELECT count(*) FROM lib_textbooks WHERE series = 'thong-nhat'),
    'lib_textbooks_khac', (SELECT count(*) FROM lib_textbooks WHERE series = 'khac'),
    'lib_resources', (SELECT count(*) FROM lib_resources),
    'lib_categories', (SELECT count(*) FROM lib_categories)
)::text;
COMMIT;
"""


def run_import(data_dir: Path, db_name: str | None = None) -> dict:
    payload = build_payload(data_dir)
    sql = IMPORT_SQL.replace("{{payload}}", sql_literal(json.dumps(payload, ensure_ascii=False)))
    psql = find_psql()
    host = os.environ.get("POSTGRES_HOST", "127.0.0.1")
    port = os.environ.get("POSTGRES_PORT", "55432")
    user = os.environ.get("POSTGRES_USER", "postgres")
    password = os.environ.get("POSTGRES_PASSWORD", "postgres")
    target_db = db_name or os.environ.get("POSTGRES_DB", "thptphanvanhon_codex")

    env = os.environ.copy()
    env["PGPASSWORD"] = password
    proc = subprocess.run(
        [psql, "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", host, "-p", str(port), "-U", user, "-d", target_db],
        input=sql.encode("utf-8"),
        capture_output=True,
        env=env,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Nhập thư viện số thất bại ({proc.returncode}): {proc.stderr.decode('utf-8', 'replace')}")
    lines = [ln.strip() for ln in proc.stdout.decode("utf-8").splitlines() if ln.strip().startswith("{")]
    if not lines:
        raise RuntimeError("Không nhận được JSON xác nhận từ psql.")
    return json.loads(lines[-1])


def main() -> int:
    parser = argparse.ArgumentParser(description="Import V33 digital library catalogue (190/219/8).")
    parser.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    parser.add_argument("--db", type=str, default=None)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    if args.dry_run:
        payload = build_payload(args.data_dir)
        print(json.dumps({
            "books": len(payload["books"]),
            "textbooks": len(payload["textbooks"]),
            "resources": len(payload["resources"]),
            "categories": len(payload["categories"]),
        }, ensure_ascii=False))
        return 0

    summary = run_import(args.data_dir, args.db)
    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
