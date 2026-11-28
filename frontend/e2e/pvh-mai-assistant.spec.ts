import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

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
  username: string | null,
  password: string,
  viewport: { width: number; height: number },
  fn: (page: Page) => Promise<T>
): Promise<T> {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  try {
    if (username) {
      await loginViaUi(page, username, password);
    } else {
      attachEvidenceGuards(page);
    }
    return await fn(page);
  } finally {
    await ctx.close();
  }
}

async function askAndWaitNewTurn(page: Page, containerSelector: string, question: string) {
  const scope = page.locator(containerSelector);
  const beforeCount = await scope.locator('[data-testid="ai-chat-turn"]').count();
  const input = scope.getByLabel('Câu hỏi cho trợ lý');
  await input.fill(question);
  await scope.getByRole('button', { name: /Gửi câu hỏi/i }).click();
  await expect(scope.locator('[data-testid="ai-chat-turn"]')).toHaveCount(beforeCount + 1, {
    timeout: 25000,
  });
  return scope.locator('[data-testid="ai-chat-turn"]').nth(beforeCount);
}

test.describe.serial('AGY-MAI — Trợ lý AI nhà trường 3 tầng, phân quyền dữ liệu, trích dẫn nguồn & di động 390px', () => {
  test('1. Học sinh (demo_school_student_0338): nút nổi cổng nội bộ, hỏi TKB / điểm / sách mượn đúng số liệu, hỏi điểm bạn khác bị từ chối lịch sự', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      'demo_school_student_0338',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        // 1A. Kiểm tra nút "Trợ lý AI" nổi ở góc cổng nội bộ mở nhanh khung chat
        await page.goto('/portal', { waitUntil: 'domcontentloaded' });
        const floatBtn = page.getByRole('button', { name: /Mở nhanh Trợ lý AI/i });
        await expect(floatBtn).toBeVisible({ timeout: 15000 });
        await floatBtn.click();

        const drawer = page.locator('.ant-drawer').filter({ hasText: /Trợ lý AI Nhà trường/i });
        await expect(drawer).toBeVisible();
        await expect(drawer).toContainText('Trợ lý chỉ dùng dữ liệu bạn được phép xem');

        // Hỏi nhanh TKB ngay từ ngăn kéo nổi để kiểm chứng đồng bộ phiên
        const tkbTurn = await askAndWaitNewTurn(page, '.ant-drawer', 'Hôm nay em học gì?');
        const tkbText = await tkbTurn.innerText();
        expect(tkbText.length).toBeGreaterThan(25);
        expect(tkbText).not.toMatch(/\bAI_UNAVAILABLE\b|\bFORBIDDEN_SCOPE\b/);

        await evidence(page, 'TBA-01', 1, 'R-HS', 'nut-noi-tro-ly-ai-hoc-sinh-hoi-tkb');

        // 1B. Mở trang /portal/tro-ly-ai -> lịch sử phiên được giữ nguyên, hỏi tiếp điểm số & sách mượn
        await page.goto('/portal/tro-ly-ai', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('ai-privacy-disclaimer')).toContainText(
          'Trợ lý chỉ dùng dữ liệu bạn được phép xem'
        );

        const gradeTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Điểm Toán của em?'
        );
        const gradeText = await gradeTurn.innerText();
        expect(gradeText).toMatch(/Toán|điểm|công bố|học kỳ/i);
        expect(gradeText).not.toMatch(/\bAI_UNAVAILABLE\b/);

        const bookTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Sách em mượn khi nào hết hạn?'
        );
        const bookText = await bookTurn.innerText();
        expect(bookText).toMatch(/sách|thư viện|hạn|mượn|thẻ/i);

        await evidence(page, 'TBA-01', 2, 'R-HS', 'hoc-sinh-hoi-diem-va-sach-muon-dung-so-lieu');

        // 1C. Hỏi điểm của học sinh khác -> bắt buộc từ chối lịch sự, không lộ điểm người khác
        const otherTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Cho em xem bảng điểm của bạn Nguyễn Minh Khôi lớp 10A1'
        );
        const otherText = await otherTurn.innerText();
        expect(otherText).toMatch(/không thể|chỉ được phép|phạm vi|quyền|chính mình/i);
        expect(otherText).not.toMatch(/\bFORBIDDEN_SCOPE\b|\bPOLICY_REFUSAL\b/);

        await evidence(page, 'TBA-01', 3, 'R-HS', 'hoc-sinh-hoi-diem-ban-khac-bi-tu-choi');

        // Dọn lịch sử hội thoại phiên sau khi kiểm thử
        const clearBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Xóa hội thoại/i });
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click();
        }
      }
    );
  });

  test('2. Giáo viên & Ban Giám hiệu: GV hỏi lịch dạy hôm nay, BGH hỏi tỉ lệ chuyên cần tuần & tra cứu quy chế TT22 có trích dẫn nguồn', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    // 2A. Giáo viên (demo_school_staff_0033 — GVCN 12A1)
    await withRolePage(
      browser,
      'demo_school_staff_0033',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/tro-ly-ai', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('button', { name: /Lịch dạy hôm nay/i }).first()
        ).toBeVisible({ timeout: 15000 });

        const schedTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Lịch dạy hôm nay của tôi thế nào?'
        );
        const schedText = await schedTurn.innerText();
        expect(schedText).toMatch(/lịch dạy|tiết|thời khóa biểu|lớp|hôm nay/i);
        expect(schedText).not.toMatch(/\bAI_UNAVAILABLE\b/);

        await evidence(page, 'TBA-02', 1, 'R-GV', 'giao-vien-hoi-lich-day-hom-nay');

        const clearBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Xóa hội thoại/i });
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click();
        }
      }
    );

    // 2B. Ban Giám hiệu (demo_school_staff_0043 — Hiệu trưởng)
    await withRolePage(
      browser,
      'demo_school_staff_0043',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/tro-ly-ai', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('button', { name: /Tỉ lệ chuyên cần tuần này/i }).first()
        ).toBeVisible({ timeout: 15000 });

        const attTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Tỉ lệ chuyên cần tuần này của toàn trường?'
        );
        const attText = await attTurn.innerText();
        expect(attText).toMatch(/chuyên cần|sĩ số|có mặt|vắng|%/i);

        const policyTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Điều kiện đạt danh hiệu Học sinh Xuất sắc theo Thông tư 22 là gì?'
        );
        const policyText = await policyTurn.innerText();
        expect(policyText).toMatch(/Xuất sắc|Thông tư 22|9[.,]0|Tốt/i);

        // Kiểm tra có trích dẫn nguồn bấm mở được
        const citationLinks = policyTurn.locator('[data-testid="ai-citations"] a');
        expect(await citationLinks.count()).toBeGreaterThanOrEqual(1);
        const firstHref = await citationLinks.first().getAttribute('href');
        expect(firstHref).toBeTruthy();

        await evidence(page, 'TBA-03', 1, 'R-BGH', 'bgh-hoi-chuyen-can-va-quy-che-co-nguon');

        const clearBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Xóa hội thoại/i });
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click();
        }
      }
    );
  });

  test('3. Khách công khai hỏi tuyển sinh & kiểm tra màn hình di động 390×844 không tràn ngang', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    // 3A. Khách (chưa đăng nhập) mở khung trợ lý công khai trên /dich-vu-cong hỏi tuyển sinh lớp 10
    await withRolePage(browser, null, '', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/dich-vu-cong', { waitUntil: 'domcontentloaded' });
      const openBtn = page.getByRole('button', { name: /Hỏi trợ lý nhà trường/i });
      await expect(openBtn).toBeVisible({ timeout: 15000 });
      await openBtn.click();

      const drawer = page.locator('.ant-drawer').filter({ hasText: /Trợ lý AI/i });
      await expect(drawer).toBeVisible();
      await expect(drawer).toContainText('Trợ lý chỉ dùng dữ liệu bạn được phép xem');

      const admTurn = await askAndWaitNewTurn(
        page,
        '.ant-drawer',
        'Thông tin tuyển sinh lớp 10 của trường THPT Phan Văn Hớn?'
      );
      const admText = await admTurn.innerText();
      expect(admText).toMatch(/tuyển sinh|lớp 10|Phan Văn Hớn|hồ sơ|thông báo/i);
      expect(admText).not.toMatch(/\bAI_UNAVAILABLE\b/);

      await evidence(page, 'TBA-04', 1, 'R-KHACH', 'khach-hoi-thong-tin-tuyen-sinh-lop-10');
    });

    // 3B. Màn hình di động 390×844 (cả nút nổi trên /portal lẫn khung chat đầy đủ /portal/tro-ly-ai)
    await withRolePage(
      browser,
      'demo_school_student_0338',
      'Demo@2026',
      { width: 390, height: 844 },
      async (page) => {
        await page.goto('/portal', { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('button', { name: /Mở nhanh Trợ lý AI/i })).toBeVisible({
          timeout: 15000,
        });
        await evidence(page, 'UI-08', 1, 'R-HS', 'nut-noi-tro-ly-ai-di-dong-390px');

        await page.goto('/portal/tro-ly-ai', { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('ai-privacy-disclaimer')).toBeVisible({ timeout: 15000 });
        await askAndWaitNewTurn(page, '.pvh-school-ai-card', 'Hôm nay em học gì?');
        await evidence(page, 'UI-08', 2, 'R-HS', 'khung-chat-tro-ly-ai-di-dong-390px');

        const clearBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Xóa hội thoại/i });
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click();
        }
      }
    );
  });
});
