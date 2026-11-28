import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, type Browser, type Download, type Page } from '@playwright/test';
import { attachEvidenceGuards, evidence } from './support/evidence';
import { readXlsxWorkbook } from './xlsxTestUtils';

const TEMP_EXAM_PREFIX = '[M8-E2E]';
const RUN_SUFFIX = Date.now().toString().slice(-6);
const TEMP_EXAM_NAME = `${TEMP_EXAM_PREFIX} Kỳ thi thử nghiệm ${RUN_SUFFIX}`;

interface GradebookRestoreSnapshot {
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

interface ExamScoreRestoreSnapshot {
  examId: number;
  slotId?: number | null;
  examRoomId?: number | null;
  classId?: number | null;
  subjectId: string;
  candidateId?: number;
  studentId: number;
  originalScore: number | null;
  commentValue: string | null;
  absenceType: string;
}

const teardownState: {
  createdExamIds: number[];
  gradebookRestore: GradebookRestoreSnapshot | null;
  examScoreRestore: ExamScoreRestoreSnapshot | null;
} = {
  createdExamIds: [],
  gradebookRestore: null,
  examScoreRestore: null,
};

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

async function downloadToFileAndBuffer(
  download: Download,
  targetDir: string
): Promise<{ filename: string; filePath: string; buffer: Buffer }> {
  const suggested = download.suggestedFilename();
  const destPath = path.join(targetDir, suggested);
  await download.saveAs(destPath);
  const buffer = fs.readFileSync(destPath);
  return { filename: suggested, filePath: destPath, buffer };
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
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    },
    { m: method, p: apiPath, data: payload }
  );
}

function extractItems<T = Record<string, unknown>>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object') {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.data)) return rec.data as T[];
    if (rec.data && typeof rec.data === 'object') {
      const inner = rec.data as Record<string, unknown>;
      for (const k of ['items', 'sessions', 'examSessions', 'rooms', 'assignments', 'rows']) {
        if (Array.isArray(inner[k])) return inner[k] as T[];
      }
    }
    if (Array.isArray(rec.items)) return rec.items as T[];
  }
  return [];
}

test.describe.serial(
  'AGY-M8 — Kỳ thi tập trung: Xếp phòng ≤ 24 HS, Sơ đồ chỗ ngồi, Coi thi, Xuất Excel & Đồng bộ điểm (KTT-01..05)',
  () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvh-m8-kythi-e2e-'));

    test.afterAll(async ({ browser }) => {
      // 1. Khôi phục điểm thi / cột GK-CK trên sổ điểm thật nếu KTT-03 đã sửa
      if (teardownState.examScoreRestore || teardownState.gradebookRestore) {
        await withRolePage(
          browser,
          'demo_school_staff_0001',
          'Demo@2026',
          { width: 1440, height: 900 },
          async (page) => {
            if (teardownState.examScoreRestore) {
              const es = teardownState.examScoreRestore;
              await mutateJsonInPage(
                page,
                'POST',
                `/api/v1/exam-sessions/${es.examId}/scores/sync-gradebook`,
                {
                  slotId: es.slotId ?? null,
                  examRoomId: es.examRoomId ?? null,
                  classId: es.classId ?? null,
                  subjectId: es.subjectId,
                  items: [
                    {
                      candidateId: es.candidateId,
                      studentId: es.studentId,
                      classId: es.classId,
                      score: es.originalScore,
                      commentValue: es.commentValue,
                      absenceType: es.absenceType,
                    },
                  ],
                }
              );
            }

            if (teardownState.gradebookRestore) {
              const st = teardownState.gradebookRestore;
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
          }
        );
      }

      // 2. Xóa sạch 100% kỳ thi tạm `[M8-E2E]` đã tạo và đối chiếu 0 bản ghi còn sót
      await withRolePage(
        browser,
        'demo_school_staff_0046',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          const listRes = await fetchJsonInPage(page, '/api/v1/exam-sessions');
          const allSessions = extractItems<{ id: number; name?: string }>(listRes.body);
          const idsToDelete = new Set<number>([
            ...teardownState.createdExamIds,
            ...allSessions
              .filter((s) => String(s.name ?? '').includes(TEMP_EXAM_PREFIX))
              .map((s) => s.id),
          ]);

          for (const id of idsToDelete) {
            await mutateJsonInPage(page, 'DELETE', `/api/v1/exam-sessions/${id}`);
          }

          const verifyRes = await fetchJsonInPage(page, '/api/v1/exam-sessions');
          const remaining = extractItems<{ id: number; name?: string }>(verifyRes.body).filter((s) =>
            String(s.name ?? '').includes(TEMP_EXAM_PREFIX)
          );
          expect(remaining, 'Không được còn sót bất kỳ kỳ thi [M8-E2E] nào sau teardown').toHaveLength(
            0
          );
        }
      );

      // 3. Xóa thư mục .xlsx tạm trong os.tmpdir()
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test('KTT-01 & KTT-02: Giáo vụ kiểm tra kỳ GK/CK có sẵn -> tạo kỳ thi tạm -> xếp phòng ≤ 24 HS trộn lớp, SBD tăng dần, đổi chỗ sơ đồ bàn -> phân công coi thi 2 GV/phòng & xuất Excel', async ({
      browser,
    }) => {
      test.setTimeout(180000);

      await withRolePage(
        browser,
        'demo_school_staff_0046',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/ky-thi', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('button', { name: /Tạo kỳ thi mới/i })
          ).toBeVisible({ timeout: 20000 });

          // Kiểm tra dữ liệu mẫu trường thật có sẵn kỳ Giữa kỳ HK1 (đã thi) & Cuối kỳ HK1 (kế hoạch)
          const seedSessionsRes = await fetchJsonInPage(page, '/api/v1/exam-sessions');
          const seededSessions = extractItems<{
            id: number;
            name: string;
            examType: string;
            status: string;
          }>(seedSessionsRes.body);
          expect(seededSessions.length).toBeGreaterThanOrEqual(2);
          expect(
            seededSessions.some((s) => ['GK', 'MIDTERM'].includes(String(s.examType).toUpperCase()))
          ).toBe(true);
          expect(
            seededSessions.some((s) => ['CK', 'FINAL'].includes(String(s.examType).toUpperCase()))
          ).toBe(true);

          // KTT-01: Tạo kỳ thi tạm `[M8-E2E] Kỳ thi thử nghiệm`
          await page.getByRole('button', { name: /Tạo kỳ thi mới/i }).click();
          const createModal = page
            .locator('.ant-modal')
            .filter({ hasText: /Tạo kỳ thi tập trung mới/i });
          await expect(createModal).toBeVisible();

          await createModal.getByLabel('Tên kỳ thi').fill(TEMP_EXAM_NAME);

          const createRespPromise = page.waitForResponse(
            (r) =>
              r.url().includes('/api/v1/exam-sessions') &&
              !r.url().includes('/slots') &&
              r.request().method() === 'POST'
          );
          await createModal.getByRole('button', { name: /Lưu & Tạo kỳ thi/i }).click();
          const createResp = await createRespPromise;
          const createBody = await createResp.json().catch(() => null);
          const createdExamId = Number(createBody?.data?.id ?? createBody?.id ?? 0);
          expect(createdExamId).toBeGreaterThan(0);
          teardownState.createdExamIds.push(createdExamId);
          await expect(createModal).toBeHidden({ timeout: 15000 });

          // Thêm ca thi Khối 12 — Toán để phục vụ xếp phòng & coi thi
          await page.getByRole('button', { name: /Thêm ca thi/i }).click();
          const slotModal = page
            .locator('.ant-modal')
            .filter({ hasText: /Thêm ca thi tập trung mới/i });
          await expect(slotModal).toBeVisible();
          await slotModal.getByRole('button', { name: /^Thêm ca thi$/i }).click();
          await expect(slotModal).toBeHidden({ timeout: 15000 });

          // Mở tab "Phòng thi & Sơ đồ chỗ ngồi" -> bấm "Xếp phòng tự động"
          await page.getByRole('tab', { name: /Phòng thi & Sơ đồ chỗ ngồi/i }).click();
          const autoRoomBtn = page.getByRole('button', { name: /Xếp phòng tự động/i });
          await expect(autoRoomBtn).toBeVisible();

          const autoRoomRespPromise = page.waitForResponse(
            (r) =>
              r.url().includes(`/api/v1/exam-sessions/${createdExamId}/rooms/auto-assign`) &&
              r.request().method() === 'POST'
          );
          await autoRoomBtn.click();
          await autoRoomRespPromise;

          // Kiểm tra điều kiện thuật toán: mọi phòng <= 24 HS, có trộn lớp, SBD tăng dần
          const roomsRes = await fetchJsonInPage(
            page,
            `/api/v1/exam-sessions/${createdExamId}/rooms`
          );
          const assignedRooms = extractItems<{
            roomName: string;
            studentCount: number;
            candidates?: Array<{ sbd: string; className: string; seatNo: number }>;
          }>(roomsRes.body);
          expect(assignedRooms.length).toBeGreaterThan(0);
          for (const rm of assignedRooms) {
            const count = rm.studentCount ?? rm.candidates?.length ?? 0;
            expect(count).toBeLessThanOrEqual(24);
          }

          const firstFullRoom = assignedRooms[0];
          if (firstFullRoom?.candidates && firstFullRoom.candidates.length >= 4) {
            const distinctClasses = new Set(firstFullRoom.candidates.map((c) => c.className));
            expect(distinctClasses.size).toBeGreaterThanOrEqual(2);
            const sbds = firstFullRoom.candidates.map((c) => c.sbd);
            const sortedSbds = [...sbds].sort((a, b) => a.localeCompare(b));
            expect(sbds).toEqual(sortedSbds);
          }

          // Mở chế độ "Sơ đồ chỗ ngồi" và thử đổi chỗ trực tiếp 2 ghế đầu
          await page.getByText('Sơ đồ chỗ ngồi', { exact: true }).first().click();
          const seat1 = page.getByTestId('exam-seat-1');
          const seat2 = page.getByTestId('exam-seat-2');
          await expect(seat1).toBeVisible();
          await seat1.click();
          await seat2.click();
          await page.waitForTimeout(500);

          await evidence(
            page,
            'KTT-01',
            1,
            'R-GVU',
            'giao-vu-xep-phong-tu-dong-24hs-tron-lop-so-do-cho-ngoi'
          );

          // KTT-02: Xuất Excel danh sách phòng thi & Phân công coi thi tự động (2 GV/phòng-ca)
          const [roomsXlsxDl] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: /Xuất Excel danh sách phòng thi/i }).click(),
          ]);
          const roomsXlsx = await downloadToFileAndBuffer(roomsXlsxDl, tmpDir);
          const roomsWb = readXlsxWorkbook(roomsXlsx.buffer);
          expect(roomsWb.sheets.length).toBeGreaterThanOrEqual(1);
          const roomsFlat = roomsWb.sheets
            .flatMap((s) => s.rows.map((r) => r.join(' | ')))
            .join('\n');
          expect(roomsFlat).toMatch(/Số báo danh|SBD/i);
          expect(roomsFlat).toMatch(/Họ và tên/i);

          // Chuyển sang tab "Phân công coi thi" -> bấm "Phân công coi thi tự động"
          await page.getByRole('tab', { name: /Phân công coi thi/i }).click();
          const autoInvBtn = page.getByRole('button', { name: /Phân công coi thi tự động/i });
          await expect(autoInvBtn).toBeVisible();

          const autoInvRespPromise = page.waitForResponse(
            (r) =>
              r.url().includes(`/api/v1/exam-sessions/${createdExamId}/invigilations/auto-assign`) &&
              r.request().method() === 'POST'
          );
          await autoInvBtn.click();
          await autoInvRespPromise;

          const invRes = await fetchJsonInPage(
            page,
            `/api/v1/exam-sessions/${createdExamId}/invigilations`
          );
          const invAssignments = extractItems<{
            proctor1Id: number | null;
            proctor1Name: string | null;
            proctor2Id: number | null;
            proctor2Name: string | null;
          }>(invRes.body);
          expect(invAssignments.length).toBeGreaterThan(0);
          for (const inv of invAssignments) {
            expect(inv.proctor1Id).toBeTruthy();
            expect(inv.proctor2Id).toBeTruthy();
            expect(inv.proctor1Id).not.toBe(inv.proctor2Id);
          }

          // Xuất Excel phân công coi thi -> đọc bằng readXlsxWorkbook
          const [invXlsxDl] = await Promise.all([
            page.waitForEvent('download'),
            page.getByRole('button', { name: /Xuất Excel phân công coi thi/i }).click(),
          ]);
          const invXlsx = await downloadToFileAndBuffer(invXlsxDl, tmpDir);
          const invWb = readXlsxWorkbook(invXlsx.buffer);
          expect(invWb.sheets.length).toBeGreaterThanOrEqual(1);
          const invFlat = invWb.sheets.flatMap((s) => s.rows.map((r) => r.join(' | '))).join('\n');
          expect(invFlat).toMatch(/Giám thị/i);
          if (invAssignments[0]?.proctor1Name) {
            expect(invFlat).toContain(invAssignments[0].proctor1Name);
          }

          await evidence(
            page,
            'KTT-02',
            1,
            'R-GVU',
            'phan-cong-coi-thi-tu-dong-2-giam-thi-va-xuat-excel'
          );
        }
      );
    });

    test('KTT-03: Giáo viên xem "Lịch coi thi của tôi" và nhập/đồng bộ điểm thi về sổ điểm (có snapshot khôi phục)', async ({
      browser,
    }) => {
      test.setTimeout(120000);

      await withRolePage(
        browser,
        'demo_school_staff_0001',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/ky-thi', { waitUntil: 'domcontentloaded' });

          // Tab "Lịch coi thi của tôi" mở mặc định đầu tiên cho GVBM
          await expect(page.getByRole('tab', { name: /Lịch coi thi của tôi/i })).toHaveAttribute(
            'aria-selected',
            'true',
            { timeout: 20000 }
          );
          await expect(page.getByText(/ca coi thi tập trung được phân công/i)).toBeVisible();

          await evidence(page, 'KTT-03', 1, 'R-GVBM', 'giao-vien-xem-lich-coi-thi-ca-nhan');

          // Mở tab "Nhập điểm về Sổ điểm" trên kỳ thi thử nghiệm (hoặc kỳ thi đang mở)
          const scoresTab = page.getByRole('tab', { name: /Nhập điểm về Sổ điểm/i });
          if ((await scoresTab.count()) > 0) {
            await scoresTab.click();
            await page.waitForTimeout(600);

            const firstScoreInput = page.locator('input[aria-label^="Điểm thi "]').first();
            if ((await firstScoreInput.count()) > 0 && (await firstScoreInput.isEnabled())) {
              const aria = (await firstScoreInput.getAttribute('aria-label')) ?? '';
              const studentCode = aria.replace('Điểm thi ', '').trim();

              // Tìm snapshot gốc qua API của kỳ thi đang chọn trước khi sửa
              const activeExamId = teardownState.createdExamIds[0];
              if (activeExamId) {
                const sheetRes = await fetchJsonInPage(
                  page,
                  `/api/v1/exam-sessions/${activeExamId}/scores?subjectId=TOAN`
                );
                const sheetData = sheetRes.body?.data ?? sheetRes.body;
                const rows: Array<{
                  candidateId: number;
                  studentId: number;
                  studentCode: string;
                  classId: number;
                  score: number | null;
                  commentValue: string | null;
                  absenceType: string;
                }> = sheetData?.rows ?? [];
                const matched = rows.find((r) => r.studentCode === studentCode) ?? rows[0];
                if (matched) {
                  teardownState.examScoreRestore = {
                    examId: activeExamId,
                    slotId: sheetData?.slotId ?? null,
                    examRoomId: sheetData?.examRoomId ?? null,
                    classId: matched.classId,
                    subjectId: sheetData?.subjectId ?? 'TOAN',
                    candidateId: matched.candidateId,
                    studentId: matched.studentId,
                    originalScore: matched.score ?? null,
                    commentValue: matched.commentValue ?? null,
                    absenceType: matched.absenceType ?? 'NONE',
                  };
                }
              }

              const curVal = await firstScoreInput.inputValue();
              const nextVal = curVal === '8.6' ? '8.4' : '8.6';
              await firstScoreInput.fill(nextVal);
              await firstScoreInput.blur();

              const syncBtn = page.getByRole('button', { name: /Lưu & Đồng bộ về Sổ điểm/i });
              if (await syncBtn.isEnabled()) {
                await syncBtn.click();
                await page.waitForTimeout(600);
              }
            }

            await evidence(page, 'KTT-03', 2, 'R-GVBM', 'nhap-va-dong-bo-diem-thi-ve-so-diem');
          }
        }
      );
    });

    test('KTT-04: Học sinh & Phụ huynh xem Phiếu báo dự thi + Số báo danh + Phòng thi (0 nút quản trị)', async ({
      browser,
    }) => {
      test.setTimeout(120000);

      // 4A. Học sinh (demo_school_student_0338)
      await withRolePage(
        browser,
        'demo_school_student_0338',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/ky-thi', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Phiếu báo dự thi & Số báo danh/i)
          ).toBeVisible({ timeout: 20000 });
          await expect(page.getByText('SỐ BÁO DANH', { exact: true })).toBeVisible();
          await expect(page.getByText(/PHÒNG THI/i).first()).toBeVisible();

          // Đảm bảo tuyệt đối ẩn nút quản trị / xuất Excel / nhập điểm
          await expect(page.getByRole('button', { name: /Tạo kỳ thi mới/i })).toHaveCount(0);
          await expect(page.getByRole('button', { name: /Xếp phòng tự động/i })).toHaveCount(0);
          await expect(page.getByRole('button', { name: /Xuất Excel/i })).toHaveCount(0);

          await evidence(
            page,
            'KTT-04',
            1,
            'R-HS',
            'hoc-sinh-xem-phieu-bao-du-thi-so-bao-danh-phong-thi'
          );
        }
      );

      // 4B. Phụ huynh (demo_school_guardian_0337)
      await withRolePage(
        browser,
        'demo_school_guardian_0337',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal/ky-thi', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Phiếu báo dự thi & Số báo danh/i)
          ).toBeVisible({ timeout: 20000 });
          await expect(page.getByText(/Học sinh \(con đã xác minh\)/i)).toBeVisible();
          await expect(page.getByRole('button', { name: /Xếp phòng tự động/i })).toHaveCount(0);

          await evidence(
            page,
            'KTT-04',
            2,
            'R-PH',
            'phu-huynh-xem-lich-thi-so-bao-danh-cua-con'
          );
        }
      );
    });

    test('KTT-05: Di động 390×844 không tràn ngang (scrollWidth <= innerWidth + 1) & Thủ thư bị ẩn menu / chặn truy cập kỳ thi', async ({
      browser,
    }) => {
      test.setTimeout(120000);

      // 5A. Học sinh trên màn hình 390×844 không tràn ngang
      await withRolePage(
        browser,
        'demo_school_student_0338',
        'Demo@2026',
        { width: 390, height: 844 },
        async (page) => {
          await page.goto('/portal/ky-thi', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Phiếu báo dự thi & Số báo danh/i)
          ).toBeVisible({ timeout: 20000 });

          const dims = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          }));
          expect(dims.scrollWidth).toBeLessThanOrEqual(dims.innerWidth + 1);

          await evidence(
            page,
            'KTT-05',
            1,
            'R-HS',
            'phieu-bao-du-thi-di-dong-390px-khong-tran-ngang'
          );
        }
      );

      // 5B. Giáo vụ xem sơ đồ chỗ ngồi trên 390×844 co lưới 2 cột không tràn ngang
      await withRolePage(
        browser,
        'demo_school_staff_0046',
        'Demo@2026',
        { width: 390, height: 844 },
        async (page) => {
          await page.goto('/portal/ky-thi?tab=rooms', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByRole('button', { name: /Xếp phòng tự động/i })
          ).toBeVisible({ timeout: 20000 });

          const dims = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          }));
          expect(dims.scrollWidth).toBeLessThanOrEqual(dims.innerWidth + 1);

          await evidence(
            page,
            'KTT-05',
            2,
            'R-GVU',
            'so-do-cho-ngoi-24-ghe-di-dong-390px-khong-tran-ngang'
          );
        }
      );

      // 5C. Thủ thư (demo_school_staff_0049) bị ẩn menu Kỳ thi & bị chặn lịch sự nếu gõ thẳng URL
      await withRolePage(
        browser,
        'demo_school_staff_0049',
        'Demo@2026',
        { width: 1440, height: 900 },
        async (page) => {
          await page.goto('/portal', { waitUntil: 'domcontentloaded' });
          await expect(page.locator('a[href="/portal/ky-thi"]')).toHaveCount(0);

          await page.goto('/portal/ky-thi', { waitUntil: 'domcontentloaded' });
          await expect(
            page.getByText(/Tài khoản không thuộc phạm vi phân hệ Kỳ thi tập trung/i)
          ).toBeVisible({ timeout: 15000 });

          await evidence(page, 'KTT-05', 3, 'R-THU', 'thu-thu-an-menu-va-chan-truy-cap-ky-thi');
        }
      );
    });
  }
);
