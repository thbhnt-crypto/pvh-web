import React, { useState } from 'react';
import { Alert, Button, Card, Space, Tag, Typography } from 'antd';
import { ArrowLeftRight, MapPin } from 'lucide-react';
import {
  EXAM_SEATING_COLUMNS,
  EXAM_SEATING_ROWS,
  buildSeatPositionFromNo,
  getClassTagColor,
} from './labels';
import type { ExamCandidateSeatDto } from './types';

export interface ExamSeatingChartGridProps {
  roomName: string;
  gradeLevel?: number;
  capacity?: number;
  candidates: ExamCandidateSeatDto[];
  editable?: boolean;
  swapping?: boolean;
  highlightStudentId?: number | null;
  highlightSeatNo?: number | null;
  onSwapSeats?: (
    first: ExamCandidateSeatDto,
    targetSeatNo: number,
    second?: ExamCandidateSeatDto | null
  ) => void;
}

export const ExamSeatingChartGrid: React.FC<ExamSeatingChartGridProps> = ({
  roomName,
  gradeLevel,
  capacity = 24,
  candidates,
  editable = false,
  swapping = false,
  highlightStudentId = null,
  highlightSeatNo = null,
  onSwapSeats,
}) => {
  const [selectedFirst, setSelectedFirst] = useState<ExamCandidateSeatDto | null>(null);

  const totalDesks = Math.min(24, Math.max(capacity, EXAM_SEATING_COLUMNS * EXAM_SEATING_ROWS));
  const seatMap = new Map<number, ExamCandidateSeatDto>();
  for (const c of candidates) {
    if (c.seatNo >= 1 && c.seatNo <= totalDesks) {
      seatMap.set(c.seatNo, c);
    }
  }

  const handleSeatClick = (seatNo: number, occupant: ExamCandidateSeatDto | undefined) => {
    if (!editable || swapping || !onSwapSeats) return;

    if (!selectedFirst) {
      if (occupant) {
        setSelectedFirst(occupant);
      }
      return;
    }

    if (selectedFirst.seatNo === seatNo) {
      setSelectedFirst(null);
      return;
    }

    const first = selectedFirst;
    setSelectedFirst(null);
    onSwapSeats(first, seatNo, occupant ?? null);
  };

  return (
    <Card
      size="small"
      style={{ borderRadius: 10, border: '1px solid #CBD5E1', width: '100%', minWidth: 0 }}
      title={
        <Space wrap size={8}>
          <MapPin size={16} color="#1D4ED8" />
          <span style={{ fontWeight: 700, color: '#0F172A' }}>
            Sơ đồ chỗ ngồi — Phòng {roomName}
            {gradeLevel ? ` (Khối ${gradeLevel})` : ''}
          </span>
          <Tag color="blue">4 dãy × 6 bàn = {totalDesks} chỗ</Tag>
        </Space>
      }
      extra={
        editable ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Bấm chọn 2 ghế bất kỳ để đổi chỗ trực tiếp
          </Typography.Text>
        ) : undefined
      }
    >
      <style>{`
        .kythi-seating-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          width: 100%;
          min-width: 0;
        }
        @media (max-width: 768px) {
          .kythi-seating-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
          }
        }
      `}</style>

      <Space direction="vertical" size="small" style={{ width: '100%', minWidth: 0 }}>
        {editable && selectedFirst && (
          <Alert
            type="info"
            showIcon
            icon={<ArrowLeftRight size={16} />}
            message={
              <span>
                Đang chọn: <strong>{selectedFirst.studentName}</strong> (SBD{' '}
                <code>{selectedFirst.sbd}</code> — Ghế {selectedFirst.seatNo}). Bấm vào ghế thứ hai
                để đổi chỗ ngay.
              </span>
            }
            action={
              <Button size="small" onClick={() => setSelectedFirst(null)}>
                Bỏ chọn
              </Button>
            }
          />
        )}

        {/* Bục giảng & Bàn giám thị */}
        <div
          style={{
            textAlign: 'center',
            padding: '8px 12px',
            borderRadius: 8,
            background: 'linear-gradient(90deg, #EFF6FF 0%, #DBEAFE 50%, #EFF6FF 100%)',
            border: '1px dashed #60A5FA',
            fontWeight: 600,
            fontSize: 13,
            color: '#1E3A8A',
          }}
        >
          BÀN GIÁM THỊ & BẢNG PHÒNG THI ({roomName})
        </div>

        {/* Lưới 4 dãy x 6 bàn = 24 ghế */}
        <div className="kythi-seating-grid" role="list" aria-label={`Sơ đồ ghế ngồi phòng ${roomName}`}>
          {Array.from({ length: totalDesks }, (_, idx) => {
            const seatNo = idx + 1;
            const occupant = seatMap.get(seatNo);
            const pos = buildSeatPositionFromNo(seatNo);
            const seatRow = occupant?.seatRow ?? pos.seatRow;
            const seatCol = occupant?.seatCol ?? pos.seatCol;
            const seatCode = occupant?.seatCode || `D${seatCol}-B${seatRow}`;

            const isSelected = selectedFirst?.seatNo === seatNo;
            const isHighlightedSelf =
              (highlightStudentId != null && occupant?.studentId === highlightStudentId) ||
              (highlightSeatNo != null && seatNo === highlightSeatNo);

            const interactive = editable && (Boolean(occupant) || Boolean(selectedFirst));

            return (
              <div
                key={seatNo}
                role={interactive ? 'button' : 'listitem'}
                tabIndex={interactive ? 0 : undefined}
                data-testid={`exam-seat-${seatNo}`}
                aria-label={
                  occupant
                    ? `Ghế ${seatNo} SBD ${occupant.sbd} ${occupant.studentName} Lớp ${occupant.className}`
                    : `Ghế ${seatNo} Trống`
                }
                onClick={() => handleSeatClick(seatNo, occupant)}
                onKeyDown={(e) => {
                  if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleSeatClick(seatNo, occupant);
                  }
                }}
                style={{
                  minWidth: 0,
                  overflow: 'hidden',
                  borderRadius: 8,
                  padding: '8px 9px',
                  cursor: interactive ? 'pointer' : 'default',
                  transition: 'all 0.15s ease',
                  border: isSelected
                    ? '2px solid #2563EB'
                    : isHighlightedSelf
                      ? '2px solid #16A34A'
                      : occupant
                        ? '1px solid #CBD5E1'
                        : '1px dashed #CBD5E1',
                  background: isSelected
                    ? '#DBEAFE'
                    : isHighlightedSelf
                      ? '#DCFCE7'
                      : occupant
                        ? '#FFFFFF'
                        : '#F8FAFC',
                  boxShadow: isSelected || isHighlightedSelf ? '0 0 0 2px rgba(37,99,235,0.12)' : 'none',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 4,
                    marginBottom: 4,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#64748B' }}>
                    Bàn {String(seatNo).padStart(2, '0')} · {seatCode}
                  </span>
                  {isHighlightedSelf && (
                    <Tag color="success" style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}>
                      Chỗ của bạn
                    </Tag>
                  )}
                </div>

                {occupant ? (
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#1D4ED8',
                        fontFamily: 'monospace',
                      }}
                    >
                      SBD: {occupant.sbd}
                    </div>
                    <div
                      title={occupant.studentName}
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: '#0F172A',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        margin: '2px 0 4px',
                      }}
                    >
                      {occupant.studentName}
                    </div>
                    <Tag
                      color={getClassTagColor(occupant.className)}
                      style={{ margin: 0, fontSize: 11 }}
                    >
                      Lớp {occupant.className}
                    </Tag>
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: '#94A3B8', padding: '10px 0 4px' }}>
                    Ghế trống
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Space>
    </Card>
  );
};
