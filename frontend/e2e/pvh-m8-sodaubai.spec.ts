import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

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
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  try {
    await loginViaUi(page, username, password);
    return await fn(page);
  } finally {
    await ctx.close();
  }
}

async function fetchJsonInPage(page: Page, apiPath: string) {
  return page.evaluate(async (p) => {
    const res = await fetch(p, { credentials: 'same-origin' });
    const body: unknown = await res.json().catch(() => null);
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
      let match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      if (!match) {
        await fetch('/api/v1/auth/csrf', { credentials: 'same-origin' }).catch(() => null);
        match = document.cookie.match(/(^|;\s*)XSRF-TOKEN=([^;]*)/);
      }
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
      const body: unknown = await res.json().catch(() => null);
      return { status: res.status, body };
    },
    { m: method, p: apiPath, data: payload }
  );
}

interface LessonEntrySnapshot {
  entryId: number;
  termId?: number;
  weekNumber?: number;
  classId: number;
  lessonDate: string;
  dayOfWeek: number;
  session: string;
  periodNo: number;
  subjectId: string;
  ppctNumber: number | null;
  lessonTitle: string;
  absentStudents: unknown[];
  comment: string;
  rating: string | null;
  signed: boolean;
}

interface LockedWeekSnapshot {
  termId?: number;
  weekNumber: number;
  classId: number;
  originallyApproved: boolean;
}

const teardownState: {
  modifiedEntries: LessonEntrySnapshot[];
  lockedWeeks: LockedWeekSnapshot[];
} = {
  modifiedEntries: [],
  lockedWeeks: [],
};

function extractDataList(body: unknown, candidateKeys: string[]): Record<string, unknown>[] {
  const root = isRecord(body) && isRecord(body.data) ? body.data : isRecord(body) ? body : null;
  if (isRecord(body) && Array.isArray(body.data)) {
    return body.data.filter(isRecord);
  }
  if (Array.isArray(body)) {
    return body.filter(isRecord);
  }
  if (!root) return [];
  for (const k of candidateKeys) {
    if (Array.isArray(root[k])) {
      return (root[k] as unknown[]).filter(isRecord);
    }
  }
  return [];
}

test.describe.serial('AGY-M8 Track A — Sổ đầu bài điện tử & Lịch báo giảng (SDB-01..SDB-05)', () => {
  test.afterAll(async ({ browser }) => {
    // Bước 1: Mở khóa lại các tuần lớp đã khóa thử nghiệm để không cản bước khôi phục tiết dạy
    if (teardownState.lockedWeeks.length > 0) {
      await withRolePage(
        browser,
        'demo_school_staff_0046',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          for (const wk of teardownState.lockedWeeks) {
            if (!wk.originallyApproved) {
              await mutateJsonInPage(page, 'POST', '/api/v1/lesson-logs/week-approvals/unlock', {
                termId: wk.termId,
                weekNumber: wk.weekNumber,
                classId: wk.classId,
                reason: 'Teardown E2E AGY-M8 khôi phục trạng thái gốc',
              });
            }
          }
        }
      );
    }

    // Bước 2: Khôi phục nguyên trạng 100% tiết sổ đầu bài đã sửa của GVBM
    if (teardownState.modifiedEntries.length > 0) {
      await withRolePage(
        browser,
        'demo_school_staff_0001',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          for (const snap of teardownState.modifiedEntries) {
            await mutateJsonInPage(
              page,
              'PUT',
              `/api/v1/lesson-logs/entries/${snap.entryId}`,
              {
                termId: snap.termId,
                weekNumber: snap.weekNumber,
                classId: snap.classId,
                lessonDate: snap.lessonDate,
                dayOfWeek: snap.dayOfWeek,
                session: snap.session,
                periodNo: snap.periodNo,
                subjectId: snap.subjectId,
                ppctNumber: snap.ppctNumber,
                ppctLessonNo: snap.ppctNumber,
                lessonTitle: snap.lessonTitle,
                topic: snap.lessonTitle,
                absentStudents: snap.absentStudents,
                comment: snap.comment,
                rating: snap.rating,
                signed: snap.signed,
                sign: snap.signed,
              }
            );
          }
        }
      );
    }
  });

  test('SDB-01: GVBM mở Tiết dạy hôm nay -> ghi bài PPCT, nhận xét, xếp loại A, ký xác nhận -> tải lại kiểm tra đã lưu', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      'demo_school_staff_0001',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        // Lấy thông tin học kỳ hiện tại và snapshot trạng thái gốc của tiết dạy trước khi sửa
        const yearsRes = await fetchJsonInPage(page, '/api/v1/academic-years');
        const years = extractDataList(yearsRes.body, ['items']);
        const curYear = years.find((y) => y.isCurrent === true) ?? years[0];
        const curYearId = Number(curYear?.id ?? 0);

        const termsRes = await fetchJsonInPage(page, `/api/v1/academic-years/${curYearId}/terms`);
        const terms = extractDataList(termsRes.body, ['items']);
        const curTerm = terms.find((t) => t.isCurrent === true) ?? terms[0];
        const curTermId = Number(curTerm?.id ?? 0);

        const weeksRes = await fetchJsonInPage(
          page,
          `/api/v1/lesson-logs/weeks?termId=${curTermId}`
        );
        const weeks = extractDataList(weeksRes.body, ['weeks', 'items']);
        const curWeek =
          weeks.find((w) => w.isCurrent === true) ?? weeks[weeks.length - 1];
        const curWeekNumber = Number(curWeek?.weekNumber ?? 13);

        const myLessonsRes = await fetchJsonInPage(
          page,
          `/api/v1/lesson-logs/my-lessons?termId=${curTermId}&weekNumber=${curWeekNumber}`
        );
        const rawLessons = extractDataList(myLessonsRes.body, [
          'entries',
          'items',
          'lessons',
          'slots',
        ]);
        const targetRaw =
          rawLessons.find((item) => !item.weekLocked && !item.locked) ?? rawLessons[0];
        expect(targetRaw, `Phải có tiết dạy trong tuần ${curWeekNumber} cho GVBM 0001`).toBeDefined();

        const targetId = Number(targetRaw.id ?? targetRaw.entryId);
        teardownState.modifiedEntries.push({
          entryId: targetId,
          termId: curTermId,
          weekNumber: Number(targetRaw.weekNumber ?? curWeekNumber),
          classId: Number(targetRaw.classId ?? 0),
          lessonDate: String(targetRaw.lessonDate ?? targetRaw.date ?? ''),
          dayOfWeek: Number(targetRaw.dayOfWeek ?? 1),
          session: String(targetRaw.session ?? 'MORNING'),
          periodNo: Number(targetRaw.periodNo ?? targetRaw.period ?? 1),
          subjectId: String(targetRaw.subjectId ?? 'TOAN'),
          ppctNumber:
            targetRaw.ppctNumber != null
              ? Number(targetRaw.ppctNumber)
              : targetRaw.ppctLessonNo != null
                ? Number(targetRaw.ppctLessonNo)
                : null,
          lessonTitle: String(targetRaw.lessonTitle ?? targetRaw.topic ?? ''),
          absentStudents: Array.isArray(targetRaw.absentStudents) ? targetRaw.absentStudents : [],
          comment: String(targetRaw.comment ?? ''),
          rating: targetRaw.rating ? String(targetRaw.rating) : null,
          signed: Boolean(targetRaw.signed ?? targetRaw.isSigned),
        });

        await page.goto('/portal/so-dau-bai', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByText(/Sổ đầu bài điện tử & Lịch báo giảng/i)
        ).toBeVisible({ timeout: 20000 });

        // Đảm bảo đang hiển thị thẻ tiết cần ghi
        const cardLocator = page.getByTestId(`today-lesson-card-${targetId}`);
        if ((await cardLocator.count()) === 0) {
          await page.getByLabel('Chọn ngày giảng dạy').first().click();
          const dropdown = page
            .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
            .last();
          await dropdown
            .locator('.ant-select-item-option')
            .filter({ hasText: /Tất cả các ngày trong tuần/i })
            .first()
            .click();
        }

        await expect(cardLocator).toBeVisible({ timeout: 15000 });
        await cardLocator.getByRole('button', { name: /Ghi & Ký sổ đầu bài/i }).click();

        const modal = page.getByRole('dialog');
        await expect(modal).toBeVisible();

        // Chọn từ gợi ý PPCT nếu có, hoặc nhập bài dạy theo PPCT
        const ppctSelect = modal.getByLabel('Chọn bài dạy theo phân phối chương trình');
        if ((await ppctSelect.count()) > 0) {
          await ppctSelect.first().click();
          const dropdown = page
            .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
            .last();
          const firstOpt = dropdown.locator('.ant-select-item-option').first();
          if ((await firstOpt.count()) > 0) {
            await firstOpt.click();
          }
        }

        const updatedTitle = 'Khảo sát sự biến thiên và vẽ đồ thị hàm số (Kiểm chứng SDB-01)';
        await modal.getByLabel('Tên bài dạy').fill(updatedTitle);
        await modal
          .getByLabel('Nhận xét tiết học')
          .fill('Lớp chuẩn bị bài đầy đủ, tích cực xây dựng bài.');
        await modal.getByRole('radio', { name: /Loại A — Tốt/i }).click();
        await modal.getByRole('button', { name: /Ký xác nhận/i }).click();

        await expect(modal).toBeHidden({ timeout: 15000 });

        // Tải lại trang để kiểm chứng dữ liệu đã lưu bền vững trên máy chủ
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(
          page.getByText(/Sổ đầu bài điện tử & Lịch báo giảng/i)
        ).toBeVisible({ timeout: 20000 });

        if ((await page.getByTestId(`today-lesson-card-${targetId}`).count()) === 0) {
          await page.getByLabel('Chọn ngày giảng dạy').first().click();
          const dropdown = page
            .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')
            .last();
          await dropdown
            .locator('.ant-select-item-option')
            .filter({ hasText: /Tất cả các ngày trong tuần/i })
            .first()
            .click();
        }

        const reloadedCard = page.getByTestId(`today-lesson-card-${targetId}`);
        await expect(reloadedCard).toContainText(updatedTitle, { timeout: 15000 });
        await expect(reloadedCard).toContainText(/Đã ký xác nhận/i);
        await expect(reloadedCard).toContainText(/Loại A — Tốt/i);

        const bodyText = await page.locator('body').innerText();
        expect(bodyText).not.toMatch(/\b(MORNING|AFTERNOON|REGULAR|SUBSTITUTE|MAKEUP|FORBIDDEN)\b/);

        await evidence(page, 'SDB-01', 1, 'R-GVBM', 'gvbm-ghi-va-ky-so-dau-bai-tiet-day');
      }
    );
  });

  test('SDB-02: GVCN mở sổ đầu bài lớp 12A1 dạng sổ giấy, kiểm tra nhãn tiếng Việt và không sửa được tiết môn khác', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    await withRolePage(
      browser,
      'demo_school_staff_0033',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        const meRes = await fetchJsonInPage(page, '/api/v1/auth/me');
        const meData = isRecord(meRes.body) && isRecord(meRes.body.data) ? meRes.body.data : meRes.body;
        const myFullName = isRecord(meData) ? String(meData.fullName ?? '') : '';

        await page.goto('/portal/so-dau-bai?tab=class-register', {
          waitUntil: 'domcontentloaded',
        });
        const paperTable = page.getByTestId('class-lesson-paper-table');
        await expect(paperTable).toBeVisible({ timeout: 20000 });

        await expect(page.locator('.ant-select-selection-item').filter({ hasText: /12A1/ })).toBeVisible();

        const tableText = await paperTable.innerText();
        expect(tableText).toMatch(/Buổi sáng|Buổi chiều/);
        expect(tableText).not.toMatch(/\b(MORNING|AFTERNOON|REGULAR|SUBSTITUTE|MAKEUP)\b/);

        // Kiểm tra các dòng của giáo viên bộ môn khác KHÔNG có nút "Ghi / Ký"
        const rows = paperTable.locator('tbody tr');
        const rowCount = await rows.count();
        expect(rowCount).toBeGreaterThan(0);

        let checkedColleagueRow = false;
        for (let i = 0; i < rowCount; i += 1) {
          const row = rows.nth(i);
          const rowText = await row.innerText();
          if (myFullName && !rowText.includes(myFullName)) {
            await expect(row.getByRole('button', { name: /Ghi \/ Ký/i })).toHaveCount(0);
            checkedColleagueRow = true;
          }
        }
        expect(checkedColleagueRow).toBe(true);

        await evidence(
          page,
          'SDB-02',
          1,
          'R-GVCN',
          'gvcn-xem-so-dau-bai-lop-12a1-khong-sua-tiet-khac'
        );
      }
    );
  });

  test('SDB-03: Giáo vụ xem thống kê tiết chưa ghi / dạy thay / dạy bù, duyệt khóa tuần lớp và mở khóa lại', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      'demo_school_staff_0046',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/so-dau-bai?tab=review-stats', {
          waitUntil: 'domcontentloaded',
        });
        await expect(page.getByText('Tổng số tiết trong tuần')).toBeVisible({ timeout: 20000 });
        await expect(page.getByText('Tiết chưa ghi').first()).toBeVisible();
        await expect(page.getByText('Tiết dạy thay').first()).toBeVisible();
        await expect(page.getByText('Tiết dạy bù').first()).toBeVisible();

        // Đọc trạng thái gốc trước khi bấm Duyệt tuần để đảm bảo teardown khôi phục 100%
        const yearsRes = await fetchJsonInPage(page, '/api/v1/academic-years');
        const years = extractDataList(yearsRes.body, ['items']);
        const curYear = years.find((y) => y.isCurrent === true) ?? years[0];
        const termsRes = await fetchJsonInPage(
          page,
          `/api/v1/academic-years/${Number(curYear?.id ?? 0)}/terms`
        );
        const terms = extractDataList(termsRes.body, ['items']);
        const curTermId = Number((terms.find((t) => t.isCurrent === true) ?? terms[0])?.id ?? 0);

        const weeksRes3 = await fetchJsonInPage(
          page,
          `/api/v1/lesson-logs/weeks?termId=${curTermId}`
        );
        const weeks3 = extractDataList(weeksRes3.body, ['weeks', 'items']);
        const curWeek3 =
          weeks3.find((w) => w.isCurrent === true) ?? weeks3[weeks3.length - 1];
        const curWeekNumber3 = Number(curWeek3?.weekNumber ?? 13);

        const statsRes = await fetchJsonInPage(
          page,
          `/api/v1/lesson-logs/stats?termId=${curTermId}&weekNumber=${curWeekNumber3}`
        );
        const approvals = extractDataList(statsRes.body, ['weekApprovals', 'approvals', 'byClass']);
        const openRow =
          approvals.find((r) => String(r.status ?? r.weekStatus ?? 'OPEN').toUpperCase() === 'OPEN') ??
          approvals[0];

        if (openRow) {
          const targetClassId = Number(openRow.classId ?? openRow.id);
          const targetClassName = String(openRow.className ?? openRow.name ?? '');
          const origStatus = String(openRow.status ?? openRow.weekStatus ?? 'OPEN').toUpperCase();

          teardownState.lockedWeeks.push({
            termId: curTermId,
            weekNumber: Number(openRow.weekNumber ?? curWeekNumber3),
            classId: targetClassId,
            originallyApproved: origStatus === 'APPROVED',
          });

          const approveBtn = page.getByRole('button', {
            name: new RegExp(`Duyệt tuần lớp ${targetClassName}`, 'i'),
          });
          if ((await approveBtn.count()) > 0) {
            await approveBtn.first().click();
            await page.locator('.ant-popover button.ant-btn-primary').last().click();
            await expect(
              page.getByRole('button', {
                name: new RegExp(`Mở khóa tuần lớp ${targetClassName}`, 'i'),
              })
            ).toBeVisible({ timeout: 15000 });
          }

          await evidence(
            page,
            'SDB-03',
            1,
            'R-GVU',
            'giao-vu-thong-ke-va-duyet-khoa-tuan-so-dau-bai'
          );

          // Mở khóa lại ngay trong luồng kiểm thử nếu ban đầu đang mở
          if (origStatus !== 'APPROVED') {
            const unlockBtn = page.getByRole('button', {
              name: new RegExp(`Mở khóa tuần lớp ${targetClassName}`, 'i'),
            });
            if ((await unlockBtn.count()) > 0) {
              await unlockBtn.first().click();
              await page.locator('.ant-popover button.ant-btn-primary').last().click();
              await expect(
                page.getByRole('button', {
                  name: new RegExp(`Duyệt tuần lớp ${targetClassName}`, 'i'),
                })
              ).toBeVisible({ timeout: 15000 });
            }
          }
        } else {
          await evidence(
            page,
            'SDB-03',
            1,
            'R-GVU',
            'giao-vu-thong-ke-so-dau-bai'
          );
        }
      }
    );
  });

  test('SDB-04: GVBM mở Lịch báo giảng tuần và xem trước bản in chuẩn khổ A4', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    await withRolePage(
      browser,
      'demo_school_staff_0001',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/so-dau-bai/lich-bao-giang', {
          waitUntil: 'domcontentloaded',
        });
        const printBtn = page.getByRole('button', {
          name: /Xem bản in A4 \/ In lịch báo giảng/i,
        });
        await expect(printBtn).toBeVisible({ timeout: 20000 });
        await printBtn.click();

        const printFrame = page.locator('iframe[title="Bản in lịch báo giảng tuần"]');
        await expect(printFrame).toBeVisible({ timeout: 15000 });
        const srcDoc = await printFrame.getAttribute('srcdoc');
        expect(srcDoc).toContain('TRƯỜNG THPT PHAN VĂN HỚN — LỊCH BÁO GIẢNG TUẦN');

        await evidence(
          page,
          'SDB-04',
          1,
          'R-GVBM',
          'gvbm-xem-ban-in-a4-lich-bao-giang-tuan'
        );
      }
    );
  });

  test('SDB-05: Màn hình di động 390×844 không tràn ngang & Học sinh bị chặn truy cập lịch sự', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    // 5A. Kiểm tra bố cục thẻ di động 390×844 không tràn ngang
    await withRolePage(
      browser,
      'demo_school_staff_0001',
      'Demo@2026',
      { width: 390, height: 844 },
      async (page) => {
        await page.goto('/portal/so-dau-bai?tab=class-register', {
          waitUntil: 'domcontentloaded',
        });
        await expect(
          page.getByText(/Sổ đầu bài điện tử & Lịch báo giảng/i)
        ).toBeVisible({ timeout: 20000 });

        const dims = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(dims.scrollWidth).toBeLessThanOrEqual(dims.innerWidth + 1);

        await evidence(
          page,
          'SDB-05',
          1,
          'R-GVBM',
          'so-dau-bai-di-dong-390px-khong-tran-ngang'
        );
      }
    );

    // 5B. Kiểm tra Học sinh không thấy menu Sổ đầu bài và bị chặn khi vào URL trực tiếp
    await withRolePage(
      browser,
      'demo_school_student_0338',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('a[href*="/portal/so-dau-bai"]')).toHaveCount(0);

        await page.goto('/portal/so-dau-bai', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByText(/Không thuộc phạm vi truy cập Sổ đầu bài điện tử/i)
        ).toBeVisible({ timeout: 15000 });

        const bodyText = await page.locator('body').innerText();
        expect(bodyText).not.toContain('FORBIDDEN');

        await evidence(
          page,
          'SDB-05',
          2,
          'R-HS',
          'hoc-sinh-bi-chan-truy-cap-so-dau-bai'
        );
      }
    );
  });
});
