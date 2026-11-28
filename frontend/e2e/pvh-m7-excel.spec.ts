import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, type Browser, type Download, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';
import {
  colIndexToLetters,
  modifyXlsxSheetCells,
  readXlsxWorkbook,
} from './xlsxTestUtils';

async function loginViaUi(page: Page, username: string, password: string) {
  attachEvidenceGuards(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder(/gv_toan|tên đăng nhập|username/i).first().fill(username);
  await page.locator('input[type="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15000 });
}

async function withRolePage<T>(
  browser: Browser,
  username: string,
  password: string,
  viewport: { width: number; height: number },
  fn: (page: Page) => Promise<T>
): Promise<T> {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await ctx.newPage();
  try {
    await loginViaUi(page, username, password);
    return await fn(page);
  } finally {
    await ctx.close();
  }
}

async function selectAntdOption(page: Page, ariaLabel: string, optionText: RegExp | string) {
  await page.getByLabel(ariaLabel).first().click();
  const dropdown = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
  await expect(dropdown).toBeVisible();
  await dropdown.locator('.ant-select-item-option').filter({ hasText: optionText }).first().click();
  await page.waitForTimeout(350);
}

async function downloadToBuffer(download: Download): Promise<{ filename: string; buffer: Buffer }> {
  const suggested = download.suggestedFilename();
  const filePath = await download.path();
  if (!filePath) {
    throw new Error(`Không lấy được đường dẫn tệp tải về cho ${suggested}`);
  }
  const buffer = fs.readFileSync(filePath);
  return { filename: suggested, buffer };
}

async function fetchJsonInPage(page: Page, apiPath: string) {
  return page.evaluate(async (p) => {
    const res = await fetch(p, { credentials: 'same-origin' });
    const body = await res.json().catch(() => null);
    return { status: res.status, body };
  }, apiPath);
}

async function mutateJsonInPage(
  page: Page,
  method: 'POST' | 'PUT' | 'DELETE',
  apiPath: string,
  payload?: unknown
) {
  return page.evaluate(
    async ({ m, p, data }) => {
      const match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      const xsrf = match ? decodeURIComponent(match[2]) : '';
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
      if (data !== undefined) headers['Content-Type'] = 'application/json';
      const res = await fetch(p, {
        method: m,
        credentials: 'same-origin',
        headers,
        body: data !== undefined ? JSON.stringify(data) : undefined,
      });
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    },
    { m: method, p: apiPath, data: payload }
  );
}

interface ScoreRestoreState {
  classId: number;
  subjectId: string;
  termId: number;
  studentId: number;
  assessmentId: number;
  originalValue: number | null;
  absenceType: string;
  absenceReason: string | null;
  commentValue: string | null;
}

const RUN_TAG = Date.now().toString().slice(-6);

const teardownState: {
  scoreRestore: ScoreRestoreState | null;
  importedBookIsbns: string[];
  createdTitleIds: number[];
} = {
  scoreRestore: null,
  importedBookIsbns: [
    `978-604-${RUN_TAG.slice(0, 2)}-${RUN_TAG.slice(2)}-1`,
    `978-604-${RUN_TAG.slice(0, 2)}-${RUN_TAG.slice(2)}-2`,
    `978-604-${RUN_TAG.slice(0, 2)}-${RUN_TAG.slice(2)}-3`,
  ],
  createdTitleIds: [],
};

function readDashboardTotalCopies(body: Record<string, unknown> | null | undefined): number {
  const data = (body?.data as Record<string, unknown> | undefined) ?? body ?? {};
  const phys = (data?.physical as Record<string, unknown> | undefined) ?? {};
  return Number(data?.totalCopies ?? phys?.total_copies ?? phys?.totalCopies ?? 0);
}

test.describe.serial('AGY-M7 — Nhập/Xuất Excel Sổ điểm, Tổng kết lớp, Thời khóa biểu & Thư viện', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvh-m7-e2e-'));

  test.afterAll(async ({ browser }) => {
    // 1. Khôi phục điểm số gốc trên sổ điểm của GVBM
    if (teardownState.scoreRestore) {
      const st = teardownState.scoreRestore;
      await withRolePage(
        browser,
        'demo_school_staff_0001',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          const gbRes = await fetchJsonInPage(
            page,
            `/api/v1/grading/gradebooks/${st.classId}/${encodeURIComponent(st.subjectId)}?termId=${st.termId}`
          );
          const book = gbRes.body?.data;
          if (book && book.status === 'OPEN') {
            const studentRow = (book.students ?? []).find(
              (s: { studentId: number }) => s.studentId === st.studentId
            );
            const cell = (studentRow?.scores ?? []).find(
              (c: { assessmentId: number; attempt: number }) =>
                c.assessmentId === st.assessmentId && c.attempt === 1
            );
            await mutateJsonInPage(
              page,
              'PUT',
              `/api/v1/grading/gradebooks/${st.classId}/${encodeURIComponent(st.subjectId)}/scores`,
              {
                termId: st.termId,
                version: book.version,
                scores: [
                  {
                    studentId: st.studentId,
                    assessmentId: st.assessmentId,
                    attempt: 1,
                    value: st.originalValue,
                    absenceType: st.absenceType,
                    absenceReason: st.absenceReason,
                    commentValue: st.commentValue,
                    version: cell?.version ?? null,
                  },
                ],
              }
            );
          }
        }
      );
    }

    // 2. Xóa mềm toàn bộ 3 đầu sách thử nghiệm đã nhập để danh mục sạch 100%
    await withRolePage(
      browser,
      'demo_school_staff_0049',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        const listRes = await fetchJsonInPage(
          page,
          '/api/v1/library/physical/titles?q=%5BM7-E2E-&size=50'
        );
        const rawList = listRes.body?.data;
        const items: Array<{ id: number; title: string }> = Array.isArray(rawList)
          ? rawList
          : (rawList?.items ?? rawList?.data ?? listRes.body?.items ?? []);
        const ids = new Set<number>([
          ...teardownState.createdTitleIds,
          ...items.map((it) => it.id),
        ]);
        for (const id of ids) {
          await mutateJsonInPage(page, 'DELETE', `/api/v1/library/physical/titles/${id}`);
        }
      }
    );

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('1. Sổ điểm & Bảng tổng kết lớp: GVBM xuất sổ -> sửa 1 điểm -> nhập lại đổi đúng; chặn điểm 11 & sai lớp; sổ khóa ẩn nút nhập; GVCN xuất tổng kết lớp', async ({
    browser,
  }) => {
    test.setTimeout(180000);

    // 1A. GVBM Toán (demo_school_staff_0001) xuất sổ -> sửa 1 điểm -> xem trước -> xác nhận -> kiểm tra sổ
    await withRolePage(
      browser,
      'demo_school_staff_0001',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/so-diem', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('button', { name: /Xuất Excel/i })).toBeVisible({
          timeout: 20000,
        });
        await expect(page.getByRole('button', { name: /Tải file mẫu/i })).toBeVisible();
        await expect(page.getByRole('button', { name: /Nhập từ Excel/i })).toBeVisible();

        // Tìm sổ điểm đang mở trên giao diện bằng cách tra phân công giảng dạy của GVBM
        const meRes = await fetchJsonInPage(page, '/api/v1/auth/me');
        const myUserId = meRes.body?.data?.id ?? meRes.body?.id;
        const yearsRes = await fetchJsonInPage(page, '/api/v1/academic-years');
        const years: Array<{ id: number; isCurrent?: boolean }> = yearsRes.body?.data ?? [];
        const curYearId = years.find((y) => y.isCurrent)?.id ?? years[0]?.id;
        const termsRes = await fetchJsonInPage(
          page,
          `/api/v1/academic-years/${curYearId}/terms`
        );
        const terms: Array<{ id: number; termNumber: number; isCurrent?: boolean }> =
          termsRes.body?.data ?? [];
        const curTermId = terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id;
        const assignRes = await fetchJsonInPage(
          page,
          `/api/v1/teaching-assignments?academicYearId=${curYearId}&teacherId=${myUserId}`
        );
        const assignments: Array<{ classId: number; subjectId: string; termId?: number }> =
          assignRes.body?.data ?? [];

        // Tìm đúng bộ (classId, subjectId, termId) đang OPEN & SCORE & canEditScores
        let targetBook: {
          classId: number;
          className: string;
          subjectId: string;
          termId: number;
          columns: Array<{ assessmentId: number; key: string; kind: string; title: string }>;
          students: Array<{
            studentId: number;
            studentCode: string;
            fullName: string;
            scores: Array<{
              assessmentId: number;
              attempt: number;
              value: number | null;
              absenceType: string;
              absenceReason: string | null;
              commentValue: string | null;
            }>;
          }>;
        } | null = null;

        for (const a of assignments) {
          const checkTerm = a.termId ?? curTermId;
          const gb = await fetchJsonInPage(
            page,
            `/api/v1/grading/gradebooks/${a.classId}/${encodeURIComponent(a.subjectId)}?termId=${checkTerm}`
          );
          const d = gb.body?.data;
          if (
            d &&
            d.status === 'OPEN' &&
            d.evaluationMode === 'SCORE' &&
            d.permissions?.canEditScores &&
            (d.students ?? []).length > 0
          ) {
            targetBook = d;
            break;
          }
        }
        expect(targetBook, 'Phải tìm thấy ít nhất 1 sổ điểm OPEN của GVBM 0001').not.toBeNull();

        // Đảm bảo UI đang mở đúng học kỳ, lớp và môn của targetBook
        const targetTermObj = terms.find((t) => t.id === targetBook!.termId);
        if (targetTermObj) {
          await selectAntdOption(
            page,
            'Học kỳ sổ điểm',
            new RegExp(`Học kỳ\\s*${targetTermObj.termNumber}|HK${targetTermObj.termNumber}`, 'i')
          );
        }
        await selectAntdOption(page, 'Lớp sổ điểm', new RegExp(`^${targetBook!.className}$`));
        await selectAntdOption(page, 'Môn sổ điểm', /^Toán$/i);
        await page.waitForTimeout(600);

        // Bấm "Xuất Excel" và đọc nội dung file .xlsx bằng code
        const [exportDl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /^Xuất Excel$/i }).click(),
        ]);
        const exported = await downloadToBuffer(exportDl);
        expect(exported.filename).toMatch(/^so-diem-.*\.xlsx$/i);

        const wb = readXlsxWorkbook(exported.buffer);
        const gradeSheet = wb.getSheet('So diem') ?? wb.sheets[0];
        expect(gradeSheet, 'Tệp xuất sổ điểm phải có sheet dữ liệu').toBeDefined();

        const flatSheetText = gradeSheet!.rows.map((r) => r.join(' | ')).join('\n');
        expect(flatSheetText).toContain('PHAN VĂN HỚN');
        expect(flatSheetText).toContain('Mã HS');
        expect(flatSheetText).toContain('Họ và tên');

        // Tìm dòng tiêu đề cột (chứa 'Mã HS' và 'TX1') và dòng học sinh đầu tiên ngay bên dưới
        const headerRowIdx = gradeSheet!.rows.findIndex(
          (r) => r.some((c) => c.trim() === 'Mã HS') && r.some((c) => /^TX1$/i.test(c.trim()))
        );
        expect(headerRowIdx).toBeGreaterThanOrEqual(0);
        const tx1ColIdx = gradeSheet!.rows[headerRowIdx].findIndex((c) => /^TX1$/i.test(c.trim()));
        const codeColIdx = gradeSheet!.rows[headerRowIdx].findIndex((c) => c.trim() === 'Mã HS');
        expect(tx1ColIdx).toBeGreaterThanOrEqual(2);

        const firstStudentRowIdx = headerRowIdx + 1;
        const firstStudentExcelRowNum = firstStudentRowIdx + 1; // 1-based Excel row
        const studentCodeInXlsx = gradeSheet!.rows[firstStudentRowIdx]?.[codeColIdx]?.trim();
        expect(studentCodeInXlsx).toBeTruthy();

        const matchedStudent = targetBook!.students.find(
          (s) => s.studentCode === studentCodeInXlsx
        )!;
        expect(matchedStudent).toBeDefined();

        const tx1Column = targetBook!.columns.find(
          (c) => c.key === 'TX1' || c.title === 'TX1' || c.kind === 'TX'
        )!;
        const origCell = matchedStudent.scores.find(
          (c) => c.assessmentId === tx1Column.assessmentId && c.attempt === 1
        );

        teardownState.scoreRestore = {
          classId: targetBook!.classId,
          subjectId: targetBook!.subjectId,
          termId: targetBook!.termId,
          studentId: matchedStudent.studentId,
          assessmentId: tx1Column.assessmentId,
          originalValue: origCell?.value ?? null,
          absenceType: origCell?.absenceType ?? 'NONE',
          absenceReason: origCell?.absenceReason ?? null,
          commentValue: origCell?.commentValue ?? null,
        };

        const targetScore = origCell?.value === 9.3 ? 8.7 : 9.3;
        const tx1CellRef = `${colIndexToLetters(tx1ColIdx)}${firstStudentExcelRowNum}`;

        // 1A-Neg1: Tệp lỗi điểm 11 -> xem trước báo đúng dòng, nút "Xác nhận nhập" bị khóa
        const badScorePath = path.join(tmpDir, 'so-diem-loi-11.xlsx');
        fs.writeFileSync(
          badScorePath,
          modifyXlsxSheetCells(exported.buffer, gradeSheet!.name, {
            [tx1CellRef]: 11,
          })
        );

        await page.getByRole('button', { name: /Nhập từ Excel/i }).click();
        const modal = page.locator('.ant-modal').filter({ hasText: /Nhập điểm từ Excel/i });
        await expect(modal).toBeVisible();

        await modal.locator('input[type="file"]').setInputFiles(badScorePath);
        await expect(modal.locator('tr.pvh-excel-row-invalid')).toHaveCount(1, { timeout: 15000 });
        await expect(modal).toContainText(`#${firstStudentExcelRowNum}`);
        await expect(modal).toContainText(/11/);
        await expect(modal.getByRole('button', { name: /Xác nhận nhập/i })).toBeDisabled();

        await evidence(page, 'COT-01', 1, 'R-GVBM', 'nhap-diem-excel-loi-diem-11-chan-xac-nhan');

        // 1A-Neg2: Tệp sai lớp (sửa dòng metadata lớp sang lớp khác) -> chặn xác nhận
        const metaRowIdx = gradeSheet!.rows.findIndex((r) =>
          r.some((c) => c.includes('Mã lớp:'))
        );
        if (metaRowIdx >= 0) {
          const metaColIdx = gradeSheet!.rows[metaRowIdx].findIndex((c) =>
            c.includes('Mã lớp:')
          );
          const metaRef = `${colIndexToLetters(metaColIdx)}${metaRowIdx + 1}`;
          const wrongClassText = gradeSheet!.rows[metaRowIdx][metaColIdx].replace(
            /Mã lớp:\s*\d+/,
            'Mã lớp: 999999'
          );
          const wrongClassPath = path.join(tmpDir, 'so-diem-sai-lop.xlsx');
          fs.writeFileSync(
            wrongClassPath,
            modifyXlsxSheetCells(exported.buffer, gradeSheet!.name, {
              [metaRef]: wrongClassText,
            })
          );
          await modal.locator('input[type="file"]').setInputFiles(wrongClassPath);
          await expect(modal.locator('.ant-alert-error')).toBeVisible({ timeout: 15000 });
          await expect(modal.getByRole('button', { name: /Xác nhận nhập/i })).toBeDisabled();
        }

        // 1A-Pos: Tệp hợp lệ sửa đúng 1 điểm -> Xem trước -> Xác nhận nhập -> Điểm trên sổ đổi đúng
        const validModifiedPath = path.join(tmpDir, 'so-diem-hop-le.xlsx');
        fs.writeFileSync(
          validModifiedPath,
          modifyXlsxSheetCells(exported.buffer, gradeSheet!.name, {
            [tx1CellRef]: targetScore,
          })
        );

        await modal.locator('input[type="file"]').setInputFiles(validModifiedPath);
        await expect(modal).toContainText(/Kiểm tra hợp lệ toàn bộ/i, { timeout: 15000 });
        const confirmBtn = modal.getByRole('button', { name: /Xác nhận nhập/i });
        await expect(confirmBtn).toBeEnabled();

        await evidence(page, 'COT-01', 2, 'R-GVBM', 'xem-truoc-nhap-diem-excel-hop-le');

        await confirmBtn.click();
        await expect(modal).toBeHidden({ timeout: 15000 });

        // Đối chiếu điểm trên giao diện & API sổ điểm sau khi nhập
        const inputSelector = `input[aria-label*="L1 ${matchedStudent.studentCode}"]`;
        await expect(page.locator(inputSelector).first()).toHaveValue(String(targetScore), {
          timeout: 15000,
        });

        await evidence(page, 'COT-01', 3, 'R-GVBM', 'xac-nhan-nhap-diem-excel-doi-dung-diem');
      }
    );

    // 1B. Kiểm tra sổ điểm đã khóa / công bố ẩn nút "Nhập từ Excel" kèm lý do rõ ràng + GVCN xuất bảng tổng kết lớp
    await withRolePage(
      browser,
      'demo_school_staff_0033',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        // Tab Tổng kết lớp & Rèn luyện của GVCN 12A1
        await page.goto('/portal/so-diem?tab=conduct', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('button', { name: /Xuất bảng tổng kết/i })).toBeVisible({
          timeout: 20000,
        });

        const [hk1Dl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /Xuất bảng tổng kết/i }).click(),
        ]);
        const hk1File = await downloadToBuffer(hk1Dl);
        expect(hk1File.filename).toMatch(/^tong-ket-lop-.*\.xlsx$/i);

        const hk1Wb = readXlsxWorkbook(hk1File.buffer);
        expect(hk1Wb.sheets.length).toBeGreaterThanOrEqual(1);
        const hk1Text = hk1Wb.sheets[0].rows.map((r) => r.join(' | ')).join('\n');
        expect(hk1Text).toContain('Mã HS');
        expect(hk1Text).toContain('Họ và tên');
        expect(hk1Text).toContain('Mức học tập');
        expect(hk1Text).not.toMatch(/\bHS_XUAT_SAC\b|\bHS_GIOI\b|\bCHUA_DAT\b/);

        await evidence(page, 'RLU-01', 1, 'R-GVCN', 'gvcn-xuat-bang-tong-ket-lop-excel');
      }
    );

    // Kiểm tra sổ đã khóa / công bố trên tài khoản BGH (demo_school_staff_0043)
    await withRolePage(
      browser,
      'demo_school_staff_0043',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        const yearsRes = await fetchJsonInPage(page, '/api/v1/academic-years');
        const allYears: Array<{ id: number; name: string; isCurrent?: boolean }> =
          yearsRes.body?.data ?? [];

        let lockedYearName: string | null = null;
        let lockedClassName: string | null = null;
        for (const yr of allYears) {
          const termsRes = await fetchJsonInPage(page, `/api/v1/academic-years/${yr.id}/terms`);
          const hk1Term = (termsRes.body?.data ?? []).find(
            (t: { termNumber: number }) => t.termNumber === 1
          );
          if (!hk1Term) continue;
          const classesRes = await fetchJsonInPage(
            page,
            `/api/v1/classes?academicYearId=${yr.id}&size=10`
          );
          const rawClasses = classesRes.body?.data;
          const classItems: Array<{ id: number; name: string }> = Array.isArray(rawClasses)
            ? rawClasses
            : (rawClasses?.items ?? rawClasses?.data ?? []);

          for (const cls of classItems.slice(0, 4)) {
            const gb = await fetchJsonInPage(
              page,
              `/api/v1/grading/gradebooks/${cls.id}/TOAN?termId=${hk1Term.id}`
            );
            const st = gb.body?.data?.status;
            if (st === 'LOCKED' || st === 'PUBLISHED') {
              lockedYearName = yr.name;
              lockedClassName = cls.name;
              break;
            }
          }
          if (lockedClassName) break;
        }

        if (lockedClassName && lockedYearName) {
          await page.goto('/portal/so-diem', { waitUntil: 'domcontentloaded' });
          await expect(page.getByRole('button', { name: /Xuất Excel/i })).toBeVisible({
            timeout: 20000,
          });
          await selectAntdOption(page, 'Năm học sổ điểm', lockedYearName);
          await selectAntdOption(page, 'Học kỳ sổ điểm', /Học kỳ 1|HK1|Học kỳ I/i);
          await selectAntdOption(page, 'Lớp sổ điểm', new RegExp(`^${lockedClassName}$`));
          await selectAntdOption(page, 'Môn sổ điểm', /^Toán$/);

          await expect(
            page.getByText(/Sổ đã khóa — ẩn Nhập từ Excel/i)
          ).toBeVisible({ timeout: 15000 });
          await expect(page.getByRole('button', { name: /Nhập từ Excel/i })).toHaveCount(0);

          await evidence(page, 'COT-01', 4, 'R-BGH', 'so-diem-da-khoa-an-nut-nhap-excel');
        }
      }
    );
  });

  test('2. Thời khóa biểu: Giáo vụ xuất Excel đủ 3 kiểu (theo lớp / theo giáo viên / toàn trường) & Học sinh không thấy bản nháp/nút xuất', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    await withRolePage(
      browser,
      'demo_school_staff_0046',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/thoi-khoa-bieu', { waitUntil: 'domcontentloaded' });
        await expect(page.getByLabel('Kiểu xuất Excel thời khóa biểu').first()).toBeVisible({
          timeout: 20000,
        });

        // Kiểu 1: Xuất theo lớp (CLASS)
        const [classDl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /^Xuất Excel$/i }).first().click(),
        ]);
        const classXlsx = await downloadToBuffer(classDl);
        expect(classXlsx.filename).toMatch(/^tkb-theo-lop-.*\.xlsx$/i);
        const classWb = readXlsxWorkbook(classXlsx.buffer);
        expect(classWb.sheets.length).toBeGreaterThanOrEqual(1);
        const classSheetText = classWb.sheets[0].rows.map((r) => r.join(' ')).join('\n');
        expect(classSheetText).toMatch(/Thứ 2|Tiết/i);

        // Kiểu 2: Xuất theo giáo viên (TEACHER)
        await selectAntdOption(page, 'Kiểu xuất Excel thời khóa biểu', 'Xuất theo giáo viên');
        const [teacherDl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /^Xuất Excel$/i }).first().click(),
        ]);
        const teacherXlsx = await downloadToBuffer(teacherDl);
        expect(teacherXlsx.filename).toMatch(/^tkb-theo-giao-vien-.*\.xlsx$/i);
        const teacherWb = readXlsxWorkbook(teacherXlsx.buffer);
        expect(teacherWb.sheets.some((s) => /Tong hop GV/i.test(s.name))).toBe(true);

        // Kiểu 3: Tổng hợp toàn trường (SCHOOL)
        await selectAntdOption(page, 'Kiểu xuất Excel thời khóa biểu', 'Tổng hợp toàn trường');
        const [schoolDl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /^Xuất Excel$/i }).first().click(),
        ]);
        const schoolXlsx = await downloadToBuffer(schoolDl);
        expect(schoolXlsx.filename).toMatch(/^tkb-toan-truong-.*\.xlsx$/i);
        const schoolWb = readXlsxWorkbook(schoolXlsx.buffer);
        expect(schoolWb.sheets.some((s) => /Toan truong/i.test(s.name))).toBe(true);

        await evidence(page, 'TKB-01', 1, 'R-GVU', 'giao-vu-xuat-tkb-excel-3-che-do');
      }
    );

    // Học sinh không thấy bản nháp và không thấy nút Xuất Excel
    await withRolePage(
      browser,
      'demo_school_student_0338',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/thoi-khoa-bieu', { waitUntil: 'domcontentloaded' });
        await expect(page.getByText(/Thời khóa biểu nhà trường/i)).toBeVisible({ timeout: 15000 });
        await expect(page.getByRole('button', { name: /Xuất Excel/i })).toHaveCount(0);
        await expect(page.getByText(/Lịch sử phiên bản Thời khóa biểu/i)).toHaveCount(0);
      }
    );
  });

  test('3. Thư viện & Di động 390px: Thủ thư tải file mẫu -> nhập 3 đầu sách tăng đúng số bản -> xuất danh sách quá hạn & thống kê; kiểm tra 390px không tràn ngang', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      'demo_school_staff_0049',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/thu-vien?tab=books', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('button', { name: /Nhập danh mục sách từ Excel/i })
        ).toBeVisible({ timeout: 20000 });

        // Đọc tổng số bản sách trước khi nhập trên dashboard thư viện
        const dashBefore = await fetchJsonInPage(page, '/api/v1/library/admin/dashboard');
        const copiesBefore = readDashboardTotalCopies(dashBefore.body);

        // 3A. Tải file mẫu nhập danh mục sách
        const [tplDl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /^Tải file mẫu$/i }).click(),
        ]);
        const tplFile = await downloadToBuffer(tplDl);
        expect(tplFile.filename).toMatch(/^mau-nhap-sach-thu-vien-.*\.xlsx$/i);

        const tplWb = readXlsxWorkbook(tplFile.buffer);
        expect(tplWb.sheets.length).toBeGreaterThanOrEqual(2);
        const bookSheet = tplWb.getSheet('Danh muc sach') ?? tplWb.sheets[0];
        const headerRowIdx = bookSheet.rows.findIndex(
          (r) => r.some((c) => c.trim() === 'STT') && r.some((c) => /Tên sách \(\*\)/i.test(c))
        );
        expect(headerRowIdx).toBeGreaterThanOrEqual(0);
        const firstDataRow = headerRowIdx + 2; // 1-based Excel row right after header

        // Điền 3 đầu sách mới vào file mẫu (tổng cộng 4 + 3 + 5 = 12 bản sách)
        // Cấu trúc cột hợp đồng: A:STT | B:Tên sách(*) | C:Tác giả | D:NXB | E:Năm XB | F:ISBN | G:Thể loại(*) | H:Mã môn | I:Khối | J:Vị trí kệ | K:Số bản(*) | L:Nguồn sách
        const r1 = firstDataRow;
        const r2 = firstDataRow + 1;
        const r3 = firstDataRow + 2;
        const title1 = `Chuyên đề Bồi dưỡng Toán 10 [M7-E2E-${RUN_TAG}-1]`;
        const title2 = `Tuyển tập Đọc hiểu Văn học Việt Nam [M7-E2E-${RUN_TAG}-2]`;
        const title3 = `Phương pháp Nghiên cứu Khoa học THPT [M7-E2E-${RUN_TAG}-3]`;
        const booksXlsxPath = path.join(tmpDir, 'nhap-3-dau-sach-m7.xlsx');
        fs.writeFileSync(
          booksXlsxPath,
          modifyXlsxSheetCells(tplFile.buffer, bookSheet.name, {
            [`A${r1}`]: 1,
            [`B${r1}`]: title1,
            [`C${r1}`]: 'Trần Nam Dũng',
            [`D${r1}`]: 'NXB Giáo dục Việt Nam',
            [`E${r1}`]: 2025,
            [`F${r1}`]: teardownState.importedBookIsbns[0],
            [`G${r1}`]: 'THAM_KHAO',
            [`H${r1}`]: 'TOAN',
            [`I${r1}`]: 10,
            [`J${r1}`]: 'Kệ M7-A1',
            [`K${r1}`]: 4,
            [`L${r1}`]: 'MUA',

            [`A${r2}`]: 2,
            [`B${r2}`]: title2,
            [`C${r2}`]: 'Nguyễn Đăng Mạnh',
            [`D${r2}`]: 'NXB Văn học',
            [`E${r2}`]: 2024,
            [`F${r2}`]: teardownState.importedBookIsbns[1],
            [`G${r2}`]: 'VAN_HOC',
            [`H${r2}`]: '',
            [`I${r2}`]: 11,
            [`J${r2}`]: 'Kệ M7-B2',
            [`K${r2}`]: 3,
            [`L${r2}`]: 'MUA',

            [`A${r3}`]: 3,
            [`B${r3}`]: title3,
            [`C${r3}`]: 'Lê Văn Hảo',
            [`D${r3}`]: 'NXB Trẻ',
            [`E${r3}`]: 2025,
            [`F${r3}`]: teardownState.importedBookIsbns[2],
            [`G${r3}`]: 'KHOA_HOC',
            [`H${r3}`]: '',
            [`I${r3}`]: 12,
            [`J${r3}`]: 'Kệ M7-C3',
            [`K${r3}`]: 5,
            [`L${r3}`]: 'TANG',
          })
        );

        await page.getByRole('button', { name: /Nhập danh mục sách từ Excel/i }).click();
        const modal = page
          .locator('.ant-modal')
          .filter({ hasText: /Nhập danh mục sách giấy từ Excel/i });
        await expect(modal).toBeVisible();

        await modal.locator('input[type="file"]').setInputFiles(booksXlsxPath);
        await expect(modal).toContainText(/Kiểm tra hợp lệ toàn bộ 3\/3 dòng/i, {
          timeout: 15000,
        });
        const confirmBtn = modal.getByRole('button', { name: /Xác nhận nhập \(3 dòng\)/i });
        await expect(confirmBtn).toBeEnabled();

        await evidence(page, 'SAC-01', 1, 'R-THU', 'xem-truoc-nhap-3-dau-sach-tu-file-mau');

        const confirmRespPromise = page.waitForResponse(
          (r) =>
            r.url().includes('/api/v1/library/excel/books/import/confirm') &&
            r.request().method() === 'POST'
        );
        await confirmBtn.click();
        const confirmResp = await confirmRespPromise;
        const confirmJson = await confirmResp.json().catch(() => null);
        if (Array.isArray(confirmJson?.data?.titleIds)) {
          teardownState.createdTitleIds.push(...confirmJson.data.titleIds);
        }
        await expect(modal).toBeHidden({ timeout: 15000 });

        // Kiểm tra tổng số bản sách vật lý tăng đúng +12 bản
        const dashAfter = await fetchJsonInPage(page, '/api/v1/library/admin/dashboard');
        const copiesAfter = readDashboardTotalCopies(dashAfter.body);
        expect(copiesAfter).toBe(copiesBefore + 12);

        // Tìm kiếm trên bảng danh mục để chụp bằng chứng 3 đầu sách vừa nhập
        const searchInput = page.getByLabel('Tìm kiếm đầu sách giấy');
        await searchInput.fill(`[M7-E2E-${RUN_TAG}-`);
        await searchInput.press('Enter');
        await expect(page.getByText(title1)).toBeVisible({
          timeout: 10000,
        });

        await evidence(page, 'SAC-01', 2, 'R-THU', 'nhap-3-dau-sach-so-ban-tang-dung-12');

        // 3B. Chuyển sang Quầy Mượn / Trả & Quá hạn -> Xuất danh sách quá hạn & Xuất thống kê thư viện
        await page.goto('/portal/thu-vien?tab=desk', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('button', { name: /Xuất danh sách quá hạn/i })
        ).toBeVisible({ timeout: 15000 });

        const [overdueDl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /Xuất danh sách quá hạn/i }).click(),
        ]);
        const overdueXlsx = await downloadToBuffer(overdueDl);
        expect(overdueXlsx.filename).toMatch(/^danh-sach-muon-qua-han-.*\.xlsx$/i);
        const overdueWb = readXlsxWorkbook(overdueXlsx.buffer);
        const overdueSheet = overdueWb.getSheet('Sach qua han') ?? overdueWb.sheets[0];
        expect(overdueSheet).toBeDefined();
        const overdueText = overdueSheet.rows.map((r) => r.join(' | ')).join('\n');
        expect(overdueText).toContain('Mã thẻ');
        expect(overdueText).toContain('Tên sách');
        expect(overdueText).toContain('Số ngày trễ');

        const [statsDl] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /Xuất thống kê thư viện/i }).click(),
        ]);
        const statsXlsx = await downloadToBuffer(statsDl);
        expect(statsXlsx.filename).toMatch(/^thong-ke-thu-vien-.*\.xlsx$/i);
        const statsWb = readXlsxWorkbook(statsXlsx.buffer);
        expect(statsWb.sheets.length).toBe(3);

        await evidence(page, 'MUO-01', 1, 'R-THU', 'xuat-danh-sach-qua-han-va-thong-ke-excel');
      }
    );

    // 3C. Kiểm tra hiển thị 390×844 không tràn ngang
    await withRolePage(
      browser,
      'demo_school_staff_0049',
      'Demo@2026',
      { width: 390, height: 844 },
      async (page) => {
        await page.goto('/portal/thu-vien?tab=books', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('button', { name: /Nhập danh mục sách từ Excel/i })
        ).toBeVisible({ timeout: 15000 });
        await page.getByRole('button', { name: /Nhập danh mục sách từ Excel/i }).click();
        await expect(page.locator('.ant-modal')).toBeVisible();
        await evidence(page, 'UI-07', 1, 'R-THU', 'hop-thoai-nhap-excel-di-dong-390px');
      }
    );
  });
});
