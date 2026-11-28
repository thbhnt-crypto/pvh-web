import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { diemApi } from './api';
import {
  createFixtureScoreChangeRequest,
  getFixtureGradebook,
  getFixtureStudentResults,
  getFixtureStudentTranscript,
  resetGradingFixtures,
  resolveFixtureScoreChangeRequest,
  saveFixtureGradebookScores,
  signFixtureTranscript,
} from './fixtures';
import {
  canEnterMakeupAttempt,
  computeSubjectTermResult,
  isChuyenDeColumn,
  renderTranscriptPrintHtml,
  resolveEffectivePeriodicScore,
} from './tt22Utils';
import type { GradebookColumn, GradebookScoreCell } from './types';

const gvbmViewer: Principal = {
  id: 30,
  username: 'gv_bomon',
  email: 'gv_bomon@demo.example.test',
  fullName: 'DEMO — GV Bộ môn Toán',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' }],
  permissions: [],
};

const giaoVuViewer: Principal = {
  id: 20,
  username: 'giao_vu',
  email: 'giao_vu@demo.example.test',
  fullName: 'DEMO — Giáo vụ',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'giao_vu', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

const principalViewer: Principal = {
  id: 10,
  username: 'principal',
  email: 'principal@demo.example.test',
  fullName: 'DEMO — Hiệu trưởng',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: ['TRANSCRIPT_SIGN'],
};

const studentViewer: Principal = {
  id: 14,
  username: 'student',
  email: 'student@demo.example.test',
  fullName: 'DEMO — Học sinh',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'student', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

describe('TT22 Gradebook, Make-up Exam, Comment Subject & 3-Year Transcript (AGY-M3 Parts A–B)', () => {
  beforeEach(() => {
    resetGradingFixtures();
    vi.restoreAllMocks();
  });

  it('replaces L1 with make-up L2 when L1 is EXCUSED, blocks L2 when L1 present, and counts UNEXCUSED without L2 as 0 (DT-02)', () => {
    const presentL1: GradebookScoreCell = {
      assessmentId: 105,
      attempt: 1,
      value: 7.5,
      absenceType: 'NONE',
      absenceReason: null,
      commentValue: null,
      version: 1,
    };
    expect(canEnterMakeupAttempt(presentL1)).toBe(false);

    const excusedL1: GradebookScoreCell = {
      assessmentId: 105,
      attempt: 1,
      value: null,
      absenceType: 'EXCUSED',
      absenceReason: 'Nghỉ ốm có phép',
      commentValue: null,
      version: 1,
    };
    expect(canEnterMakeupAttempt(excusedL1)).toBe(true);
    expect(resolveEffectivePeriodicScore(excusedL1, undefined, 'SCORE')).toBeNull();

    const makeupL2: GradebookScoreCell = {
      assessmentId: 105,
      attempt: 2,
      value: 8.5,
      absenceType: 'NONE',
      absenceReason: null,
      commentValue: null,
      version: 1,
    };
    expect(resolveEffectivePeriodicScore(excusedL1, makeupL2, 'SCORE')).toBe(8.5);

    const unexcusedL1: GradebookScoreCell = {
      assessmentId: 105,
      attempt: 1,
      value: null,
      absenceType: 'UNEXCUSED',
      absenceReason: 'Bỏ tiết kiểm tra',
      commentValue: null,
      version: 1,
    };
    expect(resolveEffectivePeriodicScore(unexcusedL1, undefined, 'SCORE')).toBe(0);

    // Kiểm tra công thức ĐTBmhk = (TX1+TX2+TX3 + 2*GK_L2 + 3*CK) / 8
    const cols: GradebookColumn[] = [
      { assessmentId: 1, key: 'TX1', kind: 'TX', ordinal: 1, title: 'TX1', scheduledDate: null, maxAttempts: 1 },
      { assessmentId: 2, key: 'TX2', kind: 'TX', ordinal: 2, title: 'TX2', scheduledDate: null, maxAttempts: 1 },
      { assessmentId: 3, key: 'TX3', kind: 'TX', ordinal: 3, title: 'TX3', scheduledDate: null, maxAttempts: 1 },
      { assessmentId: 105, key: 'GK', kind: 'MIDTERM', ordinal: 1, title: 'Giữa kỳ', scheduledDate: null, maxAttempts: 2 },
      { assessmentId: 106, key: 'CK', kind: 'FINAL', ordinal: 1, title: 'Cuối kỳ', scheduledDate: null, maxAttempts: 2 },
    ];
    const computed = computeSubjectTermResult(
      cols,
      [
        { assessmentId: 1, attempt: 1, value: 8, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 2, attempt: 1, value: 8, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 3, attempt: 1, value: 9, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        excusedL1,
        { ...makeupL2, value: 6 },
        { assessmentId: 106, attempt: 1, value: 9, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
      ],
      'SCORE'
    );
    // (25 + 12 + 27) / 8 = 64 / 8 = 8.0
    expect(computed.complete).toBe(true);
    expect(computed.average).toBe(8.0);
  });

  it('evaluates COMMENT subjects strictly with DAT / CHUA_DAT and null numeric scores (DT-04)', () => {
    const gdtcBook = getFixtureGradebook(1, 'GDTC', 5, gvbmViewer);
    expect(gdtcBook.evaluationMode).toBe('COMMENT');
    expect(gdtcBook.txCount).toBe(2);
    for (const st of gdtcBook.students) {
      for (const sc of st.scores) {
        expect(sc.value).toBeNull();
        if (sc.absenceType === 'NONE') {
          expect(['DAT', 'CHUA_DAT']).toContain(sc.commentValue);
        }
      }
      expect(st.result.average).toBeNull();
    }
  });

  it('hides unpublished subject scores from student /results view while exposing published ones with txScores/gkScore/ckScore (DT-09)', () => {
    // Môn TOAN đang ở trạng thái OPEN (chưa công bố), còn NGU_VAN đã PUBLISHED
    const toanBook = getFixtureGradebook(1, 'TOAN', 5, gvbmViewer);
    expect(toanBook.status).toBe('OPEN');

    const studentRes = getFixtureStudentResults(14, 3, studentViewer);
    const toanForStudent = studentRes.subjects.find((s) => s.subjectId === 'TOAN');
    const vanForStudent = studentRes.subjects.find((s) => s.subjectId === 'NGU_VAN');

    if (toanForStudent) {
      const hk1 = toanForStudent.terms.find((t) => t.termNumber === 1);
      expect(hk1?.published).toBe(false);
      expect(hk1?.average).toBeNull();
      expect(hk1?.txScores ?? []).toEqual([]);
      expect(hk1?.gkScore ?? null).toBeNull();
      expect(hk1?.ckScore ?? null).toBeNull();
    }

    expect(vanForStudent).toBeDefined();
    const vanHk1 = vanForStudent!.terms.find((t) => t.termNumber === 1)!;
    expect(vanHk1.published).toBe(true);
    expect(typeof vanHk1.average).toBe('number');
    expect((vanHk1.txScores ?? []).length).toBeGreaterThanOrEqual(2);
    expect(typeof vanHk1.gkScore).toBe('number');
    expect(typeof vanHk1.ckScore).toBe('number');
  });

  it('enforces optimistic version lock (409), signs 3-year transcript, transitions to NEEDS_RESIGN on post-lock change, and renders A4 HTML (DT-05..06)', () => {
    const book = getFixtureGradebook(1, 'TOAN', 5, gvbmViewer);
    const firstCol = book.columns[0];
    const firstStudent = book.students[0];

    expect(() =>
      saveFixtureGradebookScores(
        1,
        'TOAN',
        {
          termId: 5,
          version: book.version + 99,
          scores: [
            {
              studentId: firstStudent.studentId,
              assessmentId: firstCol.assessmentId!,
              attempt: 1,
              value: 9.5,
              absenceType: 'NONE',
              absenceReason: null,
              commentValue: null,
            },
          ],
        },
        gvbmViewer
      )
    ).toThrow(ApiError);

    // Học bạ 3 năm: ký năm học hiện hành rồi duyệt sửa điểm sau khóa -> chuyển sang NEEDS_RESIGN
    const transcriptBefore = getFixtureStudentTranscript(1, principalViewer);
    expect(transcriptBefore.years.length).toBe(3);
    const currentYear = transcriptBefore.years.find((y) => y.academicYearId === 3)!;
    const signedYear = signFixtureTranscript(
      1,
      currentYear.academicYearId,
      currentYear.signoff.revision,
      principalViewer
    );
    expect(signedYear.signoff.status).toBe('SIGNED');

    // Môn LICH_SU đang LOCKED -> gửi yêu cầu sửa điểm & Giáo vụ duyệt
    const lockedBook = getFixtureGradebook(1, 'LICH_SU', 5, gvbmViewer);
    expect(lockedBook.status).toBe('LOCKED');
    const targetCell = lockedBook.students
      .find((s) => s.studentId === 1)!
      .scores.find((sc) => sc.scoreId != null)!;

    const req = createFixtureScoreChangeRequest(
      {
        scoreId: targetCell.scoreId!,
        version: targetCell.version,
        newValue: 9.5,
        reason: 'Chấm phúc khảo bài thi học kỳ',
        evidenceFileId: '00000000-0000-4000-8000-000000000001',
      },
      gvbmViewer
    );
    const resolved = resolveFixtureScoreChangeRequest(
      req.id,
      { version: req.version, status: 'APPROVED', reviewNotes: 'Đồng ý theo biên bản tổ' },
      giaoVuViewer
    );
    expect(resolved.status).toBe('APPROVED');

    const transcriptAfter = getFixtureStudentTranscript(1, principalViewer);
    const updatedYear = transcriptAfter.years.find((y) => y.academicYearId === 3)!;
    expect(updatedYear.signoff.status).toBe('NEEDS_RESIGN');

    const html = renderTranscriptPrintHtml(transcriptAfter);
    expect(html).toContain('@page');
    expect(html).toContain('HỌC BẠ TRUNG HỌC PHỔ THÔNG');
    expect(html).toContain(transcriptAfter.student.fullName);
  });

  it('propagates 404 NOT_FOUND and network errors directly from diemApi without falling back to fake data (AGY-M4 Part A)', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(
      new ApiError(404, 'Không tìm thấy học sinh #999999')
    );
    await expect(diemApi.getStudentTranscript(999999, principalViewer)).rejects.toMatchObject({
      status: 404,
      message: 'Không tìm thấy học sinh #999999',
    });

    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(
      new ApiError(0, 'Không thể kết nối máy chủ')
    );
    await expect(diemApi.getGradebook(1, 'TOAN', 5, gvbmViewer)).rejects.toMatchObject({
      status: 0,
      message: 'Không thể kết nối máy chủ',
    });
  });

  it('recognizes CĐ specialized-topic column (Điều 6 khoản 3 TT22), includes it in regular denominator, handles in-progress HK1, and omits CHUYEN_DE row from print HTML', () => {
    const cdCol: GradebookColumn = {
      assessmentId: 10,
      key: 'CD',
      kind: 'CHUYEN_DE',
      ordinal: 5,
      title: 'ĐĐGtx chuyên đề',
      scheduledDate: null,
      maxAttempts: 1,
    };
    expect(isChuyenDeColumn(cdCol)).toBe(true);

    const colsWithCd: GradebookColumn[] = [
      { assessmentId: 1, key: 'TX1', kind: 'TX', ordinal: 1, title: 'TX1', scheduledDate: null, maxAttempts: 1 },
      { assessmentId: 2, key: 'TX2', kind: 'TX', ordinal: 2, title: 'TX2', scheduledDate: null, maxAttempts: 1 },
      { assessmentId: 3, key: 'TX3', kind: 'TX', ordinal: 3, title: 'TX3', scheduledDate: null, maxAttempts: 1 },
      { assessmentId: 4, key: 'TX4', kind: 'TX', ordinal: 4, title: 'TX4', scheduledDate: null, maxAttempts: 1 },
      cdCol,
      { assessmentId: 5, key: 'GK', kind: 'MIDTERM', ordinal: 1, title: 'Giữa kỳ', scheduledDate: null, maxAttempts: 2 },
      { assessmentId: 6, key: 'CK', kind: 'FINAL', ordinal: 1, title: 'Cuối kỳ', scheduledDate: null, maxAttempts: 2 },
    ];

    // Giữa HK1 (chưa thi CK): kết quả chưa tổng kết (complete = false, average = null)
    const inProgress = computeSubjectTermResult(
      colsWithCd,
      [
        { assessmentId: 1, attempt: 1, value: 8, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 2, attempt: 1, value: 8, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 5, attempt: 1, value: 8.5, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
      ],
      'SCORE'
    );
    expect(inProgress.complete).toBe(false);
    expect(inProgress.average).toBeNull();

    // Khi đủ 4 TX + 1 CĐ + GK + CK -> mẫu số = 5 + 5 = 10
    const completedWithCd = computeSubjectTermResult(
      colsWithCd,
      [
        { assessmentId: 1, attempt: 1, value: 8, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 2, attempt: 1, value: 8, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 3, attempt: 1, value: 8, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 4, attempt: 1, value: 8, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 10, attempt: 1, value: 9, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 5, attempt: 1, value: 8.5, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
        { assessmentId: 6, attempt: 1, value: 9, absenceType: 'NONE', absenceReason: null, commentValue: null, version: 0 },
      ],
      'SCORE'
    );
    // (32 + 9 + 17 + 27) / 10 = 85 / 10 = 8.5
    expect(completedWithCd.complete).toBe(true);
    expect(completedWithCd.average).toBe(8.5);

    const transcript = getFixtureStudentTranscript(1, principalViewer);
    transcript.years[0].subjects.push({
      subjectId: 'CHUYEN_DE',
      subjectName: 'Chuyên đề học tập',
      evaluationMode: 'SCORE',
      terms: [],
      year: { average: null, commentValue: null, complete: false },
    });
    const html = renderTranscriptPrintHtml(transcript, transcript.years[0].academicYearId);
    expect(html).not.toContain('Chuyên đề học tập');
  });
});
