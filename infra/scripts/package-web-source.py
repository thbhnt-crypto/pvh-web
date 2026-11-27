"""Export active web sources with hashes; keep secrets, live data and dependencies outside."""
import argparse
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

PROJECT = Path(__file__).resolve().parents[2]
ROOTS = {'.github', 'frontend', 'backend', 'ai-service', 'infra', 'docs'}
ROOT_FILES = {'.env.example', '.gitignore', '.gitattributes', '.oxlintrc.json',
              'README.md', 'SETUP.md', 'HUONG-DAN-CAI-DAT.md', 'HUONG-DAN-TRIEN-KHAI.md',
              'CHAY-WEB-DEMO.bat', 'package.json', 'package-lock.json'}
SKIP_DIRS = {'.git', '.venv', 'venv', 'node_modules', 'dist', 'target', '__pycache__',
             '.pytest_cache', '.mypy_cache', '.ruff_cache', '.vite', '.runtime',
             'coverage', 'playwright-report', 'test-results', 'checkpoints', 'backups',
             'uploads', 'logs', 'research-artifacts'}
SKIP_SUFFIXES = {'.zip', '.db', '.sqlite', '.sqlite3', '.dump', '.pem', '.key', '.p12',
                 '.pyc', '.class', '.pt', '.pth', '.safetensors', '.onnx', '.tsbuildinfo'}
EVIDENCE = {
    'C-resume-backend-build-R1.log', 'C-resume-ai-build.log', 'C-resume-final-package.log',
    'C-resume-web-final-build.log', 'C-resume-python-focused.log', 'C-encoder-inference.log',
    'C-resume-ingestion-smoke-final.log', 'C-resume-search-smoke-R2.log',
    'C-native-backup-resume-R1.log', 'C-native-restore-resume.log', 'C-native-restore-workflow-R1.log',
    'C-web-polish-build.log', 'C-web-polish-ui.log', 'C-web-polish-ui-R1.log',
    'C-package-fresh-install.log', 'C-package-install-smoke.log',
    'C-learning-filter-candidate-build.log', 'C-learning-filter-smoke-R1.log', 'C-candidate-code-match.log',
    'C-learning-final-backend.log', 'C-learning-final-frontend.log', 'C-learning-final-isolated-start.log',
    'C-learning-final-http.log', 'C-learning-final-ui.log', 'C-learning-final-code-match.log',
    'C-web-final-start.log', 'C-web-final-status.log', 'C-web-final-status-R1.log',
    'C-demo-video-slideshow.log', 'C-demo-video-slideshow-R1.log', 'C-demo-video-slideshow-R2.log',
    'C-delivery-audit-backend.log', 'C-delivery-audit-package-final.log', 'C-delivery-audit-frontend.log',
    'C-delivery-audit-http.log', 'C-delivery-audit-http-R1.log', 'C-delivery-audit-ui.log',
    'C-delivery-audit-isolated-start.log', 'C-delivery-audit-isolated-start-R1.log', 'C-delivery-audit-isolated-start-R2.log',
    'C-delivery-audit-code-match.log', 'C-delivery-audit-main-start.log', 'C-delivery-audit-main-status.log',
    'C-report-filters-backend.log', 'C-report-filters-frontend.log', 'C-report-filters-isolated-start.log',
    'C-report-filters-http.log', 'C-report-filters-ui.log', 'C-report-filters-ui-R1.log',
    'C-report-filters-ui-R2.log', 'C-report-filters-ui-R3.log', 'C-report-filters-ui-R4.log',
    'C-report-filters-mobile-build.log', 'C-report-filters-mobile-build-R1.log',
    'C-report-mobile-ui.log', 'C-report-mobile-ui-R1.log',
    'C-report-filters-final-frontend.log', 'C-report-filters-final-ui.log', 'C-report-mobile-final-ui.log',
    'C-report-filters-code-match.log', 'C-report-filters-main-start.log', 'C-report-filters-main-status.log',
    'C-evidence-proctoring-backend.log', 'C-evidence-proctoring-frontend.log', 'C-evidence-proctoring-final-frontend.log',
    'C-evidence-proctoring-isolated-start.log', 'C-evidence-proctoring-http.log', 'C-evidence-proctoring-ui.log',
    'C-evidence-proctoring-code-match.log', 'C-evidence-proctoring-main-start.log', 'C-evidence-proctoring-main-status.log',
    'C-v20-main-preservation.log',
    'C-leadership-workload-backend.log', 'C-leadership-workload-frontend.log', 'C-leadership-workload-final-frontend.log',
    'C-leadership-workload-isolated-start.log', 'C-leadership-workload-http.log', 'C-leadership-workload-ui.log',
    'C-leadership-workload-code-match.log', 'C-leadership-workload-main-start.log', 'C-leadership-workload-main-status.log',
    'C-leadership-public-final-build.log', 'C-leadership-public-final-ui.log',
    'C-csv500-quiz40-isolated-start.log', 'C-csv500-quiz40-http.log', 'C-csv500-quiz40-http-R1.log',
    'C-csv-import-frontend.log', 'C-csv-import-ui.log', 'C-csv-import-ui-R1.log', 'C-csv-import-ui-R2.log',
    'C-csv-import-ui-fixture.log', 'C-csv-import-promotion.log', 'C-csv-import-code-match.log',
    'C-csv-import-main-check.log', 'C-csv500-quiz40-isolated-stop.log',
    'C-principal-overview-backend.log', 'C-principal-overview-frontend.log', 'C-principal-overview-mobile-build.log',
    'C-principal-overview-final-frontend.log', 'C-principal-overview-isolated-start.log', 'C-principal-overview-isolated-stop.log',
    'C-principal-overview-http.log', 'C-principal-overview-http-R1.log', 'C-principal-overview-ui.log',
    'C-principal-overview-ui-R1.log', 'C-principal-overview-ui-R2.log', 'C-principal-overview-ui-R3.log',
    'C-principal-overview-code-match.log', 'C-principal-overview-main-stop.log',
    'C-principal-overview-main-start.log', 'C-principal-overview-main-status.log',
    'C-public-workflows-backend.log', 'C-public-workflows-frontend-tests.log', 'C-public-workflows-frontend-build.log',
    'C-public-workflows-final-build.log', 'C-public-workflows-http.log',
    'C-public-workflows-isolated-start.log', 'C-public-workflows-isolated-start-R1.log', 'C-public-workflows-isolated-start-R2.log',
    'C-public-workflows-ui.log', 'C-public-workflows-ui-R1.log', 'C-public-workflows-ui-R2.log',
    'C-public-workflows-ui-R3.log', 'C-public-workflows-ui-R4.log', 'C-public-workflows-isolated-stop.log',
    'C-public-workflows-main-stop.log', 'C-public-workflows-main-start.log', 'C-public-workflows-code-match.log',
    'C-public-workflows-main-preservation.log', 'C-public-workflows-main-status.log',
    'C-postgres-launch-check.log', 'C-postgres-launch-check-R1.log', 'C-postgres-launch-check-R2.log',
    'C-postgres-launch-main-status.log',
}
PACKAGE_NOTE = '''# Bản source web native

Giải nén thư mục pvh-web và đọc docs/nhom/CAI-DAT-CHO-NHOM.md, SETUP.md.
Phân công Trí/Khánh/Việt/Kiệt tại docs/nhom/PHAN-CONG-4-THANH-VIEN.md.
Gói gồm runtime hiện hành, migrations, env mẫu, tài liệu và bằng chứng kiểm tra hẹp.
Không chứa .env thật, DB/tệp đang dùng, node_modules/venv/JAR hoặc model đã tải.
Cài các phụ thuộc native và chuẩn bị encoder theo SETUP.md trước khi dùng AI.
Prototype src/server/SQLite và ZIP cũ vẫn được giữ ở workspace gốc, không nằm trong gói runtime này.
Nghiên cứu chờ duyệt dữ liệu. Không dùng gói này để tuyên bố full regression/benchmark đã đạt.
RELEASE-MANIFEST.json liệt kê SHA256 từng tệp source; manifest.json ngoài ZIP có hash ZIP.
'''


def selected(path):
    parts = path.parts
    if path.name.startswith('.env') and path.name != '.env.example': return False
    if path.suffix.lower() in SKIP_SUFFIXES or path.name.endswith(('.db-wal', '.db-shm')): return False
    if path.suffix.lower() == '.log' and path.name not in EVIDENCE: return False
    return parts[0] in ROOTS or len(parts) == 1 and path.name in ROOT_FILES or (len(parts)>1 and parts[0]=='data' and parts[1] in {'research-candidates-v1','chatbot-demo-v1'})


def source_files():
    for directory, names, files in os.walk(PROJECT, followlinks=False):
        current = Path(directory)
        relative = current.relative_to(PROJECT)
        names[:] = sorted(name for name in names if name not in SKIP_DIRS
                          and not (relative == Path('ai-service') and name == 'models')
                          and not (relative == Path('infra') and name == 'volumes')
                          and (relative != Path('.') or name in ROOTS or name == 'data')
                          and (relative != Path('data') or name in {'research-candidates-v1','chatbot-demo-v1'}))
        for name in names:
            child = current / name
            if child.is_symlink() or child.is_junction():
                raise ValueError('Linked source directory is not supported: ' + str(child.relative_to(PROJECT)))
        for name in sorted(files):
            path = current / name
            rel = path.relative_to(PROJECT)
            if not selected(rel): continue
            if path.is_symlink() or not path.resolve().is_relative_to(PROJECT):
                raise ValueError('Linked source file is not supported: ' + str(rel))
            if path.stat().st_size > 32 * 1024 * 1024:
                raise ValueError('Unexpected large source file: ' + str(rel))
            yield path, rel.as_posix()


def package(output):
    output = output.resolve()
    if output.is_relative_to(PROJECT): raise ValueError('Choose a new output directory outside the project')
    output.mkdir(parents=False, exist_ok=False)
    manifest = {'kind': 'WEB_SOURCE_CANDIDATE', 'createdAt': datetime.now(timezone.utc).isoformat(),
                'researchStatus': 'WAITING_FOR_INDEPENDENT_DATA_REVIEW', 'fullAcceptance': False, 'files': []}
    archive = output / 'pvh-web-source.zip'
    with ZipFile(archive, 'x', compression=ZIP_DEFLATED, compresslevel=6) as bundle:
        for path, relative in source_files():
            data = path.read_bytes()
            manifest['files'].append({'path': relative, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
            bundle.writestr('pvh-web/' + relative, data)
        manifest['fileCount'] = len(manifest['files'])
        bundle.writestr('pvh-web/RELEASE-MANIFEST.json', json.dumps(manifest, ensure_ascii=False, indent=2))
        bundle.writestr('pvh-web/RELEASE-README.md', PACKAGE_NOTE)
    with ZipFile(archive) as bundle:
        if bundle.testzip() is not None: raise RuntimeError('Archive CRC validation failed')
        for entry in manifest['files']:
            zipped = bundle.read('pvh-web/' + entry['path'])
            live = (PROJECT / entry['path']).read_bytes()
            if hashlib.sha256(zipped).hexdigest() != entry['sha256'] or live != zipped:
                raise RuntimeError('Source changed while packaging: ' + entry['path'])
        assert not any('/.env' in name and not name.endswith('/.env.example') for name in bundle.namelist())
        assert not any('/node_modules/' in name or '/.venv/' in name or '/uploads/' in name or '/models/' in name for name in bundle.namelist())
    manifest['archive'] = {'name': archive.name, 'bytes': archive.stat().st_size,
                           'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(), 'verifiedAgainstWorkspace': True}
    (output / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    (output / 'README.md').write_text(PACKAGE_NOTE, encoding='utf-8')
    print(json.dumps({'archive': str(archive), 'files': manifest['fileCount'], **manifest['archive']}, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    package(parser.parse_args().output)
