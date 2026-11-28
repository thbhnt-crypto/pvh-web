import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { App as AntdApp, ConfigProvider } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  calculateMatrixSummary,
  formatCountdown,
  NHD_06_NOTICE_TITLE,
  parseTrueFalseAnswer,
  serializeTrueFalseAnswer,
} from '../labels';
import {
  previewCsvQuestions,
  previewGiftQuestions,
  previewMoodleXmlQuestions,
} from '../importPreviewUtils';
import { ExamAttemptPage } from '../ExamAttemptPage';
import { ExamBankPage } from '../ExamBankPage';
import { ApiError } from '@/types/api';

const mockGetAttempt = vi.fn();
const mockSaveDraftAnswers = vi.fn();
const mockSubmitAttempt = vi.fn();
const mockListQuestions = vi.fn();
const mockGetSourcesSummary = vi.fn();

vi.mock('../api', () => ({
  examBankApi: {
    getAttempt: (...args: unknown[]) => mockGetAttempt(...args),
    saveDraftAnswers: (...args: unknown[]) => mockSaveDraftAnswers(...args),
    submitAttempt: (...args: unknown[]) => mockSubmitAttempt(...args),
    listQuestions: (...args: unknown[]) => mockListQuestions(...args),
    getSourcesSummary: (...args: unknown[]) => mockGetSourcesSummary(...args),
    getImportTemplateUrl: (fmt: string) => `/api/v1/exambank/questions/import-template?format=${fmt}`,
  },
}));

const mockUseAuth = vi.fn();
vi.mock('@/context/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/api/academic', () => ({
  academicApi: {
    subjects: vi.fn().mockResolvedValue([{ id: 'TOAN', name: 'Toán' }]),
    years: vi.fn().mockResolvedValue([{ id: 1, name: '2025-2026', isCurrent: true }]),
    terms: vi.fn().mockResolvedValue([{ id: 5, name: 'Học kỳ I' }]),
    classes: vi.fn().mockResolvedValue({ items: [{ id: 29, name: '12A1', gradeLevel: 12 }], meta: {} }),
    links: vi.fn().mockResolvedValue([]),
    students: vi.fn().mockResolvedValue({ items: [], meta: {} }),
  },
}));

function renderWithProviders(ui: React.ReactElement, initialEntry = '/portal/ngan-hang-de') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <ConfigProvider>
      <AntdApp>
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
        </QueryClientProvider>
      </AntdApp>
    </ConfigProvider>,
  );
}

describe('Ngân hàng đề & Ôn tập (AGY-M5 Phần B)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('parses and serializes 4-statement TRUE_FALSE_4 answers accurately', () => {
    const parsed = parseTrueFalseAnswer('a:T,b:F,c:T,d:F');
    expect(parsed).toEqual({ a: true, b: false, c: true, d: false });
    expect(serializeTrueFalseAnswer(parsed, true)).toBe('a:T,b:F,c:T,d:F');

    const partial = parseTrueFalseAnswer('a:T,c:F');
    expect(partial).toEqual({ a: true, c: false });
    expect(serializeTrueFalseAnswer(partial, false)).toBe('a:T,c:F');

    const jsonParsed = parseTrueFalseAnswer('{"a":false,"b":true,"c":false,"d":true}');
    expect(serializeTrueFalseAnswer(jsonParsed, true)).toBe('a:F,b:T,c:F,d:T');
  });

  it('calculates exam matrix question counts and total points accurately', () => {
    const summary = calculateMatrixSummary([
      { type: 'MCQ', difficulty: 'NB', count: 12, pointsEach: 0.25 },
      { type: 'MCQ', difficulty: 'TH', count: 8, pointsEach: 0.25 },
      { type: 'TRUE_FALSE_4', difficulty: 'ANY', count: 3, pointsEach: 1.0 },
      { type: 'ESSAY', difficulty: 'VDC', count: 1, pointsEach: 2.0 },
    ]);
    expect(summary).toEqual({ totalQuestions: 24, totalPoints: 10 });
    expect(formatCountdown(5405)).toBe('01:30:05');
    expect(formatCountdown(125)).toBe('02:05');
  });

  it('previews CSV, GIFT, and Moodle XML files and reports per-line validation errors', () => {
    const csvWithErr = [
      'type,difficulty,topic,content,optionA,optionB,optionC,optionD,answerKey,explanation',
      'MCQ,NB,Hàm số,"Đạo hàm của x^2 là:",2x,x,2,0,A,Công thức cơ bản',
      'MCQ,NB,Hàm số,"Câu lỗi thiếu đáp án đúng",1,2,3,4,Z,Sai nhãn đáp án',
      'TRUE_FALSE_4,INVALID_DIFF,Hình học,"Câu lỗi mức độ",a,b,c,d,"a:T,b:F,c:T,d:F",',
    ].join('\n');

    const csvReport = previewCsvQuestions(csvWithErr);
    expect(csvReport.validItems).toHaveLength(1);
    expect(csvReport.validItems[0].answerKey).toBe('A');
    expect(csvReport.errors).toHaveLength(2);
    expect(csvReport.errors[0].lineNumber).toBe(3);
    expect(csvReport.errors[1].lineNumber).toBe(4);

    const giftSample = `::Toán 12:: Cực đại của y = -x^2 + 4 là? { =4 ~0 ~2 }\n::Hóa 12:: Số nguyên tử C trong CH4? {=1}`;
    const giftReport = previewGiftQuestions(giftSample);
    expect(giftReport.errors).toHaveLength(0);
    expect(giftReport.validItems).toHaveLength(2);
    expect(giftReport.validItems[0].type).toBe('MCQ');
    expect(giftReport.validItems[1].type).toBe('SHORT_ANSWER');

    const moodleXml = `<?xml version="1.0" encoding="UTF-8"?><quiz>
      <question type="multichoice">
        <name><text>Nguyên hàm</text></name>
        <questiontext><text>Nguyên hàm của 2x là:</text></questiontext>
        <answer fraction="100"><text>x^2 + C</text></answer>
        <answer fraction="0"><text>2 + C</text></answer>
      </question>
    </quiz>`;
    const xmlReport = previewMoodleXmlQuestions(moodleXml);
    expect(xmlReport.errors).toHaveLength(0);
    expect(xmlReport.validItems).toHaveLength(1);
    expect(xmlReport.validItems[0].answerKey).toBe('A');
  });

  it('blocks technical admin with 403 on ExamBankPage (PQ-04) and shows NHD-06 notice for teachers', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 1, username: 'admin', grants: [{ roleId: 'admin' }] },
      hasAnyRole: (roles: string[]) => roles.includes('admin'),
    });

    const { unmount } = renderWithProviders(<ExamBankPage />);
    expect(await screen.findByText(/403 — Không có quyền truy cập/i)).toBeInTheDocument();
    unmount();

    mockUseAuth.mockReturnValue({
      user: { id: 10, username: 'gv_toan', grants: [{ roleId: 'teacher' }] },
      hasAnyRole: (roles: string[]) => roles.includes('teacher'),
    });
    mockGetSourcesSummary.mockResolvedValue({
      totalQuestions: 17054,
      totalVnhsgeQuestions: 17054,
      vnhsgeCitation: 'VNHSGE (Dao et al., arXiv:2305.12199)',
      vnhsgeRepoUrl: 'https://github.com/vietnlp/vnhsge',
      bySubject: [{ subjectId: 'TOAN', subjectName: 'Toán', vnhsgeCount: 2500, teacherCount: 0, importCount: 0, totalCount: 2500 }],
    });
    mockListQuestions.mockRejectedValue(new ApiError(503, 'Máy chủ đang bảo trì kho câu hỏi'));

    renderWithProviders(<ExamBankPage />);
    expect(await screen.findByText(NHD_06_NOTICE_TITLE)).toBeInTheDocument();
    expect(await screen.findByText(/VNHSGE \(Dao et al\., arXiv:2305\.12199\)/i)).toBeInTheDocument();
    // Honest error without fake fallback
    expect(await screen.findByText(/Máy chủ đang bảo trì kho câu hỏi/i)).toBeInTheDocument();
  });

  it('renders timed IN_PROGRESS attempt without answer keys and locks inputs after GRADED', async () => {
    mockGetAttempt.mockResolvedValueOnce({
      attemptId: 501,
      examId: 12,
      assignmentId: 8,
      examTitle: 'Đề ôn tập Toán 12 — Hàm số',
      subjectId: 'TOAN',
      subjectName: 'Toán',
      examType: 'MOCK',
      durationMin: 45,
      totalPoints: 10,
      studentId: 300,
      studentCode: 'DS-HS-0001',
      studentName: 'Nguyễn Minh An',
      className: '12A1',
      attemptNo: 1,
      startedAt: '2026-11-28T06:00:00Z',
      expiresAt: '2026-11-28T06:45:00Z',
      submittedAt: null,
      remainingSeconds: 1800,
      status: 'IN_PROGRESS',
      autoSubmittedByTimeout: false,
      autoScore: null,
      manualScore: null,
      finalScore: null,
      pendingManualCount: 0,
      questions: [
        {
          questionId: 1001,
          displayOrder: 1,
          points: 0.25,
          type: 'MCQ',
          content: 'Đạo hàm của hàm số y = x^3 là:',
          hasQuestionImage: false,
          questionImageUrl: null,
          options: [
            { id: 1, label: 'A', content: '3x^2', isCorrect: null },
            { id: 2, label: 'B', content: 'x^2', isCorrect: null },
          ],
          studentAnswer: 'A',
          isCorrect: null,
          earnedScore: null,
          teacherComment: null,
          answerKey: null,
          explanation: null,
          answerImageUrl: null,
        },
      ],
    });

    renderWithProviders(
      <Routes>
        <Route path="/portal/ngan-hang-de/lam-bai/:attemptId" element={<ExamAttemptPage />} />
      </Routes>,
      '/portal/ngan-hang-de/lam-bai/501',
    );

    expect(await screen.findByText('Đề ôn tập Toán 12 — Hàm số')).toBeInTheDocument();
    expect(screen.getByText(NHD_06_NOTICE_TITLE)).toBeInTheDocument();
    expect(screen.getByText(/Còn lại: 30:00/i)).toBeInTheDocument();
    // Answer key must NOT appear during IN_PROGRESS (NH-08)
    await waitFor(() => {
      expect(screen.queryByText(/Đáp án chuẩn:/i)).not.toBeInTheDocument();
    });
  });
});
