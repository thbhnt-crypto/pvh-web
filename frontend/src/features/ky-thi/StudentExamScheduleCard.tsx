import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Select, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Award, Clock, Eye, MapPin, RefreshCw, UserCheck } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { examSessionApi } from './api';
import { ExamSeatingChartGrid } from './ExamSeatingChartGrid';
import {
  formatExamDate,
  formatFriendlyExamError,
  formatSeatDisplayLabel,
  getExamShiftColor,
  getExamShiftLabel,
  getExamStatusColor,
  getExamStatusLabel,
  getExamTypeColor,
  getExamTypeLabel,
  getSubjectVietnameseName,
  sanitizeVietnameseExamTitle,
} from './labels';
import type {
  ExamCandidateSeatDto,
  ExamShift,
  StudentExamScheduleItemDto,
} from './types';

export interface StudentExamScheduleCardProps {
  isGuardian: boolean;
}

export const StudentExamScheduleCard: React.FC<StudentExamScheduleCardProps> = ({
  isGuardian,
}) => {
  const { user } = useAuth();
  const [selectedStudentId, setSelectedStudentId] = useState<number | undefined>(undefined);
  const [selectedExamId, setSelectedExamId] = useState<number | undefined>(undefined);
  const [previewSlotId, setPreviewSlotId] = useState<number | null>(null);

  const guardianLinksQuery = useQuery({
    queryKey: ['academic', 'guardian-links', 'ky-thi', user?.id],
    queryFn: () => academicApi.links(true),
    enabled: isGuardian,
  });

  const verifiedLinks = (guardianLinksQuery.data ?? []).filter(
    (link) => String(link.status).toUpperCase() === 'VERIFIED'
  );

  const effectiveStudentId = isGuardian
    ? selectedStudentId && verifiedLinks.some((l) => l.studentId === selectedStudentId)
      ? selectedStudentId
      : verifiedLinks[0]?.studentId
    : undefined;

  const sessionsQuery = useQuery({
    queryKey: ['ky-thi', 'student-visible-sessions', user?.id],
    queryFn: () => examSessionApi.listSessions(),
    retry: false,
  });

  const visibleSessions = sessionsQuery.data ?? [];
  const effectiveExamId = selectedExamId ?? visibleSessions[0]?.id;

  const cardQuery = useQuery({
    queryKey: ['ky-thi', 'student-card', effectiveExamId, effectiveStudentId, user?.id],
    queryFn: () =>
      examSessionApi.getStudentExamCard({
        examId: effectiveExamId,
        studentId: effectiveStudentId,
      }),
    enabled: (!isGuardian || Boolean(effectiveStudentId)) && !sessionsQuery.isPending,
  });

  if (isGuardian && guardianLinksQuery.isPending) {
    return <Card loading title="Đang kiểm tra danh sách con đã xác minh..." />;
  }

  if (isGuardian && guardianLinksQuery.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải thông tin liên kết phụ huynh – học sinh"
        description={formatFriendlyExamError(guardianLinksQuery.error)}
        action={
          <Button size="small" type="primary" onClick={() => void guardianLinksQuery.refetch()}>
            Thử tải lại
          </Button>
        }
      />
    );
  }

  if (isGuardian && verifiedLinks.length === 0) {
    return (
      <Alert
        type="info"
        showIcon
        message="Chưa có liên kết học sinh đã được nhà trường xác minh"
        description="Vui lòng gửi yêu cầu liên kết phụ huynh – học sinh và chờ Giáo vụ xác minh để tra cứu Phiếu báo dự thi & Số báo danh của con."
      />
    );
  }

  if (cardQuery.isPending) {
    return <Card loading title="Đang tải dữ liệu lịch thi cá nhân..." />;
  }

  if (cardQuery.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải Phiếu báo dự thi"
        description={formatFriendlyExamError(cardQuery.error)}
        action={
          <Button
            size="small"
            type="primary"
            icon={<RefreshCw size={13} />}
            onClick={() => void cardQuery.refetch()}
          >
            Thử tải lại
          </Button>
        }
      />
    );
  }

  const card = cardQuery.data;
  if (!card) return null;

  const activeSeatItem =
    card.items.find((it) => it.slotId === previewSlotId) ?? card.items[0] ?? null;

  const selfCandidateForPreview: ExamCandidateSeatDto[] = activeSeatItem
    ? [
        {
          candidateId: card.studentId,
          studentId: card.studentId,
          studentCode: card.studentCode,
          studentName: card.studentName,
          className: card.className,
          gradeLevel: card.gradeLevel,
          sbd: card.sbd,
          roomId: activeSeatItem.roomId,
          roomCode: activeSeatItem.roomCode,
          roomName: activeSeatItem.roomName,
          seatNo: activeSeatItem.seatNo,
          seatCode: activeSeatItem.seatCode,
          seatRow: activeSeatItem.seatRow,
          seatCol: activeSeatItem.seatCol,
        },
      ]
    : [];

  const scheduleColumns: ColumnsType<StudentExamScheduleItemDto> = [
    {
      title: 'Môn thi',
      key: 'subject',
      width: 175,
      render: (_, it) => (
        <strong>{getSubjectVietnameseName(it.subjectId, it.subjectName)}</strong>
      ),
    },
    {
      title: 'Ngày thi',
      dataIndex: 'examDate',
      key: 'examDate',
      width: 115,
      render: (d: string) => <strong>{formatExamDate(d)}</strong>,
    },
    {
      title: 'Ca thi',
      dataIndex: 'shift',
      key: 'shift',
      width: 130,
      render: (s: ExamShift) => <Tag color={getExamShiftColor(s)}>{getExamShiftLabel(s)}</Tag>,
    },
    {
      title: 'Giờ làm bài',
      key: 'time',
      width: 155,
      render: (_, it) => (
        <Space size={4}>
          <Clock size={13} color="#475569" />
          <span>
            {it.startTime} – {it.endTime} ({it.durationMinutes}p)
          </span>
        </Space>
      ),
    },
    {
      title: 'Phòng thi',
      dataIndex: 'roomName',
      key: 'roomName',
      width: 120,
      render: (rm: string) => (
        <Tag color="blue" style={{ fontWeight: 700 }}>
          Phòng {rm}
        </Tag>
      ),
    },
    {
      title: 'Vị trí ghế ngồi',
      key: 'seat',
      width: 190,
      render: (_, it) => (
        <Tag color="success">
          {formatSeatDisplayLabel(it.seatNo, it.seatRow, it.seatCol, it.seatCode)}
        </Tag>
      ),
    },
    {
      title: 'Sơ đồ bàn',
      key: 'preview',
      width: 130,
      render: (_, it) => (
        <Button
          size="small"
          type={activeSeatItem?.slotId === it.slotId ? 'primary' : 'default'}
          icon={<Eye size={13} />}
          onClick={() => setPreviewSlotId(it.slotId)}
        >
          Xem chỗ ngồi
        </Button>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <style>{`
        .kythi-student-desktop-table { display: block; width: 100%; min-width: 0; overflow-x: auto; }
        .kythi-student-mobile-cards { display: none; }
        .kythi-exam-badge-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
          gap: 12px;
          width: 100%;
        }
        @media (max-width: 680px) {
          .kythi-student-desktop-table { display: none; }
          .kythi-student-mobile-cards { display: flex; flex-direction: column; gap: 10px; width: 100%; min-width: 0; }
          .kythi-exam-badge-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
          }
        }
      `}</style>

      {/* Thanh chọn con (cho Phụ huynh) & chọn kỳ thi */}
      {(isGuardian || visibleSessions.length > 1) && (
        <Card size="small" style={{ borderRadius: 8 }}>
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            {isGuardian && (
              <Space wrap>
                <UserCheck size={16} color="#15803D" />
                <Typography.Text strong>Học sinh (con đã xác minh):</Typography.Text>
                <Select<number>
                  aria-label="Chọn học sinh con đã xác minh"
                  style={{ minWidth: 230, maxWidth: '100%' }}
                  value={effectiveStudentId}
                  onChange={(val) => setSelectedStudentId(val)}
                  options={verifiedLinks.map((l) => ({
                    value: l.studentId,
                    label: `${l.studentName || 'Học sinh'}${l.studentCode ? ` (${l.studentCode})` : ''}`,
                  }))}
                />
              </Space>
            )}

            {visibleSessions.length > 1 && (
              <Space wrap>
                <Typography.Text strong>Kỳ thi:</Typography.Text>
                <Select<number>
                  aria-label="Chọn kỳ thi của học sinh"
                  style={{ minWidth: 240, maxWidth: '100%' }}
                  value={card.examId || effectiveExamId}
                  onChange={(val) => setSelectedExamId(val)}
                  options={visibleSessions.map((s) => ({
                    value: s.id,
                    label: sanitizeVietnameseExamTitle(s.name),
                  }))}
                />
              </Space>
            )}
          </Space>
        </Card>
      )}

      {/* Thẻ Phiếu báo dự thi & Số báo danh nổi bật */}
      <Card
        style={{
          borderRadius: 12,
          border: '1px solid #93C5FD',
          background: 'linear-gradient(135deg, #EFF6FF 0%, #FFFFFF 65%, #F0FDF4 100%)',
          width: '100%',
          minWidth: 0,
        }}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div>
              <Space wrap size={6}>
                <Award size={20} color="#1D4ED8" />
                <Typography.Title level={4} style={{ margin: 0, color: '#1E3A8A' }}>
                  Phiếu báo dự thi & Số báo danh
                </Typography.Title>
              </Space>
              <div style={{ marginTop: 4 }}>
                <Typography.Text strong style={{ fontSize: 15, color: '#0F172A' }}>
                  {sanitizeVietnameseExamTitle(card.examName)}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ display: 'block', fontSize: 13 }}>
                  Năm học {card.academicYearName} · {sanitizeVietnameseExamTitle(card.termName)}
                </Typography.Text>
              </div>
            </div>

            <Space wrap size={6}>
              <Tag color={getExamTypeColor(card.examType)}>{getExamTypeLabel(card.examType)}</Tag>
              <Tag color={getExamStatusColor(card.status)}>{getExamStatusLabel(card.status)}</Tag>
            </Space>
          </div>

          <div className="kythi-exam-badge-grid">
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: '#1D4ED8',
                color: '#FFFFFF',
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: 11, opacity: 0.9 }}>SỐ BÁO DANH</div>
              <div style={{ fontSize: 22, fontWeight: 800, fontFamily: 'monospace' }}>
                {card.sbd}
              </div>
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: 11, color: '#64748B' }}>HỌ VÀ TÊN THÍ SINH</div>
              <div
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: '#0F172A',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {card.studentName}
              </div>
              <div style={{ fontSize: 12, color: '#475569' }}>
                Lớp {card.className} · Mã {card.studentCode}
              </div>
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: 11, color: '#64748B' }}>PHÒNG THI</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#1D4ED8' }}>
                Phòng {card.primaryRoomName || activeSeatItem?.roomName || '—'}
              </div>
              <div style={{ fontSize: 12, color: '#475569' }}>Khối {card.gradeLevel}</div>
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: '#FFFFFF',
                border: '1px solid #CBD5E1',
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: 11, color: '#64748B' }}>VỊ TRÍ BÀN NGỒI</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#15803D' }}>
                {formatSeatDisplayLabel(
                  card.primarySeatNo ?? activeSeatItem?.seatNo,
                  card.primarySeatRow ?? activeSeatItem?.seatRow,
                  card.primarySeatCol ?? activeSeatItem?.seatCol,
                  card.primarySeatCode ?? activeSeatItem?.seatCode
                )}
              </div>
            </div>
          </div>
        </Space>
      </Card>

      {/* Lịch thi từng môn (Bảng trên Desktop, Thẻ gọn trên Di động 390px) */}
      <Card
        size="small"
        style={{ borderRadius: 10, width: '100%', minWidth: 0 }}
        title={`Lịch thi chi tiết theo môn (${card.items.length} môn thi)`}
      >
        <div className="kythi-student-desktop-table">
          <Table<StudentExamScheduleItemDto>
            rowKey="slotId"
            size="small"
            bordered
            columns={scheduleColumns}
            dataSource={card.items}
            pagination={false}
          />
        </div>

        <div className="kythi-student-mobile-cards">
          {card.items.map((it) => (
            <div
              key={it.slotId}
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                border:
                  activeSeatItem?.slotId === it.slotId
                    ? '1.5px solid #2563EB'
                    : '1px solid #E2E8F0',
                background: activeSeatItem?.slotId === it.slotId ? '#F8FAFC' : '#FFFFFF',
                minWidth: 0,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                  flexWrap: 'wrap',
                }}
              >
                <strong style={{ fontSize: 14, color: '#0F172A' }}>
                  {getSubjectVietnameseName(it.subjectId, it.subjectName)}
                </strong>
                <Tag color={getExamShiftColor(it.shift)} style={{ margin: 0 }}>
                  {getExamShiftLabel(it.shift)}
                </Tag>
              </div>

              <div style={{ fontSize: 13, color: '#334155', marginTop: 4 }}>
                Ngày {formatExamDate(it.examDate)} · {it.startTime} – {it.endTime} (
                {it.durationMinutes} phút)
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 6,
                  marginTop: 6,
                }}
              >
                <Space wrap size={4}>
                  <Tag color="blue" style={{ margin: 0 }}>
                    Phòng {it.roomName}
                  </Tag>
                  <Tag color="success" style={{ margin: 0 }}>
                    Bàn {String(it.seatNo).padStart(2, '0')} ({it.seatCode})
                  </Tag>
                </Space>

                <Button
                  size="small"
                  type="link"
                  icon={<MapPin size={12} />}
                  style={{ padding: 0 }}
                  onClick={() => setPreviewSlotId(it.slotId)}
                >
                  Xem sơ đồ bàn
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Xem nhanh vị trí bàn của mình trên sơ đồ phòng thi 24 chỗ */}
      {activeSeatItem && (
        <ExamSeatingChartGrid
          roomName={activeSeatItem.roomName}
          gradeLevel={card.gradeLevel}
          capacity={card.roomCapacity || 24}
          candidates={selfCandidateForPreview}
          editable={false}
          highlightStudentId={card.studentId}
          highlightSeatNo={activeSeatItem.seatNo}
        />
      )}
    </Space>
  );
};
