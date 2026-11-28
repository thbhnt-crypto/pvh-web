import React, { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Empty,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircle2, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type { SchoolFeeAccess } from './access';
import {
  EXEMPTION_APPROVAL_STATUS_COLORS,
  FEE_CATEGORY_COLORS,
  FEE_CATEGORY_LABELS,
  FEE_EXEMPTION_DEFAULT_PERCENT,
  FEE_EXEMPTION_TYPE_LABELS,
  FEE_TERM_SCOPE_LABELS,
  formatDateVn,
  formatExemptionApprovalStatus,
  formatExemptionType,
  formatFeeCategory,
  formatFeeTermScope,
  formatVnd,
} from './labels';
import type {
  ApproveExemptionPayload,
  AssignStudentExemptionPayload,
  FeeCatalogItemDto,
  FeeCategory,
  FeeExemptionPolicyDto,
  FeeExemptionType,
  FeeTermScope,
  StudentFeeExemptionDto,
  UpsertFeeCatalogItemPayload,
} from './types';

export interface FeeCatalogAndExemptionPanelProps {
  academicYearId: number;
  catalogItems: FeeCatalogItemDto[];
  policies: FeeExemptionPolicyDto[];
  studentExemptions: StudentFeeExemptionDto[];
  studentOptions: Array<{ value: number; label: string }>;
  loading: boolean;
  access: SchoolFeeAccess;
  onSaveCatalog: (payload: UpsertFeeCatalogItemPayload, editingId?: number) => Promise<void>;
  onDeleteCatalog?: (id: number) => Promise<void>;
  onAssignExemption: (payload: AssignStudentExemptionPayload) => Promise<void>;
  onApproveExemption?: (id: number, payload: ApproveExemptionPayload) => Promise<void>;
  onApprovePolicy?: (id: number, payload: ApproveExemptionPayload) => Promise<void>;
}

export const FeeCatalogAndExemptionPanel: React.FC<FeeCatalogAndExemptionPanelProps> = ({
  academicYearId,
  catalogItems,
  policies,
  studentExemptions,
  studentOptions,
  loading,
  access,
  onSaveCatalog,
  onDeleteCatalog,
  onAssignExemption,
  onApproveExemption,
  onApprovePolicy,
}) => {
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FeeCatalogItemDto | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FeeCategory>('COMPULSORY');
  const [unitAmount, setUnitAmount] = useState<number>(680000);
  const [termScope, setTermScope] = useState<FeeTermScope>('HK1');
  const [dueDate, setDueDate] = useState('2026-10-31');
  const [allowExemption, setAllowExemption] = useState(true);
  const [legalBasis, setLegalBasis] = useState(
    'Nghị định 238/2025/NĐ-CP & Nghị quyết HĐND TP.HCM (mức minh họa)'
  );
  const [catalogSubmitting, setCatalogSubmitting] = useState(false);
  const [catalogFormError, setCatalogFormError] = useState<string | null>(null);

  const [exModalOpen, setExModalOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<number | undefined>();
  const [selectedExType, setSelectedExType] = useState<FeeExemptionType>('NEAR_POOR_70');
  const [discountPercent, setDiscountPercent] = useState<number>(70);
  const [evidenceNote, setEvidenceNote] = useState('');
  const [exSubmitting, setExSubmitting] = useState(false);
  const [exFormError, setExFormError] = useState<string | null>(null);

  // Bỏ cảnh báo nếu chưa dùng DatePicker trực tiếp (dùng input type="date" thân thiện cho cả desktop, di động & kiểm thử)
  void DatePicker;

  const openCreateCatalog = () => {
    setEditingItem(null);
    setCode('');
    setName('');
    setCategory('COMPULSORY');
    setUnitAmount(680000);
    setTermScope('HK1');
    setDueDate('2026-10-31');
    setAllowExemption(true);
    setLegalBasis('Quy định học phí / thu hộ hiện hành của TP.HCM (số liệu minh họa)');
    setCatalogFormError(null);
    setCatalogModalOpen(true);
  };

  const openEditCatalog = (item: FeeCatalogItemDto) => {
    setEditingItem(item);
    setCode(item.code);
    setName(item.name);
    setCategory(item.category);
    setUnitAmount(item.unitAmount);
    setTermScope(item.termScope);
    setDueDate(item.dueDate || '2026-10-31');
    setAllowExemption(item.allowExemption);
    setLegalBasis(item.legalBasis ?? '');
    setCatalogFormError(null);
    setCatalogModalOpen(true);
  };

  const handleSaveCatalogClick = async () => {
    if (!code.trim() || !name.trim()) {
      setCatalogFormError('Vui lòng nhập đầy đủ mã khoản thu và tên khoản thu.');
      return;
    }
    if (!Number.isFinite(unitAmount) || unitAmount < 0) {
      setCatalogFormError('Đơn giá minh họa không được âm.');
      return;
    }
    setCatalogFormError(null);
    setCatalogSubmitting(true);
    try {
      await onSaveCatalog(
        {
          academicYearId,
          code: code.trim().toUpperCase(),
          name: name.trim(),
          category,
          unitAmount: Math.round(unitAmount),
          termScope,
          dueDate: dueDate || '2026-10-31',
          allowExemption,
          legalBasis: legalBasis.trim() || null,
          isActive: true,
          version: editingItem?.version,
        },
        editingItem?.id
      );
      setCatalogModalOpen(false);
    } catch (err) {
      setCatalogFormError(
        err instanceof Error ? err.message : 'Không thể lưu danh mục khoản thu.'
      );
    } finally {
      setCatalogSubmitting(false);
    }
  };

  const handleAssignExemptionClick = async () => {
    if (!selectedStudentId) {
      setExFormError('Vui lòng chọn học sinh cần gán đối tượng miễn/giảm.');
      return;
    }
    if (!evidenceNote.trim()) {
      setExFormError('Vui lòng ghi số hiệu giấy xác nhận / hồ sơ minh chứng miễn giảm.');
      return;
    }
    setExFormError(null);
    setExSubmitting(true);
    try {
      const matchedPolicy = policies.find((p) => p.exemptionType === selectedExType);
      await onAssignExemption({
        academicYearId,
        studentId: selectedStudentId,
        policyId: matchedPolicy?.id ?? null,
        exemptionType: selectedExType,
        discountPercent: Math.min(100, Math.max(0, Math.round(discountPercent))),
        evidenceNote: evidenceNote.trim(),
      });
      setExModalOpen(false);
      setEvidenceNote('');
    } catch (err) {
      setExFormError(
        err instanceof Error ? err.message : 'Không thể gán chế độ miễn/giảm cho học sinh.'
      );
    } finally {
      setExSubmitting(false);
    }
  };

  const catalogColumns: ColumnsType<FeeCatalogItemDto> = [
    {
      title: 'Mã khoản',
      dataIndex: 'code',
      key: 'code',
      width: 135,
      render: (c: string) => <code>{c}</code>,
    },
    {
      title: 'Tên khoản thu & Căn cứ minh họa',
      dataIndex: 'name',
      key: 'name',
      width: 280,
      render: (n: string, row) => (
        <div>
          <strong>{n}</strong>
          {row.legalBasis && (
            <div style={{ fontSize: 12, color: '#64748B' }}>{row.legalBasis}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Phân loại',
      dataIndex: 'category',
      key: 'category',
      width: 155,
      render: (cat: FeeCategory) => (
        <Tag color={FEE_CATEGORY_COLORS[cat]} style={{ margin: 0 }}>
          {formatFeeCategory(cat)}
        </Tag>
      ),
    },
    {
      title: 'Đơn giá minh họa',
      dataIndex: 'unitAmount',
      key: 'unitAmount',
      width: 140,
      align: 'right',
      render: (v: number) => <strong>{formatVnd(v)}</strong>,
    },
    {
      title: 'Kỳ áp dụng',
      dataIndex: 'termScope',
      key: 'termScope',
      width: 115,
      render: (s: FeeTermScope) => formatFeeTermScope(s),
    },
    {
      title: 'Xét miễn giảm',
      dataIndex: 'allowExemption',
      key: 'allowExemption',
      width: 125,
      align: 'center',
      render: (allow: boolean) =>
        allow ? <Tag color="green">Có áp dụng</Tag> : <Tag>Thu đủ định mức</Tag>,
    },
    {
      title: 'Hạn nộp',
      dataIndex: 'dueDate',
      key: 'dueDate',
      width: 110,
      render: (d: string) => formatDateVn(d),
    },
    ...(access.canManageCatalog
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 140,
            render: (_: unknown, row: FeeCatalogItemDto) => (
              <Space size={6}>
                <Button size="small" onClick={() => openEditCatalog(row)}>
                  Sửa
                </Button>
                {onDeleteCatalog && (
                  <Popconfirm
                    title={`Xóa khoản thu "${row.name}"?`}
                    onConfirm={() => void onDeleteCatalog(row.id)}
                  >
                    <Button size="small" danger icon={<Trash2 size={13} />} aria-label={`Xóa ${row.code}`} />
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]
      : []),
  ];

  const exemptionColumns: ColumnsType<StudentFeeExemptionDto> = [
    {
      title: 'Mã HS',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 120,
      render: (c: string) => <code>{c}</code>,
    },
    {
      title: 'Họ và tên học sinh',
      dataIndex: 'studentName',
      key: 'studentName',
      width: 190,
      render: (n: string) => <strong>{n}</strong>,
    },
    {
      title: 'Lớp',
      dataIndex: 'className',
      key: 'className',
      width: 80,
    },
    {
      title: 'Đối tượng chính sách miễn/giảm',
      dataIndex: 'exemptionType',
      key: 'exemptionType',
      width: 230,
      render: (t: FeeExemptionType, row) => (
        <span>{row.policyName || formatExemptionType(t)}</span>
      ),
    },
    {
      title: 'Mức giảm',
      dataIndex: 'discountPercent',
      key: 'discountPercent',
      width: 95,
      align: 'center',
      render: (pct: number) => <Tag color="purple">-{pct}%</Tag>,
    },
    {
      title: 'Hồ sơ minh chứng nội bộ',
      dataIndex: 'evidenceNote',
      key: 'evidenceNote',
      width: 220,
    },
    {
      title: 'Trạng thái duyệt',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (st: StudentFeeExemptionDto['status']) => (
        <Tag color={EXEMPTION_APPROVAL_STATUS_COLORS[st]} style={{ margin: 0 }}>
          {formatExemptionApprovalStatus(st)}
        </Tag>
      ),
    },
    ...(access.canApproveExemptionPolicy && onApproveExemption
      ? [
          {
            title: 'BGH phê duyệt',
            key: 'bghAction',
            width: 170,
            render: (_: unknown, row: StudentFeeExemptionDto) =>
              row.status === 'PENDING' ? (
                <Space size={6}>
                  <Button
                    size="small"
                    type="primary"
                    icon={<CheckCircle2 size={13} />}
                    onClick={() =>
                      void onApproveExemption(row.id, {
                        action: 'APPROVE',
                        version: row.version,
                      })
                    }
                  >
                    Duyệt
                  </Button>
                  <Button
                    size="small"
                    danger
                    onClick={() =>
                      void onApproveExemption(row.id, {
                        action: 'REJECT',
                        version: row.version,
                      })
                    }
                  >
                    Từ chối
                  </Button>
                </Space>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {row.approvedByName ? `Đã xử lý (${row.approvedByName})` : 'Đã áp dụng'}
                </Typography.Text>
              ),
          },
        ]
      : []),
  ];

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Card
        style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}
        title={
          <span style={{ fontWeight: 700, color: '#173B5B' }}>
            Danh mục khoản thu năm học (Số liệu định mức minh họa)
          </span>
        }
        extra={
          access.canManageCatalog && (
            <Button type="primary" icon={<Plus size={15} />} onClick={openCreateCatalog}>
              Thêm khoản thu
            </Button>
          )
        }
      >
        {catalogItems.length === 0 && !loading ? (
          <Empty description="Chưa cấu hình danh mục khoản thu cho năm học này." />
        ) : (
          <Table<FeeCatalogItemDto>
            rowKey="id"
            size="small"
            bordered
            loading={loading}
            pagination={false}
            scroll={{ x: 960 }}
            columns={catalogColumns}
            dataSource={catalogItems}
          />
        )}
      </Card>

      <Card
        style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}
        title={
          <Space>
            <ShieldCheck size={18} color="#173B5B" />
            <span style={{ fontWeight: 700, color: '#173B5B' }}>
              Chính sách & Hồ sơ học sinh thuộc diện miễn/giảm (Hộ nghèo, Cận nghèo, Chính sách...)
            </span>
          </Space>
        }
        extra={
          access.canAssignExemption && (
            <Button
              icon={<Plus size={15} />}
              onClick={() => {
                setExFormError(null);
                setExModalOpen(true);
              }}
            >
              Gán miễn giảm cho HS
            </Button>
          )
        }
      >
        {policies.length > 0 && (
          <div style={{ marginBottom: 14, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {policies.map((p) => (
              <Tag
                key={p.id}
                color={p.status === 'APPROVED' ? 'blue' : 'gold'}
                style={{ padding: '4px 8px', fontSize: 12 }}
              >
                <strong>{p.name}</strong> (-{p.discountPercent}%) ·{' '}
                {formatExemptionApprovalStatus(p.status)}
                {access.canApproveExemptionPolicy && onApprovePolicy && p.status === 'PENDING' && (
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: '0 0 0 6px', height: 'auto' }}
                    onClick={() => void onApprovePolicy(p.id, { action: 'APPROVE' })}
                  >
                    Phê duyệt chính sách
                  </Button>
                )}
              </Tag>
            ))}
          </div>
        )}

        {studentExemptions.length === 0 && !loading ? (
          <Empty description="Chưa có hồ sơ miễn giảm nào được lập trong năm học này." />
        ) : (
          <Table<StudentFeeExemptionDto>
            rowKey="id"
            size="small"
            bordered
            loading={loading}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
            scroll={{ x: 980 }}
            columns={exemptionColumns}
            dataSource={studentExemptions}
          />
        )}
      </Card>

      {/* Modal thêm/sửa danh mục khoản thu */}
      <Modal
        open={catalogModalOpen}
        title={editingItem ? `Cập nhật khoản thu ${editingItem.code}` : 'Thêm khoản thu năm học mới'}
        onCancel={() => setCatalogModalOpen(false)}
        onOk={() => void handleSaveCatalogClick()}
        okText="Lưu khoản thu"
        cancelText="Đóng"
        confirmLoading={catalogSubmitting}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {catalogFormError && <Alert type="error" showIcon message={catalogFormError} />}
          <div>
            <Typography.Text strong>Mã khoản thu</Typography.Text>
            <Input
              aria-label="Mã khoản thu"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Ví dụ: KTHU-BHYT-2026"
            />
          </div>
          <div>
            <Typography.Text strong>Tên khoản thu</Typography.Text>
            <Input
              aria-label="Tên khoản thu"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Bảo hiểm y tế học sinh năm 2026–2027"
            />
          </div>
          <div>
            <Typography.Text strong>Loại khoản thu</Typography.Text>
            <Select
              aria-label="Loại khoản thu"
              style={{ width: '100%' }}
              value={category}
              onChange={(v) => setCategory(v as FeeCategory)}
              options={[
                { value: 'TUITION', label: FEE_CATEGORY_LABELS.TUITION },
                { value: 'INSURANCE', label: FEE_CATEGORY_LABELS.INSURANCE },
                { value: 'SHARED_SERVICE', label: FEE_CATEGORY_LABELS.SHARED_SERVICE },
                { value: 'VOLUNTARY', label: FEE_CATEGORY_LABELS.VOLUNTARY },
              ]}
            />
          </div>
          <div>
            <Typography.Text strong>Đơn giá VNĐ (số liệu minh họa)</Typography.Text>
            <InputNumber
              aria-label="Đơn giá VNĐ"
              style={{ width: '100%' }}
              min={0}
              step={10000}
              value={unitAmount}
              onChange={(v) => setUnitAmount(typeof v === 'number' ? v : 0)}
            />
          </div>
          <div>
            <Typography.Text strong>Kỳ áp dụng</Typography.Text>
            <Select
              aria-label="Kỳ áp dụng khoản thu"
              style={{ width: '100%' }}
              value={termScope}
              onChange={(v) => setTermScope(v as FeeTermScope)}
              options={[
                { value: 'HK1', label: FEE_TERM_SCOPE_LABELS.HK1 },
                { value: 'HK2', label: FEE_TERM_SCOPE_LABELS.HK2 },
                { value: 'FULL_YEAR', label: FEE_TERM_SCOPE_LABELS.FULL_YEAR },
              ]}
            />
          </div>
          <div>
            <Typography.Text strong>Hạn nộp</Typography.Text>
            <Input
              aria-label="Hạn nộp khoản thu"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <div>
            <Typography.Text strong>Căn cứ quy định (minh họa)</Typography.Text>
            <Input
              aria-label="Căn cứ quy định"
              value={legalBasis}
              onChange={(e) => setLegalBasis(e.target.value)}
            />
          </div>
          <Checkbox
            checked={allowExemption}
            onChange={(e) => setAllowExemption(e.target.checked)}
          >
            Áp dụng chế độ miễn/giảm chính sách cho khoản thu này
          </Checkbox>
        </Space>
      </Modal>

      {/* Modal gán miễn giảm cho học sinh */}
      <Modal
        open={exModalOpen}
        title="Gán đối tượng miễn/giảm khoản thu cho học sinh"
        onCancel={() => setExModalOpen(false)}
        onOk={() => void handleAssignExemptionClick()}
        okText="Lưu hồ sơ miễn giảm"
        cancelText="Đóng"
        confirmLoading={exSubmitting}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {exFormError && <Alert type="error" showIcon message={exFormError} />}
          <div>
            <Typography.Text strong>Chọn học sinh</Typography.Text>
            <Select
              aria-label="Chọn học sinh gán miễn giảm"
              showSearch
              optionFilterProp="label"
              style={{ width: '100%' }}
              value={selectedStudentId}
              onChange={(v) => setSelectedStudentId(v)}
              options={studentOptions}
              placeholder="Tìm theo mã HS hoặc họ tên..."
            />
          </div>
          <div>
            <Typography.Text strong>Đối tượng miễn/giảm</Typography.Text>
            <Select
              aria-label="Đối tượng miễn giảm"
              style={{ width: '100%' }}
              value={selectedExType}
              onChange={(v) => {
                const nextType = v as FeeExemptionType;
                setSelectedExType(nextType);
                setDiscountPercent(FEE_EXEMPTION_DEFAULT_PERCENT[nextType] ?? 50);
              }}
              options={Object.entries(FEE_EXEMPTION_TYPE_LABELS).map(([val, label]) => ({
                value: val,
                label,
              }))}
            />
          </div>
          <div>
            <Typography.Text strong>Tỷ lệ miễn giảm (%)</Typography.Text>
            <InputNumber
              aria-label="Tỷ lệ miễn giảm phần trăm"
              style={{ width: '100%' }}
              min={1}
              max={100}
              value={discountPercent}
              onChange={(v) => setDiscountPercent(typeof v === 'number' ? v : 0)}
            />
          </div>
          <div>
            <Typography.Text strong>Hồ sơ / Giấy xác nhận minh chứng</Typography.Text>
            <Input.TextArea
              aria-label="Hồ sơ giấy xác nhận miễn giảm"
              rows={2}
              value={evidenceNote}
              onChange={(e) => setEvidenceNote(e.target.value)}
              placeholder="Ví dụ: Giấy chứng nhận hộ cận nghèo số 142/GCN-UBND xã Bà Điểm (dữ liệu mô phỏng)"
            />
          </div>
        </Space>
      </Modal>
    </Space>
  );
};
