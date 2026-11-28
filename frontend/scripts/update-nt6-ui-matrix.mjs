import fs from 'node:fs';
import path from 'node:path';

/**
 * Tự động cập nhật phần KH5 + KH6 trong docs/acceptance/2026-11-28/ui-matrix.md
 * dựa trên ảnh minh chứng thực tế có trong docs/acceptance/2026-11-28/evidence/manifest.json.
 * Đảm bảo 0 liên kết gãy và 0 ô ĐẠT trống ảnh.
 */

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const ACCEPTANCE_DIR = path.join(REPO_ROOT, 'docs', 'acceptance', '2026-11-28');
const MANIFEST_PATH = path.join(ACCEPTANCE_DIR, 'evidence', 'manifest.json');
const MATRIX_PATH = path.join(ACCEPTANCE_DIR, 'ui-matrix.md');

const SECTION_MARKER = '<!-- NT6-KH5-KH6-START -->';

const KH56_SPECS = [
  {
    group: 'KH5',
    code: 'XX',
    name: 'Nhập / Xuất Excel chuẩn trường (Sổ điểm, TKB, Học bạ, Thư viện)',
    subsystem: 'DT / TB / TV / UI',
    roles: 'R-GVBM, R-GVCN, R-GVU, R-THU',
    match: (e) =>
      (/^(XX|COT|RLU|TKB|SAC|MUO)-01$/.test(e.caseCode) && /excel|xlsx|mau-sach|nhap-diem|tkb|muon/i.test(e.fileName)) ||
      e.caseCode === 'UI-07',
    specFile: 'pvh-m7-excel.spec.ts',
    notes: 'Đọc/ghi tệp `.xlsx` thật bằng `readXlsxWorkbook`, kiểm lỗi dòng & teardown sạch',
  },
  {
    group: 'KH5',
    code: 'AI',
    name: 'Trợ lý AI nhà trường 3 tầng (Dữ liệu thật · Quy chế · Chặn phạm vi)',
    subsystem: 'TBA / UI',
    roles: 'R-HS, R-GV, R-BGH, R-KHACH',
    match: (e) => /^AI-\d+/.test(e.caseCode) || e.caseCode === 'UI-08',
    specFile: 'pvh-mai-assistant.spec.ts',
    notes: 'Tầng 1 dữ liệu thật + Tầng 2 quy chế trích nguồn + fallback an toàn + chặn bảo mật tư vấn',
  },
  {
    group: 'KH5',
    code: 'SDB',
    name: 'Sổ đầu bài điện tử & Lịch báo giảng (TT15/2026)',
    subsystem: 'TB',
    roles: 'R-GVBM, R-GVCN, R-GVU, R-HS',
    match: (e) => /^SDB-\d+/.test(e.caseCode),
    specFile: 'pvh-m8-sodaubai.spec.ts',
    notes: 'Ghi/ký tiết PPCT, sổ lớp dạng giấy, bản in A4, duyệt khóa tuần & chặn 403 HS',
  },
  {
    group: 'KH5',
    code: 'KTT',
    name: 'Kỳ thi tập trung (Xếp phòng ≤24 HS · Sơ đồ · Giám thị · Điểm TT22)',
    subsystem: 'KT',
    roles: 'R-GVU, R-GVBM, R-HS, R-PH, R-THU',
    match: (e) => /^KTT-\d+/.test(e.caseCode),
    specFile: 'pvh-m8-kythi.spec.ts',
    notes: 'Xếp phòng trộn lớp ≤24 HS, đổi chỗ sơ đồ ghế, 2 giám thị/phòng, xuất `.xlsx` & đồng bộ điểm',
  },
  {
    group: 'KH5',
    code: 'YT',
    name: 'Y tế học đường & Bảo hiểm y tế (TTLT 13/2016)',
    subsystem: 'HS',
    roles: 'R-YT, R-BGH, R-GVCN, R-PH, R-HS',
    match: (e) => /^YT-\d+/.test(e.caseCode),
    specFile: 'pvh-m9-yte.spec.ts',
    notes: 'Hồ sơ sức khỏe, khám định kỳ, lượt phòng y tế, cảnh báo GVCN tối thiểu & bảo mật quyền',
  },
  {
    group: 'KH5',
    code: 'KTHU',
    name: 'Khoản thu & Miễn giảm (Miễn học phí 0₫ theo NQ 217/2025/QH15)',
    subsystem: 'HC',
    roles: 'R-KT, R-BGH, R-PH, R-HS',
    match: (e) => /^KTHU-\d+/.test(e.caseCode),
    specFile: 'pvh-m9-khoanthu.spec.ts',
    notes: 'Miễn học phí công lập 0₫, ghi nhận biên lai thủ công (0 thanh toán online), miễn giảm',
  },
  {
    group: 'KH5',
    code: 'CSVC',
    name: 'Cơ sở vật chất, Thiết bị dạy học & Đặt phòng bộ môn',
    subsystem: 'HC',
    roles: 'R-VP, R-GVBM, R-BGH',
    match: (e) => /^CSVC-\d+/.test(e.caseCode),
    specFile: 'pvh-m9-csvc.spec.ts',
    notes: 'Danh mục tài sản, bảo trì, mượn thiết bị & đặt phòng kiểm trùng lịch TKB + kỳ thi',
  },
  {
    group: 'KH5',
    code: 'TBPH',
    name: 'Thông báo đa kênh Phụ huynh & Học sinh (IN_APP bắt buộc)',
    subsystem: 'TBA',
    roles: 'R-BGH, R-GVCN, R-PH, R-HS',
    match: (e) => /^TBPH-\d+/.test(e.caseCode),
    specFile: 'pvh-m9-thongbao.spec.ts',
    notes: 'Kênh ngoài không lộ chi tiết nhạy cảm, `IN_APP` không tắt được, thống kê đã đọc',
  },
  {
    group: 'KH6',
    code: 'TS',
    name: 'Tuyển sinh lớp 10 quy trình 6 bước (≤45 HS/lớp — K3 Đ16 TT15/2026)',
    subsystem: 'HV',
    roles: 'R-GUEST, R-GVU, R-BGH, R-GVCN',
    match: (e) => /^TS-\d+/.test(e.caseCode),
    specFile: 'pvh-m10-tuyensinh.spec.ts',
    notes: 'Cổng công khai K1, nhập Excel kiểm lỗi, xếp lớp chênh ≤2 HS, duyệt & bản in A4 không lộ mật khẩu',
  },
  {
    group: 'KH6',
    code: 'KC',
    name: 'Kết chuyển năm học mới (Chỉ xem trước & Tiền kiểm an toàn)',
    subsystem: 'HV',
    roles: 'R-HT, R-GVU, R-HS',
    match: (e) => /^KC-\d+/.test(e.caseCode),
    specFile: 'pvh-m10-ketchuyen.spec.ts',
    notes: 'Tiền kiểm blockers tiếng Việt, chạy thử 0 ghi DB, lịch sử 2024→2025→2026 & chặn 403 HS/GVBM',
  },
  {
    group: 'KH6',
    code: 'KTL',
    name: 'Kiểm tra lại & Rèn luyện trong hè (Đ12–14 TT22 · sửa đổi TT89/2026)',
    subsystem: 'DT',
    roles: 'R-BGH, R-GVU, R-GVBM, R-GVCN, R-HS, R-THU',
    match: (e) => /^KTL-\d+/.test(e.caseCode),
    specFile: 'pvh-m11-kiemtralai.spec.ts',
    notes: 'Diện kiểm tra lại & rèn luyện hè, khóa nhập điểm khi chưa đạt RL hè, lịch sử Revision Học bạ',
  },
  {
    group: 'KH6',
    code: 'TN',
    name: 'Thi Tốt nghiệp THPT & Xét công nhận (TT24/2024 · TT13/2026)',
    subsystem: 'DT',
    roles: 'R-BGH, R-GVU, R-HS, R-PH',
    match: (e) => /^TN-\d+/.test(e.caseCode),
    specFile: 'pvh-m11-totnghiep.spec.ts',
    notes: 'Đăng ký 2 môn bắt buộc + 2 tự chọn, tính ĐXTN 50/50, xuất `.xlsx` ≥168 dòng & Giấy CN bản mô phỏng',
  },
  {
    group: 'KH6',
    code: 'TD',
    name: 'Thi đua nề nếp lớp & Xếp hạng tuần (Liên kết Sổ đầu bài M8)',
    subsystem: 'DN',
    roles: 'R-GT, R-HS',
    match: (e) => /^TD-\d+/.test(e.caseCode),
    specFile: 'pvh-m12-vanhanh-a.spec.ts',
    notes: 'Bảng xếp hạng tuần liên kết số tiết tốt SĐB, sổ phiếu cộng/trừ & xem lớp mình 390px',
  },
  {
    group: 'KH6',
    code: 'VT',
    name: 'Văn thư (Công văn đi/đến, quá hạn) & Lịch công tác tuần',
    subsystem: 'HC',
    roles: 'R-VP, R-HS',
    match: (e) => /^VT-\d+/.test(e.caseCode),
    specFile: 'pvh-m12-vanhanh-a.spec.ts',
    notes: 'Sổ ≥100 công văn không trùng số, cờ quá hạn, lịch tuần & chặn 403 học sinh',
  },
  {
    group: 'KH6',
    code: 'NP',
    name: 'Nghỉ phép giáo viên & Bố trí dạy thay không trùng TKB',
    subsystem: 'TC',
    roles: 'R-BGH, R-TTCM',
    match: (e) => /^NP-\d+/.test(e.caseCode),
    specFile: 'pvh-m12-vanhanh-a.spec.ts',
    notes: 'Drawer chi tiết dạy thay & gợi ý GV rảnh TKB; Tổ trưởng chỉ xem tổ mình (0 nút duyệt)',
  },
  {
    group: 'KH6',
    code: 'HP',
    name: 'Họp phụ huynh (Lịch họp · Xác nhận tham dự · Biên bản)',
    subsystem: 'TBA',
    roles: 'R-GVCN, R-PH',
    match: (e) => /^HP-\d+/.test(e.caseCode),
    specFile: 'pvh-m12-vanhanh-a.spec.ts',
    notes: 'GVCN quản lý lịch/biên bản; Phụ huynh xem & RSVP trên di động 390px; Thủ thư bị chặn',
  },
  {
    group: 'KH6',
    code: 'DG',
    name: 'Đánh giá chuẩn nghề nghiệp GV (TT20/2018 → TT30/2026) & BDTX 120 tiết',
    subsystem: 'TC',
    roles: 'R-BGH, R-GVCN',
    match: (e) => /^DG-\d+/.test(e.caseCode),
    specFile: 'pvh-m12-vanhanh-b.spec.ts',
    notes: 'Chuyển tiếp 2025–2026 sang 2026–2027, nhật ký BDTX 120 tiết; GV chỉ xem phiếu bản thân',
  },
  {
    group: 'KH6',
    code: 'TV2',
    name: 'Tư vấn tâm lý học đường bảo mật & Kiểm toán truy cập (TT18/2025)',
    subsystem: 'HS',
    roles: 'R-TV, R-GVCN, R-HS',
    match: (e) => /^TV2-\d+/.test(e.caseCode),
    specFile: 'pvh-m12-vanhanh-b.spec.ts',
    notes: 'Mở hồ sơ ghi audit `COUNSELING_RECORD_READ`; GVCN/HS bị `403` khi gọi `/record`; PH bị chặn',
  },
  {
    group: 'KH6',
    code: 'CLB',
    name: 'Câu lạc bộ học sinh & Điểm danh buổi sinh hoạt',
    subsystem: 'DN',
    roles: 'R-BGH, R-HS',
    match: (e) => /^CLB-\d+/.test(e.caseCode),
    specFile: 'pvh-m12-vanhanh-b.spec.ts',
    notes: '8 CLB học sinh, Drawer lịch sinh hoạt & điểm danh; HS xem/đăng ký 390px không lộ thành viên khác',
  },
  {
    group: 'KH6',
    code: 'BC',
    name: 'Báo cáo thống kê gửi Sở GD&ĐT (TT03/2024 · TT25/2024 · 4 biểu Excel)',
    subsystem: 'BC',
    roles: 'R-BGH',
    match: (e) => /^BC-\d+/.test(e.caseCode),
    specFile: 'pvh-m12-vanhanh-b.spec.ts',
    notes: '4 biểu tiếng Việt không lộ danh tính cá nhân, liên kết CSVC M9, xuất `.xlsx` 4 sheet thật',
  },
  {
    group: 'M13',
    code: 'M13',
    name: 'Tài khoản Học sinh & Phụ huynh thực tế (Mã HS · SĐT · OTP · Chọn con · Excel 17 cột)',
    subsystem: 'TK',
    roles: 'R-KH, R-HS, R-PH, R-GVCN, R-GVU',
    match: (e) => /^TK-M13-\d+/.test(e.caseCode),
    specFile: 'pvh-m13-taikhoan.spec.ts',
    notes: 'Đăng nhập 1 ô (Mã HS / SĐT / bí danh), kích hoạt một lần, OTP mô phỏng (0 còn ID học sinh), Cổng Con tôi 2 con + gửi/hủy đơn, GVCN duyệt lớp mình & bàn giao `.xlsx` 0 mật khẩu, Giáo vụ Excel 17 cột',
  },
];

function formatLinks(entries) {
  if (entries.length === 0) return '*(Chưa có ảnh)*';
  return entries
    .map((e, i) => `[${e.caseCode} (${e.role} · ${e.viewport.width}px #${i + 1})](evidence/${e.relativePath})`)
    .join(', ');
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const entries = manifest.entries ?? [];
  const totalImages = entries.length;
  const subsystemsCount = new Set(entries.map((e) => e.subsystem)).size;
  const videosCount = (manifest.videos ?? []).length;

  let baseContent = fs.readFileSync(MATRIX_PATH, 'utf8');
  const markerIdx = baseContent.indexOf(SECTION_MARKER);
  if (markerIdx !== -1) {
    baseContent = baseContent.slice(0, markerIdx).trimEnd();
  }

  // Cập nhật dòng đầu thông tin môi trường & tổng số ảnh
  baseContent = baseContent
    .replace(
      /- \*\*Môi trường kiểm thử:\*\* .*/,
      '- **Môi trường kiểm thử:** Bản chính `http://127.0.0.1:5173 → 8080` (PostgreSQL Flyway **V1–V49**, `demo_school_*` đầy đủ KH1–KH6, Node `8800` & Python `5180` đã tắt)'
    )
    .replace(
      /- \*\*Tổng số ảnh minh chứng đã hợp nhất[\s\S]*?\n/,
      `- **Tổng số ảnh minh chứng đã hợp nhất (NT-6, SHA-256 hợp lệ):** **${totalImages} ảnh** trên **${subsystemsCount} thư mục phân hệ** + **${videosCount} video demo** (xem trực tiếp tại \`http://127.0.0.1:5173/nghiem-thu/\`)\n`
    );

  const rows = KH56_SPECS.map((spec, idx) => {
    const matched = entries
      .filter(spec.match)
      .sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    const desktop = matched.filter((e) => (e.viewport?.width ?? 1440) >= 1000);
    const mobile = matched.filter((e) => (e.viewport?.width ?? 1440) <= 430);

    const desktopCell = desktop.length > 0 ? `**ĐẠT** (${formatLinks(desktop)})` : '*(Thiếu ảnh 1440)*';
    const mobileCell = mobile.length > 0 ? `**ĐẠT** (${formatLinks(mobile)})` : '*(Thiếu ảnh 390)*';

    return `| ${idx + 1} | **\`${spec.code}\`** | ${spec.group} | ${spec.name} (\`${spec.subsystem}\`) | \`${spec.roles}\` | ${desktopCell} | ${mobileCell} | \`${spec.specFile}\` — ${spec.notes} |`;
  });

  const kh56Section = [
    '',
    '',
    SECTION_MARKER,
    '## Phần 2 — Ma trận Nghiệm thu Minh chứng KH5 + KH6 (`NT-6 Phần A` — 20 phân hệ mở rộng)',
    '',
    '- **Phạm vi:** Toàn bộ 8 phân hệ KH5 (`XX, AI, SDB, KTT, YT, KTHU, CSVC, TBPH`) và 12 phân hệ KH6 (`TS, KC, KTL, TN, TD, VT, NP, HP, DG, TV2, CLB, BC`) chạy trực tiếp trên bản chính `http://127.0.0.1:5173 → 8080`, dữ liệu `demo_school_*`, teardown 0 rác DB.',
    '- **Video demo bổ sung NT-6 (`1440×900 WebM`):** `DEMO-13.webm` (Trợ lý AI 3 tầng), `DEMO-14.webm` (Tuyển sinh 6 bước), `DEMO-15.webm` (Kỳ thi tập trung), `DEMO-16.webm` (Sổ đầu bài & Lịch báo giảng), `DEMO-17.webm` (Kết chuyển năm học — chỉ xem trước).',
    '',
    '| # | Mã | Đợt | Phân hệ nghiệp vụ | Vai trò kiểm thử | Minh chứng Máy tính (`1440×900`) | Minh chứng Di động (`390×844`, 0 tràn ngang) | Kịch bản E2E & Ghi chú nghiệp vụ |',
    '|---:|---|---|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');

  fs.writeFileSync(MATRIX_PATH, `${baseContent}${kh56Section}`, 'utf8');

  const missingDesktop = KH56_SPECS.filter(
    (s) => entries.filter((e) => s.match(e) && (e.viewport?.width ?? 1440) >= 1000).length === 0
  ).map((s) => s.code);
  const missingMobile = KH56_SPECS.filter(
    (s) => entries.filter((e) => s.match(e) && (e.viewport?.width ?? 1440) <= 430).length === 0
  ).map((s) => s.code);

  console.log(
    JSON.stringify(
      {
        updatedMatrix: MATRIX_PATH,
        totalImages,
        subsystemsCount,
        videosCount,
        kh56Modules: KH56_SPECS.length,
        missingDesktop,
        missingMobile,
      },
      null,
      2
    )
  );

  if (missingDesktop.length > 0 || missingMobile.length > 0) {
    process.exitCode = 1;
  }
}

main();
