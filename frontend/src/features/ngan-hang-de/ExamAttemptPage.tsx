import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Input,
  Modal,
  Radio,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { ArrowLeft, CheckCircle2, Clock, Save, Send } from 'lucide-react';
import { ApiError } from '@/types/api';
import { examBankApi } from './api';
import {
  ATTEMPT_STATUS_COLORS,
  ATTEMPT_STATUS_LABELS,
  NHD_06_NOTICE_DESCRIPTION,
  NHD_06_NOTICE_TITLE,
  QUESTION_TYPE_COLORS,
  QUESTION_TYPE_SHORT_LABELS,
  TRUE_FALSE_KEYS,
  formatCountdown,
  formatPoints,
  parseTrueFalseAnswer,
  serializeTrueFalseAnswer,
  type TrueFalseStatementKey,
} from './labels';
import type { AnswerItemInput, AttemptDetailDto, AttemptQuestionDto } from './types';

function getDraftStorageKey(attemptId: number): string {
  return `pvh_exambank_draft_${attemptId}`;
}

function readLocalDraft(attemptId: number): Record<number, string> | null {
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(attemptId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { answers?: Record<string, string> };
    if (!parsed || typeof parsed.answers !== 'object' || !parsed.answers) return null;
    const out: Record<number, string> = {};
    for (const [k, v] of Object.entries(parsed.answers)) {
      const qId = Number(k);
      if (Number.isFinite(qId) && typeof v === 'string') {
        out[qId] = v;
      }
    }
    return out;
  } catch {
    return null;
  }
}

function writeLocalDraft(attemptId: number, answers: Record<number, string>): void {
  try {
    window.localStorage.setItem(
      getDraftStorageKey(attemptId),
      JSON.stringify({ updatedAt: Date.now(), answers }),
    );
  } catch {
    // ignore storage quota errors
  }
}

function clearLocalDraft(attemptId: number): void {
  try {
    window.localStorage.removeItem(getDraftStorageKey(attemptId));
  } catch {
    // ignore
  }
}

export const ExamAttemptPage: React.FC = () => {
  const { attemptId: rawAttemptId } = useParams<{ attemptId: string }>();
  const attemptId = Number(rawAttemptId);
  const navigate = useNavigate();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [answersMap, setAnswersMap] = useState<Record<number, string>>({});
  const [restoredLocalBanner, setRestoredLocalBanner] = useState<boolean>(false);
  const [networkOfflineWarning, setNetworkOfflineWarning] = useState<boolean>(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [remainingSecs, setRemainingSecs] = useState<number | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState<boolean>(false);

  const deadlineMsRef = useRef<number | null>(null);
  const initializedAttemptIdRef = useRef<number | null>(null);
  const autoSubmitTriggeredRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const latestAnswersRef = useRef<Record<number, string>>({});

  useEffect(() => {
    latestAnswersRef.current = answersMap;
  }, [answersMap]);

  const attemptQuery = useQuery({
    queryKey: ['exambank', 'attempt-runner', attemptId],
    queryFn: () => examBankApi.getAttempt(attemptId),
    enabled: Number.isFinite(attemptId) && attemptId > 0,
    retry: false,
  });

  const attempt: AttemptDetailDto | undefined = attemptQuery.data;
  const isInProgress = attempt?.status === 'IN_PROGRESS';

  const toAnswerItems = useCallback((map: Record<number, string>): AnswerItemInput[] => {
    return Object.entries(map).map(([qId, ans]) => ({
      questionId: Number(qId),
      answer: ans,
    }));
  }, []);

  // Hydrate answers & server deadline when attempt loads
  useEffect(() => {
    if (!attempt) return;

    if (attempt.status === 'IN_PROGRESS') {
      deadlineMsRef.current = Date.now() + Math.max(0, Number(attempt.remainingSeconds)) * 1000;
      setRemainingSecs(Math.max(0, Math.floor(Number(attempt.remainingSeconds))));
    } else {
      deadlineMsRef.current = null;
      setRemainingSecs(0);
      clearLocalDraft(attempt.attemptId);
    }

    if (initializedAttemptIdRef.current !== attempt.attemptId) {
      initializedAttemptIdRef.current = attempt.attemptId;
      autoSubmitTriggeredRef.current = false;

      const serverMap: Record<number, string> = {};
      for (const q of attempt.questions) {
        if (q.studentAnswer !== null && q.studentAnswer !== undefined) {
          serverMap[q.questionId] = q.studentAnswer;
        }
      }

      if (attempt.status === 'IN_PROGRESS') {
        const localMap = readLocalDraft(attempt.attemptId);
        if (localMap && Object.keys(localMap).length > 0) {
          const merged = { ...serverMap, ...localMap };
          const hasUnsyncedDiff = Object.entries(localMap).some(
            ([k, v]) => v !== (serverMap[Number(k)] ?? ''),
          );
          setAnswersMap(merged);
          if (hasUnsyncedDiff) {
            setRestoredLocalBanner(true);
          }
          return;
        }
      }

      setAnswersMap(serverMap);
    }
  }, [attempt]);

  const saveDraftMutation = useMutation({
    mutationFn: (payload: Record<number, string>) =>
      examBankApi.saveDraftAnswers(attemptId, { answers: toAnswerItems(payload) }),
    onSuccess: (updated) => {
      setNetworkOfflineWarning(false);
      setLastSavedAt(new Date().toLocaleTimeString('vi-VN'));
      if (updated.status !== 'IN_PROGRESS') {
        clearLocalDraft(attemptId);
        void queryClient.setQueryData(['exambank', 'attempt-runner', attemptId], updated);
      } else {
        deadlineMsRef.current = Date.now() + Math.max(0, Number(updated.remainingSeconds)) * 1000;
      }
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 0) {
        setNetworkOfflineWarning(true);
      }
    },
  });

  const submitMutation = useMutation({
    mutationFn: (payload: Record<number, string>) =>
      examBankApi.submitAttempt(attemptId, { answers: toAnswerItems(payload) }),
    onSuccess: (submitted) => {
      setConfirmSubmitOpen(false);
      clearLocalDraft(attemptId);
      setRestoredLocalBanner(false);
      setNetworkOfflineWarning(false);
      void queryClient.setQueryData(['exambank', 'attempt-runner', attemptId], submitted);
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'student-assignments'] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'my-progress'] });
      void message.success(
        submitted.autoSubmittedByTimeout
          ? 'Đã hết thời gian làm bài — hệ thống đã tự động thu bài và chấm điểm.'
          : 'Đã nộp bài thành công!',
      );
    },
    onError: (err) => {
      autoSubmitTriggeredRef.current = false;
      void message.error(err instanceof Error ? err.message : 'Không thể nộp bài — vui lòng thử lại.');
    },
  });

  // Countdown tick & auto-submit on timeout (NH-07)
  useEffect(() => {
    if (!isInProgress) return;
    const interval = window.setInterval(() => {
      if (deadlineMsRef.current === null) return;
      const secsLeft = Math.max(0, Math.ceil((deadlineMsRef.current - Date.now()) / 1000));
      setRemainingSecs(secsLeft);
      if (secsLeft <= 0 && !autoSubmitTriggeredRef.current) {
        autoSubmitTriggeredRef.current = true;
        submitMutation.mutate(latestAnswersRef.current);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isInProgress, submitMutation]);

  // Re-sync draft automatically when network comes back online
  useEffect(() => {
    if (!isInProgress) return;
    const handleOnline = () => {
      setNetworkOfflineWarning(false);
      saveDraftMutation.mutate(latestAnswersRef.current);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isInProgress, saveDraftMutation]);

  const updateQuestionAnswer = (questionId: number, nextValue: string) => {
    if (!isInProgress) return;
    setAnswersMap((prev) => {
      const next = { ...prev, [questionId]: nextValue };
      writeLocalDraft(attemptId, next);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        saveDraftMutation.mutate(next);
      }, 1000);
      return next;
    });
  };

  if (attemptQuery.isLoading) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Spin size="large" />
        <div style={{ marginTop: 12 }}>Đang tải đề bài và đồng bộ đồng hồ từ máy chủ...</div>
      </div>
    );
  }

  if (attemptQuery.error || !attempt) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể mở lượt làm bài"
        description={
          attemptQuery.error instanceof Error
            ? attemptQuery.error.message
            : 'Không tìm thấy lượt làm bài yêu cầu.'
        }
        action={
          <Space>
            <Button size="small" onClick={() => navigate('/portal/ngan-hang-de')}>
              Quay lại Ngân hàng đề
            </Button>
            <Button size="small" type="primary" onClick={() => void attemptQuery.refetch()}>
              Thử lại
            </Button>
          </Space>
        }
      />
    );
  }

  const answeredCount = attempt.questions.filter((q) => (answersMap[q.questionId] ?? '').trim().length > 0).length;

  const renderQuestionInput = (q: AttemptQuestionDto) => {
    const val = answersMap[q.questionId] ?? '';

    if (q.type === 'MCQ') {
      return (
        <Radio.Group
          disabled={!isInProgress}
          value={val || undefined}
          onChange={(e) => updateQuestionAnswer(q.questionId, String(e.target.value))}
          style={{ width: '100%' }}
        >
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            {q.options.map((opt) => {
              const isSelected = val.toUpperCase() === opt.label.toUpperCase();
              const isRight = !isInProgress && opt.isCorrect === true;
              return (
                <div
                  key={opt.id ?? opt.label}
                  style={{
                    padding: '10px 12px',
                    minHeight: 44,
                    display: 'flex',
                    alignItems: 'center',
                    borderRadius: 8,
                    border: isRight
                      ? '1.5px solid #16A34A'
                      : isSelected
                        ? '1.5px solid #0B57D0'
                        : '1px solid #E2E8F0',
                    background: isRight ? '#F0FDF4' : isSelected ? '#EFF6FF' : '#FFFFFF',
                  }}
                >
                  <Radio value={opt.label} style={{ width: '100%' }}>
                    <strong>{opt.label}.</strong> {opt.content}
                  </Radio>
                </div>
              );
            })}
          </Space>
        </Radio.Group>
      );
    }

    if (q.type === 'TRUE_FALSE_4') {
      const currentTf = parseTrueFalseAnswer(val);
      const expectedTf = !isInProgress ? parseTrueFalseAnswer(q.answerKey) : {};

      return (
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          {TRUE_FALSE_KEYS.map((subKey: TrueFalseStatementKey, idx) => {
            const opt =
              q.options.find((o) => o.label.toLowerCase() === subKey) ?? q.options[idx];
            const chosen = currentTf[subKey];
            return (
              <div
                key={subKey}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #E2E8F0',
                  background: '#FFFFFF',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div style={{ flex: '1 1 220px' }}>
                  <strong>{subKey})</strong> {opt?.content ?? `Mệnh đề ${subKey}`}
                </div>
                <Space wrap>
                  <Radio.Group
                    disabled={!isInProgress}
                    value={chosen === undefined ? undefined : chosen ? 'T' : 'F'}
                    onChange={(e) => {
                      const nextTf = {
                        ...currentTf,
                        [subKey]: e.target.value === 'T',
                      };
                      updateQuestionAnswer(q.questionId, serializeTrueFalseAnswer(nextTf, false));
                    }}
                  >
                    <Radio.Button value="T">Đúng</Radio.Button>
                    <Radio.Button value="F">Sai</Radio.Button>
                  </Radio.Group>
                  {!isInProgress && expectedTf[subKey] !== undefined && (
                    <Tag color={chosen === expectedTf[subKey] ? 'success' : 'error'}>
                      Đáp án: {expectedTf[subKey] ? 'Đúng' : 'Sai'}
                    </Tag>
                  )}
                </Space>
              </div>
            );
          })}
        </Space>
      );
    }

    if (q.type === 'SHORT_ANSWER') {
      return (
        <Input
          aria-label={`Trả lời ngắn câu ${q.displayOrder}`}
          disabled={!isInProgress}
          size="large"
          placeholder="Nhập kết quả trả lời ngắn (VD: 2,5 hoặc 9)..."
          value={val}
          onChange={(e) => updateQuestionAnswer(q.questionId, e.target.value)}
        />
      );
    }

    return (
      <Input.TextArea
        aria-label={`Bài làm tự luận câu ${q.displayOrder}`}
        disabled={!isInProgress}
        rows={4}
        placeholder="Trình bày lập luận và lời giải tự luận tại đây..."
        value={val}
        onChange={(e) => updateQuestionAnswer(q.questionId, e.target.value)}
      />
    );
  };

  return (
    <Space
      direction="vertical"
      size="middle"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <Alert
        type="warning"
        showIcon
        message={NHD_06_NOTICE_TITLE}
        description={NHD_06_NOTICE_DESCRIPTION}
      />

      {restoredLocalBanner && isInProgress && (
        <Alert
          type="info"
          showIcon
          closable
          onClose={() => setRestoredLocalBanner(false)}
          message="Đã khôi phục bài lưu tạm trên thiết bị sau khi tải lại trang."
        />
      )}

      {networkOfflineWarning && isInProgress && (
        <Alert
          type="warning"
          showIcon
          message="Kết nối mạng tạm gián đoạn — các câu trả lời đã được lưu an toàn trên trình duyệt và sẽ tự động đồng bộ lại."
        />
      )}

      {/* Sticky Header Bar */}
      <Card
        size="small"
        style={{
          borderRadius: 8,
          border: '1px solid #BFDBFE',
          position: 'sticky',
          top: 8,
          zIndex: 20,
          background: '#FFFFFF',
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <Space wrap>
            <Button icon={<ArrowLeft size={15} />} onClick={() => navigate('/portal/ngan-hang-de')}>
              Danh sách đề
            </Button>
            <div>
              <strong style={{ color: '#173B5B', fontSize: 15 }}>{attempt.examTitle}</strong>
              <div style={{ fontSize: 12, color: '#64748B' }}>
                Môn {attempt.subjectName} · Lượt #{attempt.attemptNo} · Đã trả lời {answeredCount}/
                {attempt.questions.length} câu
                {lastSavedAt ? ` · Lưu tạm lúc ${lastSavedAt}` : ''}
              </div>
            </div>
          </Space>

          <Space wrap>
            {isInProgress ? (
              <>
                <Tag
                  icon={<Clock size={14} />}
                  color={
                    remainingSecs !== null && remainingSecs <= 60
                      ? 'error'
                      : remainingSecs !== null && remainingSecs <= 300
                        ? 'warning'
                        : 'processing'
                  }
                  style={{ fontSize: 15, fontWeight: 700, padding: '5px 12px', margin: 0 }}
                >
                  {' '}
                  Còn lại: {formatCountdown(remainingSecs ?? attempt.remainingSeconds)}
                </Tag>
                <Button
                  icon={<Save size={15} />}
                  loading={saveDraftMutation.isPending}
                  onClick={() => saveDraftMutation.mutate(answersMap)}
                >
                  Lưu tạm
                </Button>
                <Button
                  type="primary"
                  icon={<Send size={15} />}
                  loading={submitMutation.isPending}
                  onClick={() => setConfirmSubmitOpen(true)}
                >
                  Nộp bài
                </Button>
              </>
            ) : (
              <Tag color={ATTEMPT_STATUS_COLORS[attempt.status]} style={{ fontSize: 14, padding: '4px 10px' }}>
                {ATTEMPT_STATUS_LABELS[attempt.status]}
              </Tag>
            )}
          </Space>
        </div>
      </Card>

      {/* Post-submission Score Summary */}
      {!isInProgress && (
        <Card
          size="small"
          style={{ borderRadius: 8, background: '#F0FDF4', border: '1px solid #86EFAC' }}
          title={
            <Space>
              <CheckCircle2 size={18} color="#16A34A" />
              <strong>Kết quả bài làm ôn tập (Đã khóa không chỉnh sửa sau nộp)</strong>
            </Space>
          }
        >
          <Descriptions bordered size="small" column={{ xs: 1, sm: 2, md: 4 }}>
            <Descriptions.Item label="Điểm tự chấm">
              <strong>{formatPoints(attempt.autoScore)}</strong>
            </Descriptions.Item>
            <Descriptions.Item label="Điểm tự luận GV">
              <strong>{formatPoints(attempt.manualScore)}</strong>
            </Descriptions.Item>
            <Descriptions.Item label="Tổng điểm đạt được">
              <strong style={{ color: '#0B57D0', fontSize: 16 }}>
                {formatPoints(attempt.finalScore)} / {formatPoints(attempt.totalPoints)}
              </strong>
            </Descriptions.Item>
            <Descriptions.Item label="Thời điểm nộp">
              {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString('vi-VN') : '—'}
              {attempt.autoSubmittedByTimeout && <Tag color="warning" style={{ marginLeft: 6 }}>Tự thu hết giờ</Tag>}
            </Descriptions.Item>
          </Descriptions>
        </Card>
      )}

      {/* Question Cards */}
      {attempt.questions.map((q) => (
        <Card
          key={q.questionId}
          size="small"
          style={{ borderRadius: 8 }}
          title={
            <Space wrap>
              <strong>Câu {q.displayOrder}</strong>
              <Tag color={QUESTION_TYPE_COLORS[q.type]}>{QUESTION_TYPE_SHORT_LABELS[q.type]}</Tag>
              <Tag>{formatPoints(q.points)} điểm</Tag>
              {!isInProgress && q.earnedScore !== null && (
                <Tag color={q.isCorrect ? 'success' : q.earnedScore > 0 ? 'processing' : 'error'}>
                  Đạt: {formatPoints(q.earnedScore)} / {formatPoints(q.points)}đ
                </Tag>
              )}
              {!isInProgress && q.type === 'ESSAY' && q.earnedScore === null && (
                <Tag color="warning">Chờ giáo viên chấm tự luận</Tag>
              )}
            </Space>
          }
        >
          <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', fontSize: 15, marginBottom: 12 }}>
            {q.content}
          </Typography.Paragraph>

          {q.hasQuestionImage && q.questionImageUrl && (
            <div style={{ marginBottom: 12 }}>
              <img
                src={q.questionImageUrl}
                alt={`Hình minh họa câu ${q.displayOrder}`}
                style={{ maxWidth: '100%', maxHeight: 300, borderRadius: 6 }}
              />
            </div>
          )}

          {renderQuestionInput(q)}

          {/* Post-submission Answer Key, Explanation & Teacher Comment */}
          {!isInProgress && (
            <div
              style={{
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 6,
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
              }}
            >
              {q.answerKey && (
                <div>
                  <strong>Đáp án chuẩn: </strong>
                  <code>{q.answerKey}</code>
                </div>
              )}
              {q.explanation && (
                <div style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>
                  <strong>Lời giải chi tiết: </strong>
                  {q.explanation}
                </div>
              )}
              {q.answerImageUrl && (
                <div style={{ marginTop: 8 }}>
                  <img
                    src={q.answerImageUrl}
                    alt={`Hình lời giải câu ${q.displayOrder}`}
                    style={{ maxWidth: '100%', maxHeight: 280, borderRadius: 6 }}
                  />
                </div>
              )}
              {q.teacherComment && (
                <Alert
                  style={{ marginTop: 8 }}
                  type="info"
                  showIcon
                  message={`Nhận xét của Giáo viên: ${q.teacherComment}`}
                />
              )}
            </div>
          )}
        </Card>
      ))}

      <Modal
        open={confirmSubmitOpen}
        title="Xác nhận nộp bài ôn tập?"
        onCancel={() => setConfirmSubmitOpen(false)}
        onOk={() => submitMutation.mutate(answersMap)}
        okText="Nộp bài ngay"
        cancelText="Tiếp tục kiểm tra bài"
        confirmLoading={submitMutation.isPending}
      >
        <p>
          Bạn đã trả lời <strong>{answeredCount}</strong> / <strong>{attempt.questions.length}</strong> câu hỏi.
        </p>
        <p style={{ marginBottom: 0, color: '#64748B' }}>
          Sau khi nộp bài, hệ thống khóa bài làm để chấm điểm và không thể chỉnh sửa lại đáp án của lượt này.
        </p>
      </Modal>
    </Space>
  );
};
