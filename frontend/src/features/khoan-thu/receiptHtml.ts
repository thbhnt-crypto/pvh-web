import {
  formatDateTimeVn,
  formatFeeCategory,
  formatPaymentMethod,
  formatVnd,
  formatVndInWords,
  SIMULATION_DISCLAIMER_BANNER_TEXT,
} from './labels';
import type { FeeReceiptDto, ReceiptPaperSize } from './types';

/**
 * Escape 100% ký tự đặc biệt HTML để chống XSS tuyệt đối khi nhúng vào `<iframe srcDoc={html} />`
 */
export function escapeHtml(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Dựng tài liệu HTML biên lai thu tiền chuẩn khổ A5 ngang / A4 dọc của Trường THPT Phan Văn Hớn.
 * Mọi dữ liệu động đều đi qua `escapeHtml(...)` — tuyệt đối không thực thi mã kịch bản độc hại.
 */
export function buildFeeReceiptPrintHtml(
  receipt: FeeReceiptDto,
  paperSize: ReceiptPaperSize = 'A5'
): string {
  const isA5 = paperSize === 'A5';
  const pageRule = isA5 ? 'A5 landscape' : 'A4 portrait';
  const containerMaxWidth = isA5 ? '760px' : '794px';

  const rowsHtml =
    receipt.items.length > 0
      ? receipt.items
          .map(
            (item, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><code>${escapeHtml(item.feeCode)}</code></td>
            <td>${escapeHtml(item.feeName)}</td>
            <td>${escapeHtml(formatFeeCategory(item.category))}</td>
            <td style="text-align:right;font-weight:600;">${escapeHtml(formatVnd(item.amount))}</td>
          </tr>`
          )
          .join('')
      : `
          <tr>
            <td style="text-align:center;">1</td>
            <td><code>${escapeHtml(receipt.invoiceNo)}</code></td>
            <td>Thu theo phiếu báo thu ${escapeHtml(receipt.invoiceNo)}</td>
            <td>Khoản thu năm học</td>
            <td style="text-align:right;font-weight:600;">${escapeHtml(formatVnd(receipt.amountCollected))}</td>
          </tr>`;

  const referenceHtml = receipt.referenceCode
    ? `<div class="meta-row"><strong>Mã chứng từ đối soát NH:</strong> <span>${escapeHtml(receipt.referenceCode)}</span></div>`
    : '';

  const notesHtml = receipt.notes
    ? `<div class="meta-row"><strong>Ghi chú sổ sách:</strong> <span>${escapeHtml(receipt.notes)}</span></div>`
    : '';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Biên lai thu tiền ${escapeHtml(receipt.receiptNo)} — Trường THPT Phan Văn Hớn</title>
  <style>
    @page { size: ${pageRule}; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: "Times New Roman", Times, serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 13.5px;
      line-height: 1.45;
    }
    .receipt-sheet {
      max-width: ${containerMaxWidth};
      margin: 0 auto;
      border: 1.5px solid #1e3a5f;
      padding: 18px 22px;
      position: relative;
      background: #ffffff;
    }
    .sim-banner {
      background: #fffbeb;
      border: 1px dashed #d97706;
      color: #92400e;
      padding: 6px 10px;
      font-family: Arial, sans-serif;
      font-size: 11.5px;
      font-weight: 700;
      text-align: center;
      margin-bottom: 12px;
    }
    .header-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 10px;
    }
    .org-block {
      font-size: 12.5px;
    }
    .org-upper {
      text-transform: uppercase;
      color: #334155;
    }
    .org-school {
      text-transform: uppercase;
      font-weight: 700;
      color: #173b5b;
      font-size: 13.5px;
    }
    .national-block {
      text-align: center;
      font-size: 12.5px;
    }
    .national-upper {
      font-weight: 700;
      text-transform: uppercase;
    }
    .title-block {
      text-align: center;
      margin: 10px 0 12px;
    }
    .title-block h1 {
      margin: 0;
      font-size: 20px;
      letter-spacing: 0.5px;
      color: #173b5b;
      text-transform: uppercase;
    }
    .title-sub {
      font-size: 12.5px;
      color: #475569;
      margin-top: 2px;
    }
    .meta-section {
      margin-bottom: 10px;
    }
    .meta-row {
      margin-bottom: 4px;
    }
    table.items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0;
      font-size: 13px;
    }
    table.items-table th,
    table.items-table td {
      border: 1px solid #64748b;
      padding: 6px 8px;
    }
    table.items-table th {
      background: #f1f5f9;
      color: #173b5b;
      text-align: center;
      font-weight: 700;
    }
    .total-strip {
      margin-top: 8px;
      padding: 8px 10px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      margin-top: 18px;
      text-align: center;
    }
    .sig-col {
      width: 45%;
    }
    .sig-title {
      font-weight: 700;
      text-transform: uppercase;
      font-size: 12.5px;
    }
    .sig-hint {
      font-style: italic;
      font-size: 11.5px;
      color: #475569;
      margin-bottom: 42px;
    }
    .sig-name {
      font-weight: 700;
      color: #0f172a;
    }
  </style>
</head>
<body>
  <div class="receipt-sheet">
    <div class="sim-banner">
      BẢN IN SỐ LIỆU MINH HỌA — ${escapeHtml(SIMULATION_DISCLAIMER_BANNER_TEXT)}
    </div>

    <div class="header-grid">
      <div class="org-block">
        <div class="org-upper">Sở Giáo dục và Đào tạo TP. Hồ Chí Minh</div>
        <div class="org-school">TRƯỜNG THPT PHAN VĂN HỚN</div>
        <div>Bộ phận Kế toán — Tài vụ nội bộ</div>
      </div>
      <div class="national-block">
        <div class="national-upper">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
        <div><strong>Độc lập - Tự do - Hạnh phúc</strong></div>
        <div style="margin-top:4px;">Số biên lai: <strong>${escapeHtml(receipt.receiptNo)}</strong></div>
      </div>
    </div>

    <div class="title-block">
      <h1>BIÊN LAI THU TIỀN NỘI BỘ (SỐ LIỆU MINH HỌA)</h1>
      <div class="title-sub">
        Phiếu báo thu gốc: <strong>${escapeHtml(receipt.invoiceNo)}</strong> · Năm học: <strong>${escapeHtml(receipt.academicYearName)}</strong> · Khổ in: ${escapeHtml(paperSize)}
      </div>
    </div>

    <div class="meta-section">
      <div class="meta-row">
        <strong>Họ và tên học sinh:</strong> ${escapeHtml(receipt.studentName)}
        &nbsp;·&nbsp; <strong>Mã HS:</strong> <code>${escapeHtml(receipt.studentCode)}</code>
        &nbsp;·&nbsp; <strong>Lớp:</strong> ${escapeHtml(receipt.className)}
      </div>
      <div class="meta-row">
        <strong>Họ tên người nộp tiền:</strong> ${escapeHtml(receipt.payerName)}
      </div>
      <div class="meta-row">
        <strong>Hình thức ghi nhận:</strong> ${escapeHtml(formatPaymentMethod(receipt.paymentMethod))}
        &nbsp;·&nbsp; <strong>Ngày giờ ghi sổ:</strong> ${escapeHtml(formatDateTimeVn(receipt.collectedAt))}
      </div>
      ${referenceHtml}
      ${notesHtml}
    </div>

    <table class="items-table">
      <thead>
        <tr>
          <th style="width:46px;">STT</th>
          <th style="width:125px;">Mã khoản thu</th>
          <th>Nội dung khoản thu</th>
          <th style="width:140px;">Phân loại</th>
          <th style="width:130px;">Số tiền (VNĐ)</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="total-strip">
      <div><strong>Tổng số tiền đã thu:</strong> <span style="font-size:15px;font-weight:700;color:#173b5b;">${escapeHtml(formatVnd(receipt.amountCollected))}</span></div>
      <div><strong>Viết bằng chữ:</strong> <em>${escapeHtml(formatVndInWords(receipt.amountCollected))}</em></div>
    </div>

    <div class="signatures">
      <div class="sig-col">
        <div class="sig-title">Người nộp tiền</div>
        <div class="sig-hint">(Ký, ghi rõ họ tên)</div>
        <div class="sig-name">${escapeHtml(receipt.payerSignatureLabel || receipt.payerName)}</div>
      </div>
      <div class="sig-col">
        <div class="sig-title">Kế toán thu tiền</div>
        <div class="sig-hint">(Ký xác nhận ghi sổ nội bộ)</div>
        <div class="sig-name">${escapeHtml(receipt.accountantSignatureLabel || receipt.collectorName)}</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}
