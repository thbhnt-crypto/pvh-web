import {
  escapeHtml,
  formatVnDate,
  getDayLabel,
  getDeliveryTypeLabel,
  getLessonSubjectName,
  getSessionLabel,
} from './labels';
import type { LessonWeekDto, TeachingScheduleRowDto } from './types';

export interface BuildTeachingSchedulePrintParams {
  teacherName: string;
  academicYearName: string;
  termName: string;
  week?: LessonWeekDto;
  rows: TeachingScheduleRowDto[];
}

/**
 * Kết xuất HTML bản in A4 khổ ngang chuẩn hồ sơ chuyên môn nhà trường (Thông tư 32/2020/TT-BGDĐT).
 * Mọi giá trị động đều đi qua `escapeHtml(...)` để triệt tiêu 100% nguy cơ XSS trong `<iframe srcDoc>`.
 */
export function buildTeachingSchedulePrintHtml(params: BuildTeachingSchedulePrintParams): string {
  const sortedRows = params.rows.slice().sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    if (a.session !== b.session) return a.session === 'MORNING' ? -1 : 1;
    return a.periodNo - b.periodNo;
  });

  const weekTitle = params.week
    ? `Tuần ${params.week.weekNumber} (Từ ngày ${formatVnDate(params.week.startDate)} đến ngày ${formatVnDate(params.week.endDate)})`
    : 'Tuần hiện tại';

  const bodyRowsHtml =
    sortedRows.length === 0
      ? `<tr><td colspan="8" style="text-align:center;padding:18px;">Chưa có tiết dạy nào trong tuần đã chọn.</td></tr>`
      : sortedRows
          .map((row) => {
            const dayText = `${getDayLabel(row.dayOfWeek)}${row.lessonDate ? ` (${formatVnDate(row.lessonDate)})` : ''}`;
            const sessionText = getSessionLabel(row.session);
            const subjectText = getLessonSubjectName(row.subjectId, row.subjectName);
            const deliveryNote =
              row.deliveryType !== 'REGULAR' ? `[${getDeliveryTypeLabel(row.deliveryType)}] ` : '';
            const fullNote = `${deliveryNote}${row.notes ?? ''}`.trim();

            return `<tr>
              <td style="text-align:center;">${escapeHtml(dayText)}</td>
              <td style="text-align:center;">${escapeHtml(sessionText)}</td>
              <td style="text-align:center;font-weight:600;">${escapeHtml(row.periodNo)}</td>
              <td style="text-align:center;font-weight:600;">${escapeHtml(row.className)}${row.roomName ? `<br/><span style="font-weight:400;font-size:11px;">(${escapeHtml(row.roomName)})</span>` : ''}</td>
              <td>${escapeHtml(subjectText)}</td>
              <td style="text-align:center;">${escapeHtml(row.ppctNumber ?? '—')}</td>
              <td>${escapeHtml(row.lessonTitle || 'Theo phân phối chương trình')}</td>
              <td>${escapeHtml(fullNote || '—')}</td>
            </tr>`;
          })
          .join('\n');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Bản in lịch báo giảng tuần — ${escapeHtml(params.teacherName)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Times, serif;
      color: #0f172a;
      margin: 0;
      padding: 16px 20px;
      font-size: 13px;
      line-height: 1.4;
      background: #ffffff;
    }
    .header-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 12px;
    }
    .header-col { text-align: center; }
    .upper { text-transform: uppercase; font-size: 12px; }
    .bold { font-weight: 700; }
    .title-block { text-align: center; margin: 10px 0 14px; }
    .title-main { font-size: 18px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; }
    .meta-line { margin-top: 4px; font-size: 13px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
    }
    th, td {
      border: 1px solid #1e293b;
      padding: 6px 8px;
      vertical-align: middle;
      font-size: 12.5px;
    }
    th {
      background: #f1f5f9;
      font-weight: 700;
      text-align: center;
    }
    .sign-grid {
      display: flex;
      justify-content: space-around;
      margin-top: 22px;
      text-align: center;
    }
    .sign-box { min-width: 240px; }
    .sign-space { height: 64px; }
  </style>
</head>
<body>
  <div class="header-grid">
    <div class="header-col">
      <div class="upper">SỞ GIÁO DỤC VÀ ĐÀO TẠO TP. HỒ CHÍ MINH</div>
      <div class="upper bold">TRƯỜNG THPT PHAN VĂN HỚN</div>
    </div>
    <div class="header-col">
      <div class="upper bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
      <div class="bold" style="text-decoration: underline;">Độc lập - Tự do - Hạnh phúc</div>
    </div>
  </div>

  <div class="title-block">
    <div class="title-main">TRƯỜNG THPT PHAN VĂN HỚN — LỊCH BÁO GIẢNG TUẦN</div>
    <div class="meta-line">
      Họ và tên giáo viên: <strong>${escapeHtml(params.teacherName)}</strong> ·
      Năm học: <strong>${escapeHtml(params.academicYearName)}</strong> ·
      <strong>${escapeHtml(params.termName)}</strong>
    </div>
    <div class="meta-line"><strong>${escapeHtml(weekTitle)}</strong></div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width: 135px;">Thứ / Ngày</th>
        <th style="width: 85px;">Buổi</th>
        <th style="width: 52px;">Tiết</th>
        <th style="width: 85px;">Lớp</th>
        <th style="width: 120px;">Môn học</th>
        <th style="width: 72px;">Tiết PPCT</th>
        <th>Tên bài dạy / Nội dung kế hoạch</th>
        <th style="width: 150px;">Ghi chú / Thiết bị</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRowsHtml}
    </tbody>
  </table>

  <div class="sign-grid">
    <div class="sign-box">
      <div class="bold">Tổ trưởng chuyên môn / Ban Giám hiệu</div>
      <div style="font-style: italic; font-size: 12px;">(Ký duyệt và ghi rõ họ tên)</div>
      <div class="sign-space"></div>
    </div>
    <div class="sign-box">
      <div class="bold">Giáo viên giảng dạy</div>
      <div style="font-style: italic; font-size: 12px;">(Ký và ghi rõ họ tên)</div>
      <div class="sign-space"></div>
      <div class="bold">${escapeHtml(params.teacherName)}</div>
    </div>
  </div>
</body>
</html>`;
}
