import type {
  AdmissionApplication,
  AdmissionApplicationStatus,
  AdmissionCampaignStatus,
  AdmissionNewsType,
  CandidateGender,
  PlacementClassGroup,
  PlacementPlanStatus,
  SyncExecutionStatus,
} from './types';

/** Trần sĩ số mỗi lớp THPT theo khoản 3 Điều 16 Điều lệ trường (Thông tư 15/2026/TT-BGDĐT) & điều kiện duyệt #3 */
export const MAX_CLASS_SIZE = 45;

/** Độ lệch sĩ số tối đa giữa các lớp theo hợp đồng M10 */
export const MAX_CLASS_SIZE_DIFF = 2;

export const CAMPAIGN_STATUS_LABELS: Record<AdmissionCampaignStatus, string> = {
  OPEN: 'Đang tiếp nhận & xác nhận nhập học',
  PLACEMENT: 'Đang xếp lớp dự kiến',
  APPROVED: 'Ban Giám hiệu đã phê duyệt xếp lớp',
  COMPLETED: 'Đã hoàn tất tiếp nhận đầu năm',
};

export const CAMPAIGN_STATUS_COLORS: Record<AdmissionCampaignStatus, string> = {
  OPEN: 'blue',
  PLACEMENT: 'geekblue',
  APPROVED: 'lime',
  COMPLETED: 'success',
};

export const APPLICATION_STATUS_LABELS: Record<AdmissionApplicationStatus, string> = {
  TRUNG_TUYEN: 'Trúng tuyển (chờ hoàn tất hồ sơ)',
  DA_NHAP_HOC: 'Đã nhập học chính thức',
  KHONG_NHAP_HOC: 'Không nhập học / Rút hồ sơ',
};

export const APPLICATION_STATUS_COLORS: Record<AdmissionApplicationStatus, string> = {
  TRUNG_TUYEN: 'gold',
  DA_NHAP_HOC: 'success',
  KHONG_NHAP_HOC: 'error',
};

export const PLACEMENT_STATUS_LABELS: Record<PlacementPlanStatus, string> = {
  DRAFT: 'Bản nháp xếp lớp (Chờ duyệt)',
  APPROVED: 'Ban Giám hiệu đã phê duyệt công bố',
  COMPLETED: 'Đã hoàn tất ghi biên chế lớp',
};

export const PLACEMENT_STATUS_COLORS: Record<PlacementPlanStatus, string> = {
  DRAFT: 'processing',
  APPROVED: 'success',
  COMPLETED: 'green',
};

export const SYNC_STATUS_LABELS: Record<SyncExecutionStatus, string> = {
  SUCCESS: 'Đồng bộ thành công',
  PARTIAL: 'Đồng bộ có bỏ qua bản ghi trùng/lỗi',
  FAILED: 'Đồng bộ thất bại',
};

export const SYNC_STATUS_COLORS: Record<string, string> = {
  SUCCESS: 'success',
  PARTIAL: 'warning',
  FAILED: 'error',
};

export const NEWS_TYPE_LABELS: Record<AdmissionNewsType, string> = {
  ANNOUNCEMENT: 'Thông báo chung',
  SCHEDULE: 'Lịch tuyển sinh',
  QUOTA: 'Chỉ tiêu lớp 10',
  CUTOFF: 'Điểm chuẩn các năm',
};

export const NEWS_TYPE_COLORS: Record<AdmissionNewsType, string> = {
  ANNOUNCEMENT: 'blue',
  SCHEDULE: 'cyan',
  QUOTA: 'geekblue',
  CUTOFF: 'gold',
};

export const GENDER_LABELS: Record<CandidateGender, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
};

export const CHECKLIST_ITEM_LABELS = {
  transcript: 'Học bạ THCS (bản chính)',
  birthCertificate: 'Giấy khai sinh (bản sao trích lục hợp lệ)',
  graduationCertificate: 'Giấy chứng nhận tốt nghiệp THCS tạm thời',
  photo: '04 ảnh thẻ cỡ 3×4 (chụp không quá 6 tháng)',
} as const;

export const DECLINE_REASON_SUGGESTIONS: string[] = [
  'Nhập học trường THPT chuyên / trường ngoài công lập khác',
  'Gia đình chuyển nơi cư trú sang địa phương khác',
  'Quá thời hạn xác nhận nhập học theo quy định của Sở GD&ĐT',
  'Phụ huynh có đơn xin rút hồ sơ vì lý do sức khỏe / cá nhân',
];

export const SPECIALIZATION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'ANH_CHI_EM_CUNG_KHOA', label: 'Anh/chị/em ruột cùng khóa' },
  { value: 'HO_TRO_Y_TE_VAN_DONG', label: 'Hỗ trợ y tế / vận động (ưu tiên phòng tầng trệt)' },
  { value: 'HO_TRO_HOA_NHAP', label: 'Hỗ trợ tâm lý / giáo dục hòa nhập' },
  { value: 'CHUYEN_DE_KHTN', label: 'Cụm chuyên đề Toán – Lý – Hóa' },
  { value: 'CHUYEN_DE_KHXH', label: 'Cụm chuyên đề Văn – Sử – Địa' },
];

export const DEFAULT_CT2018_OFFERS = [
  {
    combinationCode: 'TH1-KHTN',
    combinationName: 'Tổ hợp 1 — KHTN (Lý · Hóa · Sinh · Tin)',
    subjects: ['Vật lý', 'Hóa học', 'Sinh học', 'Tin học'],
    quota: 45,
    specializationCodes: ['CHUYEN_DE_KHTN'],
  },
  {
    combinationCode: 'TH2-KHTN-CN',
    combinationName: 'Tổ hợp 2 — KHTN & Công nghệ (Lý · Hóa · Tin · Công nghệ)',
    subjects: ['Vật lý', 'Hóa học', 'Tin học', 'Công nghệ'],
    quota: 45,
    specializationCodes: ['CHUYEN_DE_KHTN'],
  },
  {
    combinationCode: 'TH3-KHXH',
    combinationName: 'Tổ hợp 3 — KHXH (Địa · KT&PL · Tin · Công nghệ)',
    subjects: ['Địa lý', 'Giáo dục KT&PL', 'Tin học', 'Công nghệ'],
    quota: 45,
    specializationCodes: ['CHUYEN_DE_KHXH'],
  },
  {
    combinationCode: 'TH4-KHXH-NN',
    combinationName: 'Tổ hợp 4 — KHXH & Sinh (Địa · KT&PL · Sinh · Tin)',
    subjects: ['Địa lý', 'Giáo dục KT&PL', 'Sinh học', 'Tin học'],
    quota: 45,
    specializationCodes: ['CHUYEN_DE_KHXH'],
  },
] as const;

export const COMBINATION_CATALOG_MAP: Record<string, { name: string; subjects: string[] }> =
  Object.fromEntries(
    DEFAULT_CT2018_OFFERS.map((o) => [o.combinationCode, { name: o.combinationName, subjects: [...o.subjects] }])
  );

function isRawTechnicalCode(value: string): boolean {
  return /^[A-Z0-9_]+$/.test(value.trim());
}

/**
 * Ưu tiên dùng `statusLabel` tiếng Việt do backend trả về; nếu rỗng hoặc là mã thô thì tra từ điển dự phòng.
 */
function resolveVietnameseLabel(
  code: string | null | undefined,
  backendLabel: string | null | undefined,
  fallbackDict: Record<string, string>,
  defaultText: string
): string {
  if (backendLabel && backendLabel.trim() && !isRawTechnicalCode(backendLabel)) {
    return backendLabel.trim();
  }
  if (!code) return defaultText;
  const normalized = code.trim().toUpperCase();
  if (fallbackDict[normalized]) {
    return fallbackDict[normalized];
  }
  return isRawTechnicalCode(code) ? defaultText : code;
}

export function formatCampaignStatus(
  status: AdmissionCampaignStatus | string | null | undefined,
  statusLabel?: string | null
): string {
  return resolveVietnameseLabel(status, statusLabel, CAMPAIGN_STATUS_LABELS, 'Đang xử lý');
}

export function formatApplicationStatus(
  status: AdmissionApplicationStatus | string | null | undefined,
  statusLabel?: string | null
): string {
  return resolveVietnameseLabel(status, statusLabel, APPLICATION_STATUS_LABELS, 'Đang cập nhật');
}

export function formatPlacementStatus(
  status: PlacementPlanStatus | string | null | undefined,
  statusLabel?: string | null
): string {
  return resolveVietnameseLabel(status, statusLabel, PLACEMENT_STATUS_LABELS, 'Chưa khởi tạo');
}

export function formatSyncStatus(
  status: SyncExecutionStatus | string | null | undefined,
  statusLabel?: string | null
): string {
  return resolveVietnameseLabel(status, statusLabel, SYNC_STATUS_LABELS, 'Đã ghi nhận');
}

export function formatNewsType(
  type: AdmissionNewsType | string | null | undefined,
  typeLabel?: string | null
): string {
  return resolveVietnameseLabel(type, typeLabel, NEWS_TYPE_LABELS, 'Thông tin tuyển sinh');
}

export function formatCombinationName(code: string | null | undefined, explicitName?: string | null): string {
  if (explicitName && explicitName.trim()) return explicitName.trim();
  if (!code) return '—';
  return COMBINATION_CATALOG_MAP[code]?.name ?? code;
}

export function formatGender(gender: CandidateGender | string | null | undefined): string {
  if (!gender) return '—';
  const upper = gender.trim().toUpperCase();
  if (upper === 'MALE' || upper === 'NAM' || upper === 'M') return GENDER_LABELS.MALE;
  if (upper === 'FEMALE' || upper === 'NU' || upper === 'NỮ' || upper === 'F') {
    return GENDER_LABELS.FEMALE;
  }
  return isRawTechnicalCode(gender) ? '—' : gender;
}

export function formatSpecialization(code: string | null | undefined): string {
  if (!code) return '—';
  const matched = SPECIALIZATION_OPTIONS.find((opt) => opt.value === code);
  if (matched) return matched.label;
  return isRawTechnicalCode(code) ? 'Đăng ký chuyên đề / ưu tiên' : code;
}

export function formatScore(score: number | null | undefined): string {
  if (typeof score !== 'number' || Number.isNaN(score)) return '—';
  return score.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatDateVi(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '—';
  const trimmed = isoOrDate.trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTimeVi(iso: string | null | undefined): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Khử hoàn toàn ký tự đặc biệt HTML trước khi dựng `<iframe srcDoc>` xem trước bản in A4 (chống XSS 100%).
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Dựng HTML chuẩn khổ A4 (`format=print`) cho danh sách lớp 10 đầu năm học.
 * TUYỆT ĐỐI KHÔNG chứa mật khẩu dạng rõ (Điều kiện duyệt #4).
 */
export function buildClassRosterPrintHtml(
  classes: PlacementClassGroup[],
  applicationsById: Map<number, AdmissionApplication>,
  campaignTitle: string,
  intakeYear: number
): string {
  const safeCampaignTitle = escapeHtml(campaignTitle);
  const academicYearLabel = `${intakeYear}–${intakeYear + 1}`;

  const sectionsHtml = classes
    .map((cls, idx) => {
      const students = cls.applicationIds
        .map((appId) => applicationsById.get(appId))
        .filter((s): s is AdmissionApplication => Boolean(s));

      const rowsHtml = students
        .map(
          (s, rIdx) => `
            <tr>
              <td style="text-align:center;">${escapeHtml(rIdx + 1)}</td>
              <td><code>${escapeHtml(s.studentCode || s.applicationCode)}</code></td>
              <td><strong>${escapeHtml(s.fullName)}</strong></td>
              <td style="text-align:center;">${escapeHtml(formatDateVi(s.birthDate))}</td>
              <td style="text-align:center;">${escapeHtml(formatGender(s.gender))}</td>
              <td>${escapeHtml(s.middleSchool)}</td>
              <td style="text-align:right;">${escapeHtml(formatScore(s.totalScore))}</td>
              <td>${escapeHtml(cls.combinationCode)}</td>
            </tr>`
        )
        .join('');

      const pageBreak = idx < classes.length - 1 ? 'page-break-after: always;' : '';
      const comboName = formatCombinationName(cls.combinationCode, cls.combinationName);

      return `
        <section style="padding: 8mm 6mm; ${pageBreak}">
          <div style="display:flex; justify-content:space-between; margin-bottom:12px; font-size:12px;">
            <div style="text-align:center;">
              <div>SỞ GIÁO DỤC VÀ ĐÀO TẠO TP. HỒ CHÍ MINH</div>
              <strong>TRƯỜNG THPT PHAN VĂN HỚN</strong>
            </div>
            <div style="text-align:center;">
              <strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong>
              <div>Độc lập - Tự do - Hạnh phúc</div>
            </div>
          </div>

          <h1 style="text-align:center; font-size:17px; margin:12px 0 4px; text-transform:uppercase;">
            DANH SÁCH HỌC SINH LỚP ${escapeHtml(cls.className)} — NĂM HỌC ${escapeHtml(academicYearLabel)}
          </h1>
          <p style="text-align:center; margin:0 0 12px; font-size:12.5px; color:#334155;">
            ${safeCampaignTitle} · Tổ hợp: <strong>${escapeHtml(cls.combinationCode)} (${escapeHtml(comboName)})</strong>
            · GVCN: <strong>${escapeHtml(cls.teacherName || 'Chưa phân công')}</strong>
            · Sĩ số: <strong>${escapeHtml(students.length || cls.size)} học sinh</strong>
          </p>

          <table>
            <thead>
              <tr>
                <th style="width:38px;">STT</th>
                <th style="width:110px;">Mã học sinh</th>
                <th>Họ và tên học sinh</th>
                <th style="width:88px;">Ngày sinh</th>
                <th style="width:62px;">Giới tính</th>
                <th style="width:165px;">Trường THCS</th>
                <th style="width:68px;">Điểm XT</th>
                <th style="width:92px;">Tổ hợp</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div style="display:flex; justify-content:space-between; margin-top:22px; font-size:12.5px;">
            <div style="text-align:center; width:45%;">
              <strong>GIÁO VỤ LẬP BẢNG</strong>
              <div style="margin-top:48px; font-style:italic; color:#64748B;">(Ký và ghi rõ họ tên)</div>
            </div>
            <div style="text-align:center; width:45%;">
              <strong>TM. BAN GIÁM HIỆU DUYỆT</strong>
              <div style="margin-top:48px; font-style:italic; color:#64748B;">(Ký tên, đóng dấu)</div>
            </div>
          </div>
        </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Danh sách lớp 10 đầu năm — ${safeCampaignTitle}</title>
  <style>
    body { font-family: "Times New Roman", Arial, serif; color: #0f172a; margin: 0; background: #ffffff; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { border: 1px solid #334155; padding: 5px 7px; }
    th { background: #f1f5f9; text-align: center; }
    @media print { @page { size: A4 portrait; margin: 10mm; } }
  </style>
</head>
<body>
  ${sectionsHtml}
</body>
</html>`;
}

/**
 * Dựng HTML thẻ học sinh (`format=cards`) theo Điều kiện duyệt #4:
 * Thẻ HS in CHỈ có mã HS + họ tên + lớp (tuyệt đối không có mật khẩu hay dữ liệu nhạy cảm).
 */
export function buildStudentCardsPrintHtml(
  classes: PlacementClassGroup[],
  applicationsById: Map<number, AdmissionApplication>,
  campaignTitle: string
): string {
  const safeTitle = escapeHtml(campaignTitle);
  const cardsHtml = classes
    .flatMap((cls) =>
      cls.applicationIds
        .map((appId) => applicationsById.get(appId))
        .filter((s): s is AdmissionApplication => Boolean(s))
        .map(
          (s) => `
          <div class="student-card">
            <div class="card-school">TRƯỜNG THPT PHAN VĂN HỚN</div>
            <div class="card-name">${escapeHtml(s.fullName)}</div>
            <div class="card-meta">Mã HS: <code>${escapeHtml(s.studentCode || s.applicationCode)}</code></div>
            <div class="card-meta">Lớp: <strong>${escapeHtml(cls.className)}</strong></div>
          </div>`
        )
    )
    .join('\n');

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Thẻ học sinh lớp 10 — ${safeTitle}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 12px; background: #ffffff; }
    .cards-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .student-card { border: 1px solid #334155; border-radius: 6px; padding: 10px 12px; page-break-inside: avoid; }
    .card-school { font-size: 11px; color: #475569; font-weight: 700; margin-bottom: 4px; }
    .card-name { font-size: 14px; font-weight: 700; margin-bottom: 6px; }
    .card-meta { font-size: 12.5px; margin-bottom: 2px; }
    @media print { @page { size: A4 portrait; margin: 10mm; } }
  </style>
</head>
<body>
  <div class="cards-grid">
    ${cardsHtml}
  </div>
</body>
</html>`;
}
