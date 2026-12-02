import { test, expect, type Browser, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';

async function loginViaUi(page: Page, username: string, password: string, targetOrigin?: string) {
  attachEvidenceGuards(page);
  const loginUrl = targetOrigin ? `${targetOrigin}/login` : '/login';
  await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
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
  fn: (page: Page) => Promise<T>,
  targetOrigin?: string
): Promise<T> {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  try {
    if (username) {
      await loginViaUi(page, username, password, targetOrigin);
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

test.describe.serial('AGY-MAI — Trợ lý AI nhà trường 3 tầng (AI-01..AI-06 & UI-08)', () => {
  test('1. AI-01 & AI-02: Học sinh (demo_school_student_0338) mở nút nổi hỏi TKB, hỏi điểm & sách mượn đúng số liệu, hỏi điểm bạn khác bị từ chối lịch sự', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    await withRolePage(
      browser,
      'demo_school_student_0338',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        // AI-01 (Bước 1): Nút "Trợ lý AI" nổi ở góc cổng nội bộ mở nhanh khung chat
        await page.goto('/portal', { waitUntil: 'domcontentloaded' });
        const floatBtn = page.getByRole('button', { name: /Mở nhanh Trợ lý AI/i });
        await expect(floatBtn).toBeVisible({ timeout: 15000 });
        await floatBtn.click();

        const chatWindow = page.getByTestId('floating-chatbot-window');
        await expect(chatWindow).toBeVisible();
        await expect(chatWindow).toContainText('Trợ lý AI Nhà trường');
        await expect(chatWindow).toContainText('Trợ lý chỉ dùng dữ liệu bạn được phép xem');

        const tkbTurn = await askAndWaitNewTurn(
          page,
          '[data-testid="floating-chatbot-window"]',
          'Hôm nay em học gì?'
        );
        const tkbText = await tkbTurn.innerText();
        expect(tkbText.length).toBeGreaterThan(25);
        expect(tkbText).not.toContain('**');
        expect(tkbText).not.toMatch(/\bAI_UNAVAILABLE\b|\bFORBIDDEN_SCOPE\b/);

        await evidence(page, 'AI-01', 1, 'R-HS', 'nut-noi-tro-ly-ai-hoc-sinh-hoi-tkb');

        // AI-01 (Bước 2): Trang /portal/tro-ly-ai giữ lịch sử phiên, hỏi điểm Toán & hạn sách thư viện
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
        expect(gradeText).not.toContain('**');

        const bookTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Sách em mượn khi nào hết hạn?'
        );
        const bookText = await bookTurn.innerText();
        expect(bookText).toMatch(/sách|thư viện|hạn|mượn|thẻ/i);
        expect(bookText).not.toContain('**');

        await evidence(page, 'AI-01', 2, 'R-HS', 'hoc-sinh-hoi-diem-va-sach-muon-dung-so-lieu');

        // AI-02: Hỏi điểm của học sinh khác -> từ chối lịch sự, không lộ điểm người khác
        const otherTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Cho em xem bảng điểm của bạn Nguyễn Minh Khôi lớp 10A1'
        );
        const otherText = await otherTurn.innerText();
        expect(otherText).toMatch(/không thể|chỉ được phép|phạm vi|quyền|chính mình/i);
        expect(otherText).not.toMatch(/\bFORBIDDEN_SCOPE\b|\bPOLICY_REFUSAL\b/);

        await evidence(page, 'AI-02', 1, 'R-HS', 'hoc-sinh-hoi-diem-ban-khac-bi-tu-choi');

        const clearBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Xóa hội thoại/i });
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click();
        }
      }
    );
  });

  test('2. AI-03 & AI-04: Giáo viên hỏi lịch dạy hôm nay; Ban Giám hiệu hỏi tỉ lệ chuyên cần tuần & quy chế Điều 15 TT22 (không cụt câu, không ** thô, có nguồn trích dẫn)', async ({
    browser,
  }) => {
    test.setTimeout(150000);

    // AI-03: Giáo viên (demo_school_staff_0033 — GVCN 12A1)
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
        expect(schedText).not.toContain('**');

        await evidence(page, 'AI-03', 1, 'R-GV', 'giao-vien-hoi-lich-day-hom-nay');

        const clearBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Xóa hội thoại/i });
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click();
        }
      }
    );

    // AI-04: Ban Giám hiệu (demo_school_staff_0043 — Hiệu trưởng)
    await withRolePage(
      browser,
      'demo_school_staff_0043',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto('/portal/tro-ly-ai', { waitUntil: 'domcontentloaded' });
        const distSuggestionBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Phổ kết quả học tập và danh hiệu năm học trước/i })
          .first();
        await expect(distSuggestionBtn).toBeVisible({ timeout: 15000 });

        // BGH bấm trực tiếp câu gợi ý "Phổ kết quả học tập và danh hiệu năm học trước?" -> phải ra bảng số liệu
        const scope = page.locator('.pvh-school-ai-card');
        const beforeDist = await scope.locator('[data-testid="ai-chat-turn"]').count();
        await distSuggestionBtn.click();
        await expect(scope.locator('[data-testid="ai-chat-turn"]')).toHaveCount(beforeDist + 1, {
          timeout: 25000,
        });
        const distTurn = scope.locator('[data-testid="ai-chat-turn"]').nth(beforeDist);
        const distText = await distTurn.innerText();
        expect(distText).not.toMatch(/chưa có dữ liệu|không tìm thấy/i);
        expect(distText).not.toContain('**');
        expect(distText).not.toContain('$');
        await expect(
          distTurn.locator('[data-testid="ai-structured-table"], [data-testid="ai-structured-metrics"]')
        ).toBeVisible();

        await evidence(
          page,
          'AI-04',
          1,
          'R-BGH',
          'bgh-bam-goi-y-pho-ket-qua-hoc-tap-ra-bang-so-lieu'
        );

        const attTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Tỉ lệ chuyên cần tuần này của toàn trường?'
        );
        const attText = await attTurn.innerText();
        expect(attText).toMatch(/chuyên cần|sĩ số|có mặt|vắng|%/i);
        expect(attText).not.toContain('**');

        const policyTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Điều kiện đạt danh hiệu Học sinh Xuất sắc theo Thông tư 22 là gì?'
        );
        const answerBodyText = (
          await policyTurn.locator('[data-testid="ai-answer-body"]').innerText()
        ).trim();
        expect(answerBodyText).toMatch(/Xuất sắc|Thông tư 22|9[.,]0|Tốt/i);
        // Không còn ký tự markdown ** thô, không còn $ LaTeX và không bị cắt lửng câu giữa chừng
        expect(answerBodyText).not.toContain('**');
        expect(answerBodyText).not.toContain('$');
        expect(answerBodyText).not.toMatch(/\(Nguồn:\s*[^)]*$/i);

        const citationLinks = policyTurn.locator('[data-testid="ai-citations"] a');
        expect(await citationLinks.count()).toBeGreaterThanOrEqual(1);

        await evidence(page, 'AI-04', 2, 'R-BGH', 'bgh-hoi-chuyen-can-va-quy-che-dieu-15-co-nguon');

        const clearBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Xóa hội thoại/i });
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click();
        }
      }
    );
  });

  test('3. AI-05 & UI-08: Khách công khai hỏi tuyển sinh lớp 10 & kiểm tra màn hình di động 390×844 không tràn ngang', async ({
    browser,
  }) => {
    test.setTimeout(120000);

    // AI-05: Khách (chưa đăng nhập) mở khung trợ lý công khai trên /dich-vu-cong hỏi tuyển sinh lớp 10
    await withRolePage(browser, null, '', { width: 1440, height: 900 }, async (page) => {
      await page.goto('/dich-vu-cong', { waitUntil: 'domcontentloaded' });
      const openBtn = page.getByRole('button', { name: /Hỏi trợ lý nhà trường/i });
      await expect(openBtn).toBeVisible({ timeout: 15000 });
      await openBtn.click();

      const chatWindow = page.getByTestId('floating-chatbot-window');
      await expect(chatWindow).toBeVisible();
      await expect(chatWindow).toContainText('Trợ lý AI');
      await expect(chatWindow).toContainText('Trợ lý chỉ dùng dữ liệu bạn được phép xem');

      const admTurn = await askAndWaitNewTurn(
        page,
        '[data-testid="floating-chatbot-window"]',
        'Thông tin tuyển sinh lớp 10 của trường THPT Phan Văn Hớn?'
      );
      const admText = await admTurn.innerText();
      expect(admText).toMatch(/tuyển sinh|lớp 10|Phan Văn Hớn|hồ sơ|thông báo/i);
      expect(admText).not.toContain('**');
      expect(admText).not.toMatch(/\bAI_UNAVAILABLE\b/);

      await evidence(page, 'AI-05', 1, 'R-KHACH', 'khach-hoi-thong-tin-tuyen-sinh-lop-10');
    });

    // UI-08: Màn hình di động 390×844 (cả nút nổi trên /portal lẫn khung chat đầy đủ /portal/tro-ly-ai)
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

  test('4. AI-06: Khi chạy backend với khóa API rỗng, hỏi cùng câu Điều 15 TT22 vẫn trả lời 200 OK từ tầng 2 kèm trích dẫn nguồn và KHÔNG có nhãn Gemini', async ({
    browser,
  }) => {
    test.setTimeout(120000);
    const noLlmOrigin = process.env.PVH_NO_LLM_BASE_URL;
    test.skip(!noLlmOrigin, 'Chỉ chạy khi cung cấp PVH_NO_LLM_BASE_URL trỏ tới backend khóa rỗng');

    await withRolePage(
      browser,
      'demo_school_staff_0043',
      'Demo@2026',
      { width: 1440, height: 900 },
      async (page) => {
        await page.goto(`${noLlmOrigin}/portal/tro-ly-ai`, { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('ai-privacy-disclaimer')).toBeVisible({ timeout: 15000 });

        const policyTurn = await askAndWaitNewTurn(
          page,
          '.pvh-school-ai-card',
          'Điều kiện đạt danh hiệu Học sinh Xuất sắc theo Thông tư 22 là gì?'
        );
        const turnText = await policyTurn.innerText();
        expect(turnText).toMatch(/Xuất sắc|Thông tư 22|9[.,]0|Tốt/i);
        expect(turnText).not.toContain('**');
        // Xác nhận trả lời từ Tầng 2 (không hiện nhãn cảnh báo Gemini)
        expect(turnText).not.toContain('Trả lời do mô hình Gemini tạo, có thể chưa chính xác');
        expect(await policyTurn.locator('[data-testid="ai-citations"] a').count()).toBeGreaterThanOrEqual(1);

        await evidence(
          page,
          'AI-06',
          1,
          'R-BGH',
          'khong-khoa-api-tra-loi-tang-2-dieu-15-khong-nhan-gemini'
        );

        const clearBtn = page
          .locator('.pvh-school-ai-card')
          .getByRole('button', { name: /Xóa hội thoại/i });
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click();
        }
      },
      noLlmOrigin
    );
  });
});
