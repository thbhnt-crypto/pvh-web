import React, { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Descriptions,
  Divider,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import { CheckCircle2, Lock, Save, Unlock } from 'lucide-react';
import { lessonLogApi } from './api';
import {
  ABSENCE_TYPE_LABELS,
  LESSON_RATING_LABELS,
  formatFriendlyLessonLogError,
  formatVnDate,
  formatVnDateTime,
  getDayLabel,
  getDeliveryTypeColor,
  getDeliveryTypeLabel,
  getEntryStatusColor,
  getEntryStatusLabel,
  getLessonSubjectName,
  getPeriodTimeRange,
  getSessionLabel,
} from './labels';
import type {
  LessonAbsenceType,
  LessonAbsentStudentDto,
  LessonLogEntryDto,
  LessonRating,
} from './types';

export interface LessonEntryDrawerModalProps {
  open: boolean;
  entry: LessonLogEntryDto | null;
  academicYearId?: number;
  termId?: number;
  weekNumber?: number;
  canEdit: boolean;
  onClose: () => void;
  onSaved: (updated: LessonLogEntryDto) => void;
  onUnlockRequested?: () => void;
}

function inferGradeLevelFromClassName(className: string): number | undefined {
  const match = /^(10|11|12)/.exec(className.trim());
  return match ? Number(match[1]) : undefined;
}

interface LessonEntryModalInnerProps {
  entry: LessonLogEntryDto;
  academicYearId?: number;
  termId?: number;
  weekNumber?: number;
  canEdit: boolean;
  onClose: () => void;
  onSaved: (updated: LessonLogEntryDto) => void;
  onUnlockRequested?: () => void;
}

const LessonEntryModalInner: React.FC<LessonEntryModalInnerProps> = ({
  entry,
  academicYearId,
  termId,
  weekNumber,
  canEdit,
  onClose,
  onSaved,
  onUnlockRequested,
}) => {
  const submittingRef = useRef(false);

  const [ppctNumber, setPpctNumber] = useState<number | null>(entry.ppctNumber);
  const [lessonTitle, setLessonTitle] = useState<string>(entry.lessonTitle);
  const [absentStudents, setAbsentStudents] = useState<LessonAbsentStudentDto[]>(
    entry.absentStudents
  );
  const [comment, setComment] = useState<string>(entry.comment);
  const [rating, setRating] = useState<LessonRating | null>(entry.rating ?? 'A');
  const [unlockReason, setUnlockReason] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isLocked = entry.weekLocked;
  const effectiveEditable = canEdit && !isLocked;
  const gradeLevel = inferGradeLevelFromClassName(entry.className);

  const ppctQuery = useQuery({
    queryKey: ['lesson-logs', 'ppct', entry.subjectId, gradeLevel, termId],
    queryFn: () =>
      lessonLogApi.getPpctSuggestions({
        subjectId: entry.subjectId,
        gradeLevel,
        termId,
      }),
    enabled: Boolean(entry.subjectId) && effectiveEditable,
    retry: false,
  });

  const studentsQuery = useQuery({
    queryKey: ['lesson-logs', 'class-students', academicYearId, entry.classId],
    queryFn: () => lessonLogApi.getClassStudents(academicYearId!, entry.classId),
    enabled: Boolean(academicYearId) && Boolean(entry.classId) && effectiveEditable,
    retry: false,
  });

  const rosterMap = new Map<number, { studentId: number; studentCode: string; studentName: string }>();
  for (const s of studentsQuery.data ?? []) {
    rosterMap.set(s.id, {
      studentId: s.id,
      studentCode: s.studentCode,
      studentName: s.fullName,
    });
  }
  for (const abs of absentStudents) {
    if (!rosterMap.has(abs.studentId)) {
      rosterMap.set(abs.studentId, {
        studentId: abs.studentId,
        studentCode: abs.studentCode,
        studentName: abs.studentName,
      });
    }
  }
  const studentOptions = Array.from(rosterMap.values()).map((s) => ({
    value: s.studentId,
    label: s.studentCode ? `${s.studentCode} — ${s.studentName}` : s.studentName,
  }));

  const totalStudents =
    entry.totalStudents > 0
      ? entry.totalStudents
      : Math.max((studentsQuery.data ?? []).length, absentStudents.length, 40);
  const presentCount = Math.max(0, totalStudents - absentStudents.length);
  const excusedCount = absentStudents.filter((s) => s.absenceType === 'EXCUSED').length;
  const unexcusedCount = absentStudents.filter((s) => s.absenceType === 'UNEXCUSED').length;

  const handleSelectPpct = (selectedPpctNo: number) => {
    const matched = (ppctQuery.data ?? []).find((p) => p.ppctNumber === selectedPpctNo);
    if (matched) {
      setPpctNumber(matched.ppctNumber);
      setLessonTitle(matched.lessonTitle);
      setFormError(null);
    }
  };

  const handleAbsentSelectionChange = (selectedIds: number[]) => {
    const nextList: LessonAbsentStudentDto[] = selectedIds.map((id) => {
      const existing = absentStudents.find((item) => item.studentId === id);
      if (existing) return existing;
      const meta = rosterMap.get(id);
      return {
        studentId: id,
        studentCode: meta?.studentCode ?? '',
        studentName: meta?.studentName ?? `HS #${id}`,
        absenceType: 'EXCUSED',
      };
    });
    setAbsentStudents(nextList);
  };

  const handleUpdateAbsenceType = (studentId: number, absenceType: LessonAbsenceType) => {
    setAbsentStudents((prev) =>
      prev.map((item) => (item.studentId === studentId ? { ...item, absenceType } : item))
    );
  };

  const handleSubmitSave = async (sign: boolean) => {
    if (submittingRef.current || !effectiveEditable) return;

    const trimmedTitle = lessonTitle.trim();
    if (!trimmedTitle) {
      setFormError('Vui lòng chọn hoặc nhập tên bài dạy theo Phân phối chương trình trước khi lưu.');
      return;
    }
    if (sign && !rating) {
      setFormError('Vui lòng chọn xếp loại tiết học (Loại A, B, C hoặc D) trước khi ký xác nhận.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFormError(null);
    try {
      const saved = await lessonLogApi.saveLessonEntry({
        entryId: entry.id,
        termId: termId ?? entry.termId,
        weekNumber: weekNumber ?? entry.weekNumber,
        classId: entry.classId,
        lessonDate: entry.lessonDate,
        dayOfWeek: entry.dayOfWeek,
        session: entry.session,
        periodNo: entry.periodNo,
        subjectId: entry.subjectId,
        ppctNumber,
        lessonTitle: trimmedTitle,
        absentStudents,
        comment: comment.trim(),
        rating,
        sign,
        version: entry.version,
      });
      void message.success(
        sign
          ? `Đã ghi và ký xác nhận tiết ${entry.periodNo} lớp ${entry.className}.`
          : `Đã lưu bản nháp tiết ${entry.periodNo} lớp ${entry.className}.`
      );
      onSaved(saved);
      onClose();
    } catch (err) {
      setFormError(formatFriendlyLessonLogError(err));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleSubmitUnlockRequest = async () => {
    if (submittingRef.current) return;
    const trimmedReason = unlockReason.trim();
    if (trimmedReason.length < 5) {
      setFormError('Vui lòng nhập lý do xin mở khóa tuần rõ ràng (ít nhất 5 ký tự).');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFormError(null);
    try {
      await lessonLogApi.requestWeekUnlock({
        termId: termId ?? entry.termId,
        weekNumber: weekNumber ?? entry.weekNumber ?? 1,
        classId: entry.classId,
        entryId: entry.id,
        reason: trimmedReason,
      });
      void message.success('Đã gửi yêu cầu mở khóa tuần tới Giáo vụ / Ban Giám hiệu.');
      onUnlockRequested?.();
      onClose();
    } catch (err) {
      setFormError(formatFriendlyLessonLogError(err));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      width="min(680px, 96vw)"
      title={
        <Space wrap>
          <span>
            Sổ đầu bài Lớp {entry.className} — {getDayLabel(entry.dayOfWeek)} ({formatVnDate(entry.lessonDate)})
          </span>
          <Tag color={getEntryStatusColor(entry)}>{getEntryStatusLabel(entry)}</Tag>
        </Space>
      }
      onCancel={() => {
        if (!submitting) onClose();
      }}
      destroyOnHidden
      footer={
        effectiveEditable ? (
          <Space wrap style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button disabled={submitting} onClick={onClose}>
              Đóng
            </Button>
            <Button
              icon={<Save size={15} />}
              loading={submitting}
              onClick={() => void handleSubmitSave(false)}
            >
              Lưu nháp
            </Button>
            <Button
              type="primary"
              icon={<CheckCircle2 size={15} />}
              loading={submitting}
              onClick={() => void handleSubmitSave(true)}
            >
              Ký xác nhận
            </Button>
          </Space>
        ) : (
          <Button onClick={onClose}>Đóng</Button>
        )
      }
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Descriptions
          size="small"
          bordered
          column={{ xs: 1, sm: 2 }}
          items={[
            {
              key: 'slot',
              label: 'Buổi / Tiết',
              children: (
                <strong>
                  {getSessionLabel(entry.session)} · Tiết {entry.periodNo} (
                  {getPeriodTimeRange(entry.session, entry.periodNo)})
                </strong>
              ),
            },
            {
              key: 'subject',
              label: 'Môn học',
              children: (
                <Space size={6} wrap>
                  <strong>{getLessonSubjectName(entry.subjectId, entry.subjectName)}</strong>
                  <Tag color={getDeliveryTypeColor(entry.deliveryType)} style={{ margin: 0 }}>
                    {getDeliveryTypeLabel(entry.deliveryType)}
                  </Tag>
                </Space>
              ),
            },
            {
              key: 'teacher',
              label: 'Giáo viên giảng dạy',
              children: entry.actualTeacherName || entry.scheduledTeacherName,
            },
            {
              key: 'signedInfo',
              label: 'Xác nhận chữ ký',
              children: entry.signed
                ? `${entry.signedByName ?? entry.actualTeacherName} (${formatVnDateTime(entry.signedAt)})`
                : 'Chưa ký xác nhận',
            },
          ]}
        />

        {formError && (
          <Alert
            type="error"
            showIcon
            closable
            onClose={() => setFormError(null)}
            message={formError}
          />
        )}

        {isLocked && (
          <Alert
            type="warning"
            showIcon
            icon={<Lock size={18} />}
            message="Tuần học này đã được Giáo vụ / Ban Giám hiệu duyệt khóa sổ"
            description="Không thể chỉnh sửa hoặc ghi đè trực tiếp tiết học trong tuần đã khóa. Nếu cần bổ sung hoặc đính chính, vui lòng gửi Yêu cầu mở khóa tuần bên dưới."
          />
        )}

        <div>
          <Typography.Text strong>
            1. Phân phối chương trình (PPCT) & Tên bài dạy <span style={{ color: '#DC2626' }}>*</span>
          </Typography.Text>
          {effectiveEditable && (
            <div style={{ marginTop: 6 }} data-testid="ppct-suggestion-select">
              <Select
                aria-label="Chọn bài dạy theo phân phối chương trình"
                style={{ width: '100%' }}
                virtual={false}
                loading={ppctQuery.isLoading}
                showSearch
                optionFilterProp="label"
                placeholder="Chọn nhanh bài dạy từ gợi ý Phân phối chương trình môn..."
                value={
                  ppctNumber && (ppctQuery.data ?? []).some((p) => p.ppctNumber === ppctNumber)
                    ? ppctNumber
                    : undefined
                }
                onChange={handleSelectPpct}
                options={(ppctQuery.data ?? []).map((p) => ({
                  value: p.ppctNumber,
                  label: `Tiết PPCT ${p.ppctNumber}: ${p.lessonTitle}${p.chapterTitle ? ` (${p.chapterTitle})` : ''}`,
                }))}
              />
            </div>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '130px minmax(0, 1fr)',
              gap: 8,
              marginTop: 8,
            }}
          >
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Tiết PPCT
              </Typography.Text>
              <InputNumber
                aria-label="Số tiết PPCT"
                min={1}
                max={200}
                style={{ width: '100%' }}
                disabled={!effectiveEditable}
                value={ppctNumber}
                onChange={(val) => setPpctNumber(typeof val === 'number' ? val : null)}
                placeholder="VD: 34"
              />
            </div>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Tên bài dạy / Nội dung tiết học
              </Typography.Text>
              <Input
                aria-label="Tên bài dạy"
                disabled={!effectiveEditable}
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="Nhập tên bài dạy hoặc nội dung thực hiện trên lớp..."
              />
            </div>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <Typography.Text strong>2. Điểm danh sĩ số & Học sinh vắng tiết</Typography.Text>
            <Tag color={absentStudents.length === 0 ? 'success' : 'gold'} style={{ margin: 0 }}>
              Có mặt: {presentCount}/{totalStudents} HS
              {absentStudents.length > 0
                ? ` (${excusedCount} có phép · ${unexcusedCount} không phép)`
                : ' (Đủ sĩ số)'}
            </Tag>
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
            Lưu ý Điều 12 Thông tư 22: Đây là ghi nhận vắng tiết; hệ thống chỉ tự động đồng bộ sang buổi nghỉ chuyên cần khi học sinh vắng tất cả các tiết đã ghi của buổi đó (không ghi đè buổi điểm danh đã có hoặc đã khóa).
          </Typography.Text>

          <div style={{ marginTop: 6 }} data-testid="absent-students-select">
            <Select
              mode="multiple"
              aria-label="Chọn học sinh vắng"
              style={{ width: '100%' }}
              virtual={false}
              disabled={!effectiveEditable}
              showSearch
              optionFilterProp="label"
              placeholder="Gõ mã hoặc họ tên để đánh dấu học sinh vắng mặt trong tiết..."
              value={absentStudents.map((s) => s.studentId)}
              onChange={handleAbsentSelectionChange}
              options={studentOptions}
            />
          </div>

          {absentStudents.length > 0 && (
            <div
              style={{
                marginTop: 8,
                border: '1px solid #E2E8F0',
                borderRadius: 6,
                padding: 8,
                background: '#F8FAFC',
              }}
            >
              {absentStudents.map((st) => (
                <div
                  key={st.studentId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    padding: '4px 0',
                  }}
                >
                  <Typography.Text style={{ fontSize: 13 }}>
                    <strong>{st.studentName}</strong>
                    {st.studentCode ? ` (${st.studentCode})` : ''}
                  </Typography.Text>
                  <Radio.Group
                    aria-label={`Phân loại vắng của ${st.studentName}`}
                    disabled={!effectiveEditable}
                    value={st.absenceType}
                    onChange={(e) =>
                      handleUpdateAbsenceType(st.studentId, e.target.value as LessonAbsenceType)
                    }
                  >
                    <Radio value="EXCUSED">{ABSENCE_TYPE_LABELS.EXCUSED}</Radio>
                    <Radio value="UNEXCUSED">{ABSENCE_TYPE_LABELS.UNEXCUSED}</Radio>
                  </Radio.Group>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <Typography.Text strong>3. Nhận xét tiết học của Giáo viên</Typography.Text>
          <Input.TextArea
            aria-label="Nhận xét tiết học"
            rows={3}
            style={{ marginTop: 6 }}
            disabled={!effectiveEditable}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Nhận xét nề nếp, thái độ học tập, sự chuẩn bị bài của lớp..."
          />
        </div>

        <div>
          <Typography.Text strong>
            4. Xếp loại tiết học <span style={{ color: '#DC2626' }}>*</span>
          </Typography.Text>
          <div style={{ marginTop: 6 }}>
            <Radio.Group
              aria-label="Xếp loại tiết học"
              disabled={!effectiveEditable}
              value={rating}
              onChange={(e) => setRating(e.target.value as LessonRating)}
            >
              <Space wrap>
                {(['A', 'B', 'C', 'D'] as LessonRating[]).map((rKey) => (
                  <Radio key={rKey} value={rKey}>
                    {LESSON_RATING_LABELS[rKey]}
                  </Radio>
                ))}
              </Space>
            </Radio.Group>
          </div>
        </div>

        {isLocked && canEdit && (
          <>
            <Divider style={{ margin: '8px 0' }} />
            <div
              style={{
                background: '#FFFBEB',
                border: '1px solid #FDE68A',
                borderRadius: 8,
                padding: 12,
              }}
            >
              <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                Gửi yêu cầu mở khóa sổ tuần tới Giáo vụ / Ban Giám hiệu
              </Typography.Text>
              {entry.unlockRequested ? (
                <Tag color="warning">
                  Đã gửi yêu cầu mở khóa tuần — đang chờ Giáo vụ / Ban Giám hiệu phê duyệt
                </Tag>
              ) : (
                <Space direction="vertical" size={8} style={{ width: '100%' }}>
                  <Input.TextArea
                    aria-label="Lý do yêu cầu mở khóa tuần"
                    rows={2}
                    value={unlockReason}
                    onChange={(e) => setUnlockReason(e.target.value)}
                    placeholder="Nhập lý do xin mở khóa tuần (ví dụ: bổ sung nhận xét tiết dạy bù hoặc cập nhật giấy phép nghỉ học của HS)..."
                  />
                  <Button
                    type="primary"
                    icon={<Unlock size={15} />}
                    loading={submitting}
                    onClick={() => void handleSubmitUnlockRequest()}
                  >
                    Yêu cầu mở khóa tuần
                  </Button>
                </Space>
              )}
            </div>
          </>
        )}
      </Space>
    </Modal>
  );
};

export const LessonEntryDrawerModal: React.FC<LessonEntryDrawerModalProps> = ({
  open,
  entry,
  ...rest
}) => {
  if (!open || !entry) return null;
  return (
    <LessonEntryModalInner
      key={`${entry.id}-${entry.version ?? 0}`}
      entry={entry}
      {...rest}
    />
  );
};
