"""Build current requirement references; route/file existence never means acceptance passed."""
import csv
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OLD = ROOT / 'docs/coordination/2026-11-11'
OUTPUT = ROOT / 'docs/coordination/2026-11-12'
JAVA = 'backend/src/main/java/vn/edu/thptphanvanhon/backend/'
MIGRATION = 'backend/src/main/resources/db/migration/'
SCHEMA = {
    'M01': ['V1__init_schema.sql', 'V15__jdbc_sessions.sql', 'V16__public_postgres_counters.sql', 'V17__ai_request_nonces.sql', 'V18__ai_ingestion_jobs.sql'],
    'M02': ['V2__identity_and_organization.sql', 'V15__jdbc_sessions.sql'],
    'M03': ['V3__academic_structure.sql', 'V4__academic_integrity.sql'],
    'M04': ['V5__attendance_and_leave.sql'], 'M05': ['V6__grades_and_schedules.sql', 'V20__score_change_evidence.sql'],
    'M06': ['V7__public_content.sql'], 'M07': ['V8__library_and_administrative_requests.sql','V23__administrative_appointments.sql'],
    'M08': ['V9__learning_and_live_quiz.sql'],
    'M09': ['V10__youth_emulation_and_honors.sql', 'V12__attendance_branch_snapshot.sql', 'V19__emulation_request_id.sql'],
    'M10': ['V11__notifications_mail_and_statistics.sql', 'V16__public_postgres_counters.sql', 'V21__public_leadership_profiles.sql', 'V22__teacher_workload_targets.sql'],
    'M11': ['V13__knowledge_and_ai_feedback.sql', 'V17__ai_request_nonces.sql', 'V18__ai_ingestion_jobs.sql'],
    'M12': ['V14__model_releases.sql'], 'M13': ['V1__init_schema.sql'],
}
MODULE_NAMES = {
    'M01': 'Nền tảng native', 'M02': 'Tài khoản, tổ chức, phân quyền', 'M03': 'Học vụ và liên kết PH',
    'M04': 'Chuyên cần và đơn phép', 'M05': 'Điểm và lịch chuyên môn', 'M06': 'Cổng công khai và CMS',
    'M07': 'Thư viện và hồ sơ một cửa', 'M08': 'Bài tập, nhận xét, Quiz và tự luyện',
    'M09': 'Đoàn, thi đua, bảng vàng', 'M10': 'Thông báo, báo cáo, thống kê, audit, hồ sơ',
    'M11': 'Tri thức và trợ lý', 'M12': 'Nghiên cứu định tuyến', 'M13': 'Tích hợp và bàn giao',
}


def csv_rows(path):
    with path.open(encoding='utf-8-sig', newline='') as stream: return list(csv.DictReader(stream))


def api_inventory():
    inventory = {}
    for file in (ROOT / JAVA).rglob('*.java'):
        source = file.read_text(encoding='utf-8')
        if '@RestController' not in source: continue
        prefix = re.search(r'@RequestMapping\(\s*"([^"]+)"', source)
        prefix = prefix[1] if prefix else ''
        for match in re.finditer(r'@(Get|Post|Put|Patch|Delete)Mapping(?:\((.*?)\))?', source, re.S):
            paths = re.findall(r'"(/[^"\n]*)"', match[2] or '') or ['']
            for path in paths:
                route = re.sub(r'\{[^}]+\}', '{}', match[1].upper() + ' ' + prefix + path)
                inventory.setdefault(route, []).append(f'{file.relative_to(ROOT).as_posix()}:{source[:match.start()].count(chr(10))+1}')
    return inventory


def matches_api(requirement, route):
    left, right = requirement.split('/'), route.split('/')
    return len(left) == len(right) and all(a == b or b == '{}' for a, b in zip(left, right))


def build():
    features = {r['id']: r for r in csv_rows(OLD / 'C-FEATURE-CATALOG.csv')}
    tests = {r['id']: r for r in csv_rows(OLD / 'C-TEST-CATALOG.csv')}
    previous = csv_rows(OLD / 'B-FEATURE-TRACE.csv')
    assert len(features) == len(tests) == len(previous) == 144
    assert {r['feature_id'] for r in previous} == features.keys()
    inventory = api_inventory()
    app = (ROOT / 'frontend/src/App.tsx').read_text(encoding='utf-8')
    ui_routes = {'/' + p.lstrip('/') for p in re.findall(r'<Route\s+path="([^"]+)"', app)} | {'/'}
    result, used_tests = [], set()
    for old in previous:
        feature_id, module = old['feature_id'], old['module']
        assert old['feature_name'] == features[feature_id]['title']
        related = re.findall(r'TC-M\d+-\d+', old['test_id'])
        assert related and set(related) <= tests.keys()
        used_tests.update(related)
        api = old['api']
        api = api.replace('/schedules/TEACHING', '/schedules/teaching').replace('/schedules/LESSON', '/schedules/lesson-plans').replace('/schedules/PROCTOR', '/schedules/proctoring').replace('/schedules/EXECUTIVE', '/schedules/executive')
        refs = [re.sub(r':\d+(?:-\d+)?$', '', ref.strip()) for ref in old['source_refs'].split(';') if ref.strip()]
        refs = ['infra/scripts/native-demo.ps1' if ref == 'infra/compose.yaml' else ref for ref in refs]
        native = features[feature_id]['title']
        note = 'Liên kết yêu cầu và code hiện hành; không gán method test cũ thành PASS của workflow.'
        state, gate = 'CODE_REFERENCED', 'Chưa suy từ tham chiếu code thành nghiệm thu đầy đủ; xem tiêu chí TC và bằng chứng C-WEB-RC.'
        if feature_id == 'FEAT-M01-01':
            native = 'Monorepo và launcher PostgreSQL/Mailpit/Java/frontend native'; api = 'N/A: native launcher'
        if feature_id == 'FEAT-M01-03':
            native = 'Session JDBC, nonce/counter/ingestion queue PostgreSQL thay Redis/RQ'; api = 'N/A: SQL infrastructure'
            refs = ['infra/scripts/native-demo.ps1', JAVA+'core/security/SecurityConfig.java', 'ai-service/app/security.py', 'ai-service/app/worker.py']
        if feature_id == 'FEAT-M01-04':
            native = 'Local UUID file storage và Mailpit native; MinIO adapter tùy chọn'
            refs = [JAVA+'core/storage/LocalFileStorageService.java', 'infra/scripts/native-demo.ps1']
        if feature_id == 'FEAT-M01-05':
            native = 'Same-origin proxy của Vite preview/development tới Java'; api = 'N/A: proxy /api và /actuator'
            refs = ['frontend/vite.config.ts', 'infra/scripts/native-demo.ps1']
        if feature_id == 'FEAT-M03-05': note = 'Ngừng theo dõi bằng enrollment status, giữ lịch sử; không xóa vật lý hồ sơ.'
        if feature_id == 'FEAT-M05-10':
            refs += ['frontend/src/pages/portal/ScheduleWeek.tsx', 'frontend/src/pages/portal/scheduleWeekData.ts']
            note = 'Lịch tuần/lớp từ sự kiện có ngày và API có quyền; không phải timetable lặp tự sinh.'
        if 'TC-M05-05' in related:
            refs += [JAVA+'core/storage/FileController.java', JAVA+'modules/grading/service/GradeService.java']
            note = 'R3 thêm evidence_file_id private PDF/ảnh; kiểm chủ tệp khi gửi, reviewer theo quyền học vụ tải sau liên kết, dữ liệu cũ giữ null; HTTP/UI upload→duyệt thật đạt.'
        if feature_id == 'FEAT-M05-09':
            refs += [JAVA+'modules/notification/service/NotificationDispatcher.java', JAVA+'core/outbox/OutboxEventRepository.java']
            note = 'Sự kiện PROCTORING_ASSIGNED kiểm version hiện hành, chỉ gửi teacher active còn vai trò; deeplink mở tab Coi thi/tuần VN, F5 giữ; bỏ sự kiện cũ sau đổi phân công.'
        if feature_id == 'FEAT-M06-14': note = 'Upsert và ẩn/hiện danh mục; nội dung/media public cùng kiểm category.active; không hard delete lịch sử.'
        if feature_id == 'FEAT-M06-11':
            note = 'R7 tìm theo title/summary bằng API thật, tô sáng từ khóa literal; q/category/page/article lưu URL, F5/Back khôi phục; các khối trang chủ dùng một modal chi tiết. Unit/UI hẹp đạt, không coi là benchmark tốc độ.'
        if feature_id in ('FEAT-M07-04','FEAT-M07-07'):
            note = 'R7 V23 ngày hẹn trả nullable và snapshot từng phản hồi; cán bộ đặt/đổi/bỏ ngày hẹn với version, không đặt lùi ngày mới. Người giữ mã thấy cán bộ hiện hành, ngày hẹn và timeline note/status/date; DTO không trả ID nội bộ/contact/hash/file. HTTP/SQL/UI hẹp đạt; không có endpoint public liệt kê.'
        if feature_id == 'FEAT-M07-08':
            api = 'N/A: dữ liệu DEMO tĩnh, chưa có API lịch tiếp công dân'
            refs = ['frontend/src/pages/ContactPage.tsx', 'frontend/src/data/demoData.ts']
            state = 'DEMO_STATIC_CONTENT'; gate = 'Thông tin/lịch thực tế cần nhà trường xác nhận; không gán lịch công tác thành lịch tiếp dân.'
        if feature_id == 'FEAT-M08-01':
            note = 'deadline OPEN/OVERDUE lọc trước pagination/count; thống kê studentCount/submittedCount/gradedCount, kiểm HTTP và UI hẹp12/11.'
        if feature_id == 'FEAT-M08-02':
            note = 'Tạo bài trả HTTP201; danh sách người nhận snapshot khi giao, không lấy roster lớp hiện tại thay lịch sử.'
        if feature_id == 'FEAT-M08-03':
            api = 'GET /api/v1/teacher/assignments/{id}/submissions; GET /api/v1/teacher/assignments/{id}/roster'
            note = 'Roster có cả chưa nộp và bài nộp; giáo viên có quyền được xem, HS/PH không truy cập cả lớp.'
        if feature_id == 'FEAT-M08-05':
            note = 'status/subjectId/deadline lọc ở server trước pagination; UI có đếm ngược từng giây. Kiểm tra hẹp12/11, không suy ra toàn bộ M08 đã đạt.'
        if feature_id == 'FEAT-M10-01':
            api = 'GET /api/v1/dashboard; GET /api/v1/principal/overview; GET /api/v1/principal/summary'
            refs += [JAVA+'modules/reporting/service/ReportService.java','frontend/src/pages/portal/PrincipalOverview.tsx','frontend/src/pages/portal/PortalDashboardPage.tsx','frontend/src/pages/portal/ContentPage.tsx']
            note = 'R6 tổng quan BGH: chuyên cần theo học kỳ, nhóm điểm mô phỏng từ điểm công bố, tách chưa có điểm/0, nội dung IN_REVIEW toàn trường với tổng và 10 bản gửi trước. Liên kết mở đúng bản để đọc/xử lý, giữ F5; API summary chỉ BGH global. HTTP/SQL/UI riêng đạt, không suy ra toàn bộ M10 hoặc full regression.'
        if feature_id == 'FEAT-M10-02':
            refs += [JAVA+'modules/notification/service/NotificationDispatcher.java', JAVA+'core/outbox/OutboxEventRepository.java']
            note = 'Xuất bản ANNOUNCEMENT phát sự kiện riêng; gửi inbox cán bộ/HS active, kiểm revision/hiệu lực trước gửi. HTTP/SQL/UI riêng đạt; không hồi gửi lịch sử.'
        if feature_id == 'FEAT-M10-04':
            api = 'GET /api/v1/principal/teachers; PUT /api/v1/principal/teachers/{id}/workload-target; DELETE /api/v1/principal/teachers/{id}/workload-target'
            refs += [JAVA+'modules/reporting/service/TeacherWorkloadService.java','frontend/src/pages/portal/TeacherWorkloads.tsx']
            note = 'R4 cấu hình mục tiêu/độ dài tiết theo GV/năm; quy đổi thời lượng lịch TEACHING và so đủ/thiếu/vượt, hiện tổ công tác. Chưa cấu hình giữ null; không tự gán định mức pháp định hoặc xác nhận thực dạy. API/SQL/UI và version sau bỏ/tạo lại đạt.'
        if feature_id == 'FEAT-M10-06':
            note = 'Phổ điểm bốn khoảng + tỷ lệ + trung bình điểm thành phần đã công bố, lọc học kỳ/lớp/môn/loại kiểm tra; đối chiếu dữ liệu thô thật. Không dùng làm xếp loại học bạ chính thức.'
        if feature_id == 'FEAT-M10-07':
            note = 'Inbox/read-count/chặn đọc người khác và mở đúng deeplink bài công khai đã kiểm HTTP/UI; link bài thu hồi404, thông báo chỉ chứa lời nhắc chung.'
        if feature_id == 'FEAT-M10-11':
            refs += [JAVA+'core/audit/AuditService.java', 'frontend/src/pages/portal/ReportsPage.tsx']
            note = 'Modal vai trò/IP/payload; dữ liệu trước/sau mới cho sửa điểm/điểm danh/duyệt đơn/đổi quyền; admin kỹ thuật bị ẩn payload nghiệp vụ ở API. Không bổ sung ngược dữ liệu lịch sử thiếu.'
        if feature_id == 'FEAT-M10-12':
            api = 'GET /api/v1/auth/me; PUT /api/v1/auth/me; GET /api/v1/principal/public-profile; PUT /api/v1/principal/public-profile; GET /api/v1/public/leadership'
            refs += [JAVA+'modules/organization/service/PublicLeadershipService.java',JAVA+'modules/organization/controller/PublicLeadershipController.java','frontend/src/pages/portal/PublicProfileForm.tsx','frontend/src/pages/AboutPage.tsx']
            note = 'R4 hồ sơ công vụ riêng, BGH tự nhập/lưu nháp/công bố/ẩn; public GET chỉ chọn 5 trường công bố, không lấy account email/phone, loại tài khoản inactive/mất vai trò. Kiểm version, role revoke và UI guest đạt.'
        if feature_id == 'FEAT-M11-10':
            api = 'POST /api/v1/ai/personal-tools'
            refs = [JAVA+'modules/ai/PersonalToolsController.java', JAVA+'modules/ai/PersonalToolsService.java', 'frontend/src/pages/portal/PersonalRecords.tsx']
            native = 'Java allowlist GRADES/ATTENDANCE/SCHEDULE theo HS hoặc con VERIFIED, không gửi PII sang RAG'
        if module == 'M12':
            state = 'CODE_WAITING_REVIEWED_DATA'; gate = 'Người dùng chọn để nghiên cứu chờ duyệt; chưa checkpoint/release hoặc chỉ số thực nghiệm được nghiệm thu.'
        if feature_id == 'FEAT-M12-06': state = 'DRAFT_1200_PLUS_120_NOT_REVIEWED'
        if feature_id in {'FEAT-M11-06','FEAT-M11-07','FEAT-M11-08','FEAT-M11-09','FEAT-M11-11'}:
            gate = 'Local search/tools đã có; generation/quality RAG240 và mid-generation provider live còn chờ corpus/provider, không lấy search thay gate LLM.'
        if feature_id in {'FEAT-M13-03','FEAT-M13-04'}:
            state = 'LOAD_SCRIPT_NOT_MEASURED'; gate = 'Chưa đo benchmark; kiểm tra ngắn chức năng không chứng minh p95/tỷ lệ lỗi.'
        if feature_id == 'FEAT-M13-05':
            native = 'Backup/restore PostgreSQL + local files + manifest vào DB/root mới'
            refs = ['infra/scripts/backup.ps1', 'infra/scripts/restore-drill.ps1', 'infra/scripts/backup-common.ps1']
        if feature_id == 'FEAT-M13-06': note = 'Gói cài riêng đã ghi/tra hồ sơ và đọc/tải tệp khi AI endpoint không có; không phải benchmark tải.'
        if feature_id == 'FEAT-M13-07':
            native = 'Source native có manifest, DEMO seed và hướng dẫn; Docker chỉ lưu archive tham chiếu'
            refs += ['infra/scripts/package-web-source.py', 'docs/handover/WEB-BAN-GIAO-2026-11-12.md']
        api_refs = []
        for method, path in re.findall(r'(GET|POST|PUT|PATCH|DELETE)\s+(/[^\s,;]+)', api):
            normalized = re.sub(r'\{[^}]+\}', '{}', method + ' ' + path)
            matched = [key for key in inventory if matches_api(normalized, key)]
            if not matched: raise ValueError(feature_id + ' unknown API ' + normalized)
            api_refs.extend(ref for key in matched for ref in inventory[key])
        for ref in refs:
            if not (ROOT / ref).is_file(): raise ValueError(feature_id + ' missing source ' + ref)
        if old['ui_route'].startswith('/'):
            route_paths = re.findall(r'/[^ ,;]+', old['ui_route']) if old['ui_route'] != '/' else ['/']
            assert any(path in ui_routes for path in route_paths), (feature_id, old['ui_route'])
        schemas = [MIGRATION+file for file in SCHEMA[module]]
        if feature_id == 'FEAT-M11-10': schemas = [MIGRATION+file for file in ['V3__academic_structure.sql','V5__attendance_and_leave.sql','V6__grades_and_schedules.sql']]
        assert all((ROOT / path).is_file() for path in schemas)
        result.append({'feature_id': feature_id, 'feature_title': features[feature_id]['title'], 'module': module,
                       'module_name': MODULE_NAMES[module], 'related_test_ids': '; '.join(related),
                       'related_test_titles': '; '.join(tests[t]['title'] for t in related), 'ui_route': old['ui_route'],
                       'current_api': api, 'api_declaration_refs': '; '.join(sorted(set(api_refs))),
                       'source_files': '; '.join(dict.fromkeys(refs)), 'schema_migrations': '; '.join(schemas),
                       'owner_ticket': old['owner_ticket'], 'current_native_requirement': native,
                       'implementation_disposition': state, 'formal_acceptance': 'NOT_INFERRED_FROM_REFERENCES',
                       'remaining_gate': gate, 'review_note': note})
    assert used_tests == tests.keys()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / 'C-CURRENT-REQUIREMENTS.csv'
    with target.open('w', newline='', encoding='utf-8-sig') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(result[0])); writer.writeheader(); writer.writerows(result)
    summary = {'featureCount': len(result), 'testRequirementsReferenced': len(used_tests),
               'modules': dict(Counter(row['module'] for row in result)), 'apiDeclarationsChecked': len(inventory),
               'classification': dict(Counter(row['implementation_disposition'] for row in result)),
               'passClaimsCreated': 0, 'note': 'Reference audit only; does not validate test assertions or accept each feature.'}
    (OUTPUT/'C-CURRENT-REQUIREMENTS-SUMMARY.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == '__main__': build()
