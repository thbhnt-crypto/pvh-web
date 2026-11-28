import React from 'react';
import {
  Alert,
  Button,
  Card,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { CheckCircle2, Eye, PlayCircle, Users } from 'lucide-react';
import { UnifiedErrorAlert } from '@/components/common/UnifiedErrorState';
import {
  formatRolloverDate,
  formatRolloverDateTime,
  getSubjectCombinationLabel,
} from './labels';
import type {
  RolloverAcademicYearItem,
  RolloverClassPreviewItem,
  RolloverPreviewResponse,
  RolloverTermInput,
} from './types';

export interface RolloverDryRunPreviewPanelProps {
  academicYears: RolloverAcademicYearItem[];
  sourceYearId: number | undefined;
  targetYearName: string;
  startDate: string;
  endDate: string;
  terms: RolloverTermInput[];
  onChangeSourceYear: (yearId: number) => void;
  onChangeTargetYearName: (name: string) => void;
  onChangeStartDate: (date: string) => void;
  onChangeEndDate: (date: string) => void;
  onChangeTermField: (
    termIndex: number,
    field: 'name' | 'startDate' | 'endDate',
    value: string
  ) => void;
  onRunDryRun: () => void;
  isRunningDryRun: boolean;
  dryRunError: unknown;
  preview: RolloverPreviewResponse | null;
  isPreviewStale: boolean;
  canConfirmRollover: boolean;
  onOpenConfirmModal: () => void;
}

export const RolloverDryRunPreviewPanel: React.FC<RolloverDryRunPreviewPanelProps> = ({
  academicYears,
  sourceYearId,
  targetYearName,
  startDate,
  endDate,
  terms,
  onChangeSourceYear,
  onChangeTargetYearName,
  onChangeStartDate,
  onChangeEndDate,
  onChangeTermField,
  onRunDryRun,
  isRunningDryRun,
  dryRunError,
  preview,
  isPreviewStale,
  canConfirmRollover,
  onOpenConfirmModal,
}) => {
  const sourceYearObj = academicYears.find((y) => y.id === sourceYearId);
  const previewReadyToConfirm = Boolean(
    preview && preview.canConfirm && preview.blockers.length === 0
  );
  const canOpenOfficialConfirm = Boolean(
    canConfirmRollover && previewReadyToConfirm && !isPreviewStale
  );

  const previewSourceYearName =
    academicYears.find((y) => y.id === preview?.sourceYearId)?.name ??
    sourceYearObj?.name ??
    'Năm học nguồn';
  const previewTargetYearName = preview?.targetYearName || targetYearName.trim();

  return (
    <Card
      style={{
        borderRadius: 10,
        border: '1px solid #CBD5E1',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
      }}
      title={
        <Space wrap size={8}>
          <Eye size={19} color="#173B5B" />
          <span style={{ fontWeight: 700, color: '#173B5B' }}>
            Bước 2 — Chạy thử xem trước kết chuyển năm học
          </span>
          {sourceYearObj && targetYearName.trim() && (
            <Tag color="geekblue">
              {sourceYearObj.name} → {targetYearName.trim()}
            </Tag>
          )}
        </Space>
      }
    >
      <Space direction="vertical" size={16} style={{ width: '100%', minWidth: 0 }}>
        {/* Khung cấu hình năm nguồn -> năm đích & 02 học kỳ */}
        <div
          style={{
            padding: 14,
            borderRadius: 8,
            backgroundColor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
              gap: 12,
              width: '100%',
            }}
          >
            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                Năm học nguồn (đóng sang chỉ đọc)
              </Typography.Text>
              <Select
                aria-label="Chọn năm học nguồn kết chuyển"
                style={{ width: '100%' }}
                placeholder="Chọn năm học nguồn"
                value={sourceYearId}
                onChange={onChangeSourceYear}
                options={academicYears.map((yr) => ({
                  value: yr.id,
                  label: yr.isCurrent ? `${yr.name} (Năm hiện hành)` : yr.name,
                }))}
              />
            </div>

            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                Năm học đích dự kiến mở mới
              </Typography.Text>
              <Input
                aria-label="Năm học đích kết chuyển"
                value={targetYearName}
                onChange={(e) => onChangeTargetYearName(e.target.value)}
                placeholder="Ví dụ: 2027–2028"
                maxLength={24}
              />
            </div>

            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                Ngày bắt đầu năm học mới
              </Typography.Text>
              <Input
                aria-label="Ngày bắt đầu năm học mới"
                type="date"
                value={startDate}
                onChange={(e) => onChangeStartDate(e.target.value)}
              />
            </div>

            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                Ngày kết thúc năm học mới
              </Typography.Text>
              <Input
                aria-label="Ngày kết thúc năm học mới"
                type="date"
                value={endDate}
                onChange={(e) => onChangeEndDate(e.target.value)}
              />
            </div>
          </div>

          {/* Thiết lập 02 học kỳ của năm học mới */}
          <div
            style={{
              marginTop: 12,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
              gap: 12,
              width: '100%',
            }}
          >
            {terms.map((term, idx) => (
              <div
                key={`term-input-${idx}`}
                style={{
                  padding: '10px 12px',
                  borderRadius: 6,
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                }}
              >
                <Typography.Text strong style={{ fontSize: 12, color: '#173B5B' }}>
                  {term.name || `Học kỳ ${idx + 1}`}
                </Typography.Text>
                <div
                  style={{
                    marginTop: 6,
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 8,
                  }}
                >
                  <Input
                    size="small"
                    aria-label={`Ngày bắt đầu ${term.name || `Học kỳ ${idx + 1}`}`}
                    type="date"
                    value={term.startDate}
                    onChange={(e) => onChangeTermField(idx, 'startDate', e.target.value)}
                  />
                  <Input
                    size="small"
                    aria-label={`Ngày kết thúc ${term.name || `Học kỳ ${idx + 1}`}`}
                    type="date"
                    value={term.endDate}
                    onChange={(e) => onChangeTermField(idx, 'endDate', e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 14,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
              alignItems: 'center',
            }}
          >
            <Button
              type="primary"
              icon={<PlayCircle size={16} />}
              loading={isRunningDryRun}
              disabled={!sourceYearId || !targetYearName.trim()}
              onClick={onRunDryRun}
              style={{
                backgroundColor: '#0B57D0',
                borderColor: '#0B57D0',
                fontWeight: 600,
                whiteSpace: 'normal',
                height: 'auto',
                minHeight: 38,
                paddingBlock: 6,
              }}
            >
              Chạy thử (Không ghi dữ liệu thật)
            </Button>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Thao tác chạy thử chỉ tính toán xem trước sĩ số từng lớp, không ghi dữ liệu năm học mới vào cơ sở dữ liệu.
            </Typography.Text>
          </div>
        </div>

        {dryRunError !== null && dryRunError !== undefined && (
          <UnifiedErrorAlert
            title="Chạy thử kết chuyển năm học không thành công"
            error={dryRunError}
            onRetry={onRunDryRun}
          />
        )}

        {preview && isPreviewStale && (
          <Alert
            type="warning"
            showIcon
            message="Cấu hình năm học hoặc lịch học kỳ vừa thay đổi"
            description='Vui lòng bấm lại "Chạy thử (Không ghi dữ liệu thật)" để cập nhật bảng xem trước và mã phiên xem trước mới nhất.'
          />
        )}

        {preview && (
          <Space direction="vertical" size={14} style={{ width: '100%', minWidth: 0 }}>
            <Alert
              type="info"
              showIcon
              message={`Bản xem trước chạy thử: ${previewSourceYearName} → ${previewTargetYearName} (Không ghi dữ liệu thật)`}
              description={`Khung năm học mới: ${formatRolloverDate(preview.startDate ?? startDate)} – ${formatRolloverDate(preview.endDate ?? endDate)}${
                preview.generatedAt
                  ? ` · Thời điểm tính thử: ${formatRolloverDateTime(preview.generatedAt)}`
                  : ''
              }`}
            />

            {/* 4 thẻ số liệu tổng hợp toàn trường */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 205px), 1fr))',
                gap: 12,
                width: '100%',
              }}
            >
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 8,
                  backgroundColor: '#F0FDF4',
                  border: '1px solid #BBF7D0',
                }}
              >
                <Typography.Text style={{ fontSize: 12, color: '#166534', fontWeight: 600 }}>
                  HS lên lớp thẳng (giữ nguyên tổ hợp)
                </Typography.Text>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#14532D', marginTop: 2 }}>
                  {preview.counts.promoted} HS
                </div>
                <div style={{ fontSize: 12, color: '#166534', marginTop: 4 }}>
                  Chuyển khối 10→11 &amp; 11→12 giữ nguyên tổ hợp môn
                </div>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 8,
                  backgroundColor: '#FFFBEB',
                  border: '1px solid #FDE68A',
                }}
              >
                <Typography.Text style={{ fontSize: 12, color: '#92400E', fontWeight: 600 }}>
                  HS ở lại lớp (học lại cùng khối)
                </Typography.Text>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#78350F', marginTop: 2 }}>
                  {preview.counts.retained} HS
                </div>
                <div style={{ fontSize: 12, color: '#92400E', marginTop: 4 }}>
                  Giữ khối hiện tại sang năm {previewTargetYearName}
                </div>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 8,
                  backgroundColor: '#EFF6FF',
                  border: '1px solid #BFDBFE',
                }}
              >
                <Typography.Text style={{ fontSize: 12, color: '#1E40AF', fontWeight: 600 }}>
                  HS lớp 12 hoàn tất chương trình
                </Typography.Text>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#1E3A8A', marginTop: 2 }}>
                  {preview.counts.graduated} HS
                </div>
                <div style={{ marginTop: 4 }}>
                  <Tag color="blue" style={{ margin: 0 }}>
                    Đã tốt nghiệp ra trường
                  </Tag>
                </div>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 8,
                  backgroundColor: '#F8FAFC',
                  border: '1px solid #CBD5E1',
                }}
              >
                <Typography.Text style={{ fontSize: 12, color: '#334155', fontWeight: 600 }}>
                  Khởi tạo năm mới &amp; Phân công
                </Typography.Text>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#173B5B', marginTop: 2 }}>
                  {preview.classes.length} lớp · {terms.length} học kỳ
                </div>
                <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                  Phân công giảng dạy sao chép: <strong>{preview.assignmentCount}</strong>
                </div>
              </div>
            </div>

            {/* Bảng chi tiết sĩ số dự kiến từng lớp năm mới */}
            <div>
              <Typography.Title level={5} style={{ margin: '4px 0 8px', color: '#173B5B' }}>
                <Users size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Bảng dự kiến sĩ số từng lớp năm {previewTargetYearName}
              </Typography.Title>

              <div style={{ width: '100%', maxWidth: '100%', overflowX: 'auto' }}>
                <Table<RolloverClassPreviewItem>
                  rowKey="rowKey"
                  size="small"
                  pagination={false}
                  scroll={{ x: 760 }}
                  dataSource={preview.classes}
                  locale={{
                    emptyText: 'Chưa có danh sách lớp dự kiến cho cấu hình đã chọn.',
                  }}
                  columns={[
                    {
                      title: 'Lớp năm mới',
                      dataIndex: 'className',
                      width: 135,
                      render: (cls: string) => <Tag color="geekblue">{cls}</Tag>,
                    },
                    {
                      title: 'Khối',
                      dataIndex: 'gradeLevel',
                      width: 90,
                      align: 'center',
                      render: (grade: number) => `Khối ${grade}`,
                    },
                    {
                      title: 'Tổ hợp môn CT 2018',
                      key: 'combination',
                      width: 240,
                      render: (_, r) => (
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 500 }}>
                            {getSubjectCombinationLabel(r.combinationCode, r.combinationName)}
                          </div>
                          {r.combinationCode && (
                            <Tag color="cyan" style={{ marginTop: 2, fontSize: 11 }}>
                              Giữ nguyên tổ hợp môn
                            </Tag>
                          )}
                        </div>
                      ),
                    },
                    {
                      title: 'Lên lớp',
                      dataIndex: 'promoted',
                      width: 95,
                      align: 'center',
                      render: (val: number) =>
                        val > 0 ? <strong style={{ color: '#15803D' }}>{val}</strong> : '0',
                    },
                    {
                      title: 'Ở lại lớp',
                      dataIndex: 'retained',
                      width: 95,
                      align: 'center',
                      render: (val: number) =>
                        val > 0 ? <strong style={{ color: '#B45309' }}>{val}</strong> : '0',
                    },
                    {
                      title: 'Sĩ số dự kiến năm mới',
                      dataIndex: 'expectedSize',
                      width: 155,
                      align: 'center',
                      render: (val: number) => (
                        <Tag color="green" style={{ fontWeight: 700, fontSize: 13 }}>
                          {val} HS
                        </Tag>
                      ),
                    },
                    {
                      title: 'GVCN dự kiến',
                      key: 'teacher',
                      width: 165,
                      render: (_, r) => {
                        if (r.teacherName) return <strong>{r.teacherName}</strong>;
                        if (r.teacherId !== null) return <span>GV #{r.teacherId}</span>;
                        return <Typography.Text type="secondary">Chưa gán</Typography.Text>;
                      },
                    },
                  ]}
                />
              </div>
            </div>

            {/* Chốt chuyển sang Bước 3 — Xác nhận kết chuyển chính thức */}
            <div
              style={{
                padding: 14,
                borderRadius: 8,
                border: canOpenOfficialConfirm ? '1px solid #86EFAC' : '1px solid #FECACA',
                backgroundColor: canOpenOfficialConfirm ? '#F0FDF4' : '#FEF2F2',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, color: '#0F172A' }}>
                  Bước 3 — Chuyển sang xác nhận kết chuyển chính thức
                </div>
                <Typography.Text style={{ fontSize: 13, color: '#475569' }}>
                  {!canConfirmRollover
                    ? 'Tài khoản Giáo vụ chỉ được kiểm tra điều kiện và chạy thử xem trước. Chỉ Ban Giám hiệu có quyền xác nhận kết chuyển chính thức.'
                    : !previewReadyToConfirm
                      ? 'Đang bị chặn: Vui lòng hoàn tất tất cả hạng mục điều kiện ở Bước 1 trước khi thực hiện kết chuyển chính thức.'
                      : isPreviewStale
                        ? 'Cấu hình đã thay đổi — vui lòng chạy thử lại để làm mới số liệu xem trước.'
                        : 'Số liệu chạy thử và điều kiện tiên quyết đã hợp lệ. Ban Giám hiệu có thể mở hộp thoại xác nhận 2 lớp để thực thi.'}
                </Typography.Text>
              </div>

              <Button
                type="primary"
                icon={<CheckCircle2 size={16} />}
                disabled={!canOpenOfficialConfirm}
                onClick={onOpenConfirmModal}
                style={{
                  backgroundColor: canOpenOfficialConfirm ? '#15803D' : undefined,
                  borderColor: canOpenOfficialConfirm ? '#15803D' : undefined,
                  fontWeight: 600,
                  whiteSpace: 'normal',
                  height: 'auto',
                  minHeight: 38,
                  paddingBlock: 6,
                }}
              >
                Xác nhận kết chuyển chính thức
              </Button>
            </div>
          </Space>
        )}
      </Space>
    </Card>
  );
};
