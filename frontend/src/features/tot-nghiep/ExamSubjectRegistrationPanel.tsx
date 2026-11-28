import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCheck, Download, Edit3, FileCheck2, Search, ShieldCheck } from 'lucide-react';
import type { GraduationAccess } from './access';
import { totNghiepApi } from './api';
import {
  INCENTIVE_POINT_OPTIONS,
  PRIORITY_POINT_OPTIONS,
  getCandidateStatusColor,
  getCandidateStatusLabel,
  getGraduationSubjectLabel,
  sanitizeGraduationError,
  validateElectiveSelection,
} from './labels';
import type { GraduationCandidateDto, GraduationExamDto } from './types';

export interface ExamSubjectRegistrationPanelProps {
  exam: GraduationExamDto;
  candidates: GraduationCandidateDto[];
  loading: boolean;
  access: GraduationAccess;
  onRefresh: () => void;
}

export const ExamSubjectRegistrationPanel: React.FC<ExamSubjectRegistrationPanelProps> = ({
  exam,
  candidates,
  loading,
  access,
  onRefresh,
}) => {
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modal hỗ trợ chọn môn tự chọn
  const [regTarget, setRegTarget] = useState<GraduationCandidateDto | null>(null);
  const [elective1, setElective1] = useState<string | undefined>(undefined);
  const [elective2, setElective2] = useState<string | undefined>(undefined);

  // Modal xác nhận hồ sơ (POST /verify)
  const [verifyTarget, setVerifyTarget] = useState<GraduationCandidateDto | null>(null);
  const [docApp, setDocApp] = useState(true);
  const [docPhoto, setDocPhoto] = useState(true);
  const [docId, setDocId] = useState(true);
  const [docAwards, setDocAwards] = useState(false);
  const [priorityPoints, setPriorityPoints] = useState<number>(0);
  const [incentivePoints, setIncentivePoints] = useState<number>(0);

  const registerMutation = useMutation({
    mutationFn: () => {
      if (!regTarget) throw new Error('Chưa chọn thí sinh.');
      const err = validateElectiveSelection(elective1, elective2, regTarget.selectableSubjects);
      if (err) throw new Error(err);
      return totNghiepApi.registerElectives(exam.id, regTarget.studentId, {
        version: regTarget.version,
        electiveSubjects: [elective1!, elective2!],
      });
    },
    onSuccess: (updated) => {
      setActionError(null);
      setRegTarget(null);
      void message.success(`Đã cập nhật 02 môn tự chọn cho ${updated.fullName}.`);
      onRefresh();
    },
    onError: (err) => {
      setActionError(sanitizeGraduationError(err, 'Không thể lưu đăng ký môn tự chọn.'));
    },
  });

  const verifyMutation = useMutation({
    mutationFn: () => {
      if (!verifyTarget) throw new Error('Chưa chọn hồ sơ xác nhận.');
      if ((priorityPoints > 0 || incentivePoints > 0) && !docAwards) {
        throw new Error('Khi cộng điểm ưu tiên hoặc khuyến khích cần tích xác nhận đã đối chiếu minh chứng.');
      }
      return totNghiepApi.verifyCandidate(exam.id, verifyTarget.studentId, {
        version: verifyTarget.version,
        documents: {
          application: docApp,
          photo: docPhoto,
          identity: docId,
          awardsEvidence: docAwards,
        },
        priorityPoints,
        incentivePoints,
      });
    },
    onSuccess: (updated) => {
      setActionError(null);
      setVerifyTarget(null);
      void message.success(`Đã xác nhận hồ sơ dự thi cho ${updated.fullName}.`);
      onRefresh();
    },
    onError: (err) => {
      setActionError(sanitizeGraduationError(err, 'Không thể xác nhận hồ sơ thí sinh.'));
    },
  });

  const handleExportXlsx = async () => {
    setExporting(true);
    setActionError(null);
    try {
      const res = await totNghiepApi.exportRegistrationsXlsx(exam.id, exam.examDate.slice(0, 4));
      void message.success(`Đã xuất tệp Excel đối chiếu nộp Sở: ${res.filename}`);
    } catch (err) {
      setActionError(sanitizeGraduationError(err, 'Không thể xuất tệp danh sách dự thi (.xlsx).'));
    } finally {
      setExporting(false);
    }
  };

  const stats = useMemo(() => {
    const notReg = candidates.filter((c) => c.status === 'NOT_REGISTERED').length;
    const regOnly = candidates.filter((c) => c.status === 'REGISTERED').length;
    const verifiedOrBeyond = candidates.filter((c) =>
      ['VERIFIED', 'RESULT_RECORDED', 'DECIDED'].includes(c.status)
    ).length;
    return { total: candidates.length, notReg, regOnly, verifiedOrBeyond };
  }, [candidates]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return candidates.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.studentCode.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q)
      );
    });
  }, [candidates, searchText, statusFilter]);

  const openRegModal = (row: GraduationCandidateDto) => {
    setRegTarget(row);
    setElective1(row.electiveSubjects[0] ?? undefined);
    setElective2(row.electiveSubjects[1] ?? undefined);
    setActionError(null);
  };

  const openVerifyModal = (row: GraduationCandidateDto) => {
    setVerifyTarget(row);
    setDocApp(row.documents.application || true);
    setDocPhoto(row.documents.photo || true);
    setDocId(row.documents.identity || true);
    setDocAwards(row.documents.awardsEvidence);
    setPriorityPoints(row.priorityPoints ?? 0);
    setIncentivePoints(row.incentivePoints ?? 0);
    setActionError(null);
  };

  const columns: ColumnsType<GraduationCandidateDto> = [
    {
      title: 'Mã HS',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 118,
      render: (code: string) => <code>{code}</code>,
    },
    {
      title: 'Họ và tên & Lớp',
      key: 'student',
      width: 190,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>{r.fullName}</div>
          <Tag color="geekblue" style={{ marginTop: 2 }}>
            {r.className}
          </Tag>
        </div>
      ),
    },
    {
      title: '02 Môn bắt buộc',
      key: 'required',
      width: 150,
      render: (_, r) => (
        <Space size={4} wrap>
          {(r.requiredSubjects.length > 0 ? r.requiredSubjects : ['TOAN', 'VAN']).map((code) => (
            <Tag key={code} color="blue" style={{ margin: 0 }}>
              {getGraduationSubjectLabel(code)}
            </Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '02 Môn tự chọn',
      key: 'electives',
      width: 240,
      render: (_, r) =>
        r.electiveSubjects.length === 2 ? (
          <Space size={4} wrap>
            <Tag color="purple" style={{ margin: 0 }}>
              {getGraduationSubjectLabel(r.electiveSubjects[0])}
            </Tag>
            <Tag color="purple" style={{ margin: 0 }}>
              {getGraduationSubjectLabel(r.electiveSubjects[1])}
            </Tag>
          </Space>
        ) : (
          <Typography.Text type="secondary">Chưa chọn đủ 02 môn</Typography.Text>
        ),
    },
    {
      title: 'Trạng thái hồ sơ',
      key: 'status',
      width: 170,
      render: (_, r) => (
        <Tag color={getCandidateStatusColor(r.status)} style={{ margin: 0 }}>
          {getCandidateStatusLabel(r.status, r.statusLabel)}
        </Tag>
      ),
    },
    {
      title: 'Điều kiện học vụ',
      key: 'eligibility',
      width: 175,
      render: (_, r) =>
        r.eligibility.eligible ? (
          <Tag color="success" style={{ margin: 0 }}>
            Đủ điều kiện học vụ
          </Tag>
        ) : r.eligibility.pending ? (
          <Tag color="processing" style={{ margin: 0 }}>
            Chờ khóa tổng kết
          </Tag>
        ) : (
          <Tag color="error" style={{ margin: 0 }}>
            Chưa đủ điều kiện
          </Tag>
        ),
    },
    ...(access.canVerifyDocuments
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 220,
            align: 'center' as const,
            render: (_: unknown, r: GraduationCandidateDto) => (
              <Space size={6} wrap>
                {exam.status === 'REGISTRATION' &&
                  (r.status === 'NOT_REGISTERED' || r.status === 'REGISTERED') && (
                    <Button
                      size="small"
                      icon={<Edit3 size={13} />}
                      onClick={() => openRegModal(r)}
                    >
                      Chọn môn
                    </Button>
                  )}
                {(r.status === 'REGISTERED' || r.status === 'VERIFIED') &&
                  exam.status !== 'FINALIZED' && (
                    <Button
                      type="primary"
                      size="small"
                      icon={<ShieldCheck size={13} />}
                      onClick={() => openVerifyModal(r)}
                    >
                      Xác nhận hồ sơ
                    </Button>
                  )}
              </Space>
            ),
          },
        ]
      : []),
  ];

  const liveRegError = useMemo(() => {
    if (!regTarget || (!elective1 && !elective2)) return null;
    return validateElectiveSelection(elective1, elective2, regTarget.selectableSubjects);
  }, [regTarget, elective1, elective2]);

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Alert
        type="info"
        showIcon
        message="Đăng ký môn dự thi & Xác nhận hồ sơ nộp Sở GD&ĐT (Điều 3, 19, 20 Quy chế thi TN THPT)"
        description="Thí sinh chọn 02 môn tự chọn khác nhau thuộc tổ hợp học ở lớp 12 (tối đa 01 Ngoại ngữ trong danh mục 7 ngôn ngữ). Tệp Excel nộp Sở chỉ xuất các hồ sơ đã xác nhận và đủ điều kiện học vụ."
      />

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Tổng thí sinh lớp 12" value={stats.total} suffix="HS" />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đã đăng ký (chờ xác nhận)"
              value={stats.regOnly}
              valueStyle={{ color: '#0284C7' }}
              prefix={<FileCheck2 size={16} />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đã xác nhận hồ sơ trở lên"
              value={stats.verifiedOrBeyond}
              valueStyle={{ color: '#15803D' }}
              prefix={<CheckCheck size={16} />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Chưa đăng ký môn thi"
              value={stats.notReg}
              valueStyle={{ color: '#D97706' }}
            />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <Space wrap style={{ maxWidth: '100%' }}>
            <Input
              aria-label="Tìm phiếu đăng ký dự thi"
              placeholder="Tìm mã HS, họ tên, lớp..."
              prefix={<Search size={15} />}
              allowClear
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 240, maxWidth: '100%' }}
            />
            <Select
              aria-label="Lọc trạng thái phiếu đăng ký"
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 225, maxWidth: '100%' }}
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái hồ sơ' },
                { value: 'NOT_REGISTERED', label: 'Chưa đăng ký' },
                { value: 'REGISTERED', label: 'Đã đăng ký' },
                { value: 'VERIFIED', label: 'Đã xác nhận hồ sơ' },
                { value: 'RESULT_RECORDED', label: 'Đã nhập điểm thi' },
                { value: 'DECIDED', label: 'Đã có quyết định' },
              ]}
            />
          </Space>

          {access.canExportXlsx && (
            <Button
              data-testid="export-graduation-xlsx-btn"
              type="primary"
              icon={<Download size={15} />}
              loading={exporting}
              onClick={() => void handleExportXlsx()}
            >
              Xuất danh sách dự thi nộp Sở (Excel)
            </Button>
          )}
        </div>

        <Table<GraduationCandidateDto>
          rowKey="studentId"
          size="small"
          bordered
          loading={loading}
          scroll={{ x: 1080 }}
          pagination={{ pageSize: 15, showSizeChanger: false }}
          columns={columns}
          dataSource={filteredRows}
          locale={{ emptyText: 'Chưa có phiếu đăng ký dự thi phù hợp.' }}
        />
      </Card>

      <Modal
        open={Boolean(regTarget)}
        title={
          regTarget
            ? `Hỗ trợ đăng ký 02 môn tự chọn — ${regTarget.fullName} (${regTarget.className})`
            : 'Đăng ký 02 môn tự chọn'
        }
        okText="Lưu 02 môn tự chọn"
        cancelText="Hủy"
        confirmLoading={registerMutation.isPending}
        onCancel={() => setRegTarget(null)}
        onOk={() => registerMutation.mutate()}
        destroyOnHidden
      >
        {liveRegError && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Lựa chọn môn chưa hợp lệ"
            description={liveRegError}
          />
        )}
        {regTarget && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <div>
              <Typography.Text strong>Môn tự chọn 1</Typography.Text>
              <Select
                aria-label="Hỗ trợ chọn môn tự chọn 1"
                style={{ width: '100%', marginTop: 6 }}
                value={elective1}
                onChange={setElective1}
                options={regTarget.selectableSubjects.map((s) => ({
                  value: s.code,
                  label: s.label,
                }))}
              />
            </div>
            <div>
              <Typography.Text strong>Môn tự chọn 2</Typography.Text>
              <Select
                aria-label="Hỗ trợ chọn môn tự chọn 2"
                style={{ width: '100%', marginTop: 6 }}
                value={elective2}
                onChange={setElective2}
                options={regTarget.selectableSubjects.map((s) => ({
                  value: s.code,
                  label: s.label,
                }))}
              />
            </div>
          </Space>
        )}
      </Modal>

      <Modal
        open={Boolean(verifyTarget)}
        title={
          verifyTarget
            ? `Xác nhận hồ sơ dự thi — ${verifyTarget.fullName} (${verifyTarget.studentCode})`
            : 'Xác nhận hồ sơ dự thi'
        }
        okText="Xác nhận hồ sơ"
        cancelText="Hủy"
        confirmLoading={verifyMutation.isPending}
        onCancel={() => setVerifyTarget(null)}
        onOk={() => verifyMutation.mutate()}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Checkbox checked={docApp} onChange={(e) => setDocApp(e.target.checked)}>
            Đã nộp Phiếu đăng ký dự thi hợp lệ
          </Checkbox>
          <Checkbox checked={docPhoto} onChange={(e) => setDocPhoto(e.target.checked)}>
            Đã đối chiếu ảnh chân dung đúng quy chuẩn
          </Checkbox>
          <Checkbox checked={docId} onChange={(e) => setDocId(e.target.checked)}>
            Đã đối chiếu thông tin định danh cá nhân (CCCD/ĐDCN)
          </Checkbox>
          <Checkbox checked={docAwards} onChange={(e) => setDocAwards(e.target.checked)}>
            Đã đối chiếu minh chứng điểm ưu tiên / điểm khuyến khích (nếu có)
          </Checkbox>
          <div>
            <Typography.Text strong>Điểm ưu tiên</Typography.Text>
            <Select
              aria-label="Điểm ưu tiên xác nhận"
              style={{ width: '100%', marginTop: 6 }}
              value={priorityPoints}
              onChange={setPriorityPoints}
              options={PRIORITY_POINT_OPTIONS}
            />
          </div>
          <div>
            <Typography.Text strong>Điểm khuyến khích</Typography.Text>
            <Select
              aria-label="Điểm khuyến khích xác nhận"
              style={{ width: '100%', marginTop: 6 }}
              value={incentivePoints}
              onChange={setIncentivePoints}
              options={INCENTIVE_POINT_OPTIONS}
            />
          </div>
        </Space>
      </Modal>
    </Space>
  );
};
