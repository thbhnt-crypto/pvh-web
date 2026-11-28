import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Input,
  Modal,
  Progress,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowRight, Edit3, LockKeyhole, Search, Sparkles } from 'lucide-react';
import { admissionApi } from './api';
import {
  SPECIALIZATION_OPTIONS,
  formatCombinationName,
  formatDateTimeVi,
  formatScore,
  formatSpecialization,
} from './labels';
import type {
  AdmissionApplication,
  AdmissionCampaign,
  AdmissionCampaignOffer,
  UpdateApplicationChoicesPayload,
  UpdatePlacementConstraintsPayload,
} from './types';

export interface SubjectCombinationSurveyPanelProps {
  campaign: AdmissionCampaign;
  canManageSurvey: boolean;
  onCampaignChanged: () => void;
  onGoToPlacement?: () => void;
}

export const SubjectCombinationSurveyPanel: React.FC<SubjectCombinationSurveyPanelProps> = ({
  campaign,
  canManageSurvey,
  onCampaignChanged,
  onGoToPlacement,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [searchText, setSearchText] = useState('');
  const [combinationFilter, setCombinationFilter] = useState('');

  const [editingStudent, setEditingStudent] = useState<AdmissionApplication | null>(null);
  const [firstChoice, setFirstChoice] = useState('');
  const [secondChoice, setSecondChoice] = useState('');
  const [specializationCode, setSpecializationCode] = useState('');
  const [surveyError, setSurveyError] = useState<string | null>(null);

  const [constraintStudent, setConstraintStudent] = useState<AdmissionApplication | null>(null);
  const [fixedClassName, setFixedClassName] = useState('');
  const [togetherGroup, setTogetherGroup] = useState('');
  const [constraintNotes, setConstraintNotes] = useState('');
  const [constraintError, setConstraintError] = useState<string | null>(null);

  const applicationsQuery = useQuery({
    queryKey: ['admission-survey-applications', campaign.id, searchText],
    queryFn: () =>
      admissionApi.listApplications(campaign.id, {
        status: 'DA_NHAP_HOC',
        q: searchText,
      }),
  });

  const updateChoicesMutation = useMutation({
    mutationFn: ({
      applicationId,
      payload,
    }: {
      applicationId: number;
      payload: UpdateApplicationChoicesPayload;
    }) => admissionApi.updateApplicationChoices(campaign.id, applicationId, payload),
    onSuccess: (updated) => {
      void message.success(`Đã lưu nguyện vọng tổ hợp cho học sinh ${updated.fullName}.`);
      setEditingStudent(null);
      void queryClient.invalidateQueries({
        queryKey: ['admission-survey-applications', campaign.id],
      });
      void queryClient.invalidateQueries({ queryKey: ['admission-applications', campaign.id] });
      onCampaignChanged();
    },
    onError: (err) => {
      setSurveyError(err instanceof Error ? err.message : 'Không thể cập nhật khảo sát tổ hợp.');
    },
  });

  const updateConstraintsMutation = useMutation({
    mutationFn: ({
      applicationId,
      payload,
    }: {
      applicationId: number;
      payload: UpdatePlacementConstraintsPayload;
    }) => admissionApi.updatePlacementConstraints(campaign.id, applicationId, payload),
    onSuccess: (updated) => {
      void message.success(`Đã lưu ràng buộc xếp lớp cho học sinh ${updated.fullName}.`);
      setConstraintStudent(null);
      void queryClient.invalidateQueries({
        queryKey: ['admission-survey-applications', campaign.id],
      });
      void queryClient.invalidateQueries({ queryKey: ['admission-applications', campaign.id] });
      onCampaignChanged();
    },
    onError: (err) => {
      setConstraintError(
        err instanceof Error ? err.message : 'Ràng buộc xếp lớp không hợp lệ hoặc xung đột chỉ tiêu.'
      );
    },
  });

  const openEditSurvey = (student: AdmissionApplication) => {
    setEditingStudent(student);
    setFirstChoice(student.firstChoice ?? campaign.offers[0]?.combinationCode ?? '');
    setSecondChoice(student.secondChoice ?? campaign.offers[1]?.combinationCode ?? '');
    setSpecializationCode(student.specializationCode ?? '');
    setSurveyError(null);
  };

  const openEditConstraints = (student: AdmissionApplication) => {
    setConstraintStudent(student);
    setFixedClassName(student.fixedClassName ?? '');
    setTogetherGroup(student.togetherGroup ?? '');
    setConstraintNotes(student.notes ?? '');
    setConstraintError(null);
  };

  const handleSaveSurvey = () => {
    if (!editingStudent) return;
    if (!firstChoice) {
      setSurveyError('Vui lòng chọn Tổ hợp ưu tiên 1.');
      return;
    }
    if (secondChoice && firstChoice === secondChoice) {
      setSurveyError('Tổ hợp ưu tiên 2 phải khác Tổ hợp ưu tiên 1.');
      return;
    }
    updateChoicesMutation.mutate({
      applicationId: editingStudent.id,
      payload: {
        firstChoice,
        secondChoice: secondChoice || null,
        specializationCode: specializationCode || null,
      },
    });
  };

  const handleSaveConstraints = () => {
    if (!constraintStudent) return;
    setConstraintError(null);
    updateConstraintsMutation.mutate({
      applicationId: constraintStudent.id,
      payload: {
        fixedClassName: fixedClassName.trim() || null,
        togetherGroup: togetherGroup.trim() || null,
        notes: constraintNotes.trim() || null,
      },
    });
  };

  const isCompleted = campaign.status === 'COMPLETED';
  const rawStudents = applicationsQuery.data ?? [];
  const students = combinationFilter
    ? rawStudents.filter(
        (s) =>
          s.assignedCombination === combinationFilter ||
          s.firstChoice === combinationFilter ||
          s.secondChoice === combinationFilter
      )
    : rawStudents;

  const offerColumns: ColumnsType<AdmissionCampaignOffer> = [
    {
      title: 'Mã & Tên tổ hợp môn tự chọn (CT GDPT 2018)',
      key: 'name',
      width: 290,
      render: (_, c) => (
        <div>
          <strong>
            {c.combinationCode} · {formatCombinationName(c.combinationCode, c.combinationName)}
          </strong>
          {c.subjects && c.subjects.length > 0 && (
            <div style={{ fontSize: 12, color: '#475569' }}>
              4 môn lựa chọn: {c.subjects.join(', ')}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Chỉ tiêu',
      dataIndex: 'quota',
      key: 'quota',
      width: 95,
      align: 'right',
      render: (q: number) => <strong>{q} HS</strong>,
    },
    {
      title: 'Đăng ký NV1',
      key: 'firstChoiceCount',
      width: 125,
      align: 'right',
      render: (_, row) => {
        const n =
          row.firstChoiceCount ??
          rawStudents.filter((s) => s.firstChoice === row.combinationCode).length;
        return (
          <Tag color={n > row.quota ? 'volcano' : 'blue'}>
            {n} HS {n > row.quota ? '(Vượt CT)' : ''}
          </Tag>
        );
      },
    },
    {
      title: 'Đăng ký NV2',
      key: 'secondChoiceCount',
      width: 110,
      align: 'right',
      render: (_, row) => {
        const n =
          row.secondChoiceCount ??
          rawStudents.filter((s) => s.secondChoice === row.combinationCode).length;
        return `${n} HS`;
      },
    },
    {
      title: 'Đã phân bổ',
      key: 'assignedCount',
      width: 155,
      render: (_, row) => {
        const assigned =
          row.assignedCount ??
          rawStudents.filter((s) => s.assignedCombination === row.combinationCode).length;
        const pct = row.quota > 0 ? Math.min(100, Math.round((assigned / row.quota) * 100)) : 0;
        return <Progress percent={pct} size="small" format={() => `${assigned}/${row.quota}`} />;
      },
    },
    {
      title: 'Chỉ tiêu còn lại',
      key: 'remainingQuota',
      width: 135,
      align: 'right',
      render: (_, row) => {
        const assigned =
          row.assignedCount ??
          rawStudents.filter((s) => s.assignedCombination === row.combinationCode).length;
        const rem =
          typeof row.remainingQuota === 'number'
            ? row.remainingQuota
            : Math.max(0, row.quota - assigned);
        return (
          <Tag color={rem > 0 ? 'success' : 'default'}>
            {rem > 0 ? `Còn ${rem} chỗ` : 'Đã đủ chỉ tiêu'}
          </Tag>
        );
      },
    },
  ];

  const studentColumns: ColumnsType<AdmissionApplication> = [
    {
      title: 'Mã hồ sơ',
      dataIndex: 'applicationCode',
      key: 'applicationCode',
      width: 130,
      render: (v: string) => <code>{v}</code>,
    },
    {
      title: 'Học sinh đã nhập học',
      dataIndex: 'fullName',
      key: 'fullName',
      width: 195,
      render: (name: string, r) => (
        <div>
          <strong>{name}</strong>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            Điểm XT: {formatScore(r.totalScore)} · {r.middleSchool}
          </div>
        </div>
      ),
    },
    {
      title: 'Tổ hợp ưu tiên 1 (NV1)',
      dataIndex: 'firstChoice',
      key: 'firstChoice',
      width: 185,
      render: (code: string | null | undefined) =>
        code ? <Tag color="geekblue">{code}</Tag> : <Tag>Chưa đăng ký</Tag>,
    },
    {
      title: 'Tổ hợp ưu tiên 2 (NV2)',
      dataIndex: 'secondChoice',
      key: 'secondChoice',
      width: 185,
      render: (code: string | null | undefined) => (code ? <Tag>{code}</Tag> : '—'),
    },
    {
      title: 'Tổ hợp được xếp',
      dataIndex: 'assignedCombination',
      key: 'assignedCombination',
      width: 195,
      render: (alloc: string | null | undefined, r) => {
        if (!alloc) return <Typography.Text type="secondary">Xét tại Bước 5</Typography.Text>;
        const isChoice2 = r.firstChoice && alloc !== r.firstChoice;
        return (
          <Space direction="vertical" size={2}>
            <Tag color={isChoice2 ? 'gold' : 'success'}>{alloc}</Tag>
            {isChoice2 && (
              <span style={{ fontSize: 11, color: '#B45309' }}>Xếp theo NV2 do NV1 đủ chỉ tiêu</span>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Chuyên đề & Ràng buộc xếp lớp',
      key: 'constraints',
      width: 220,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          {r.specializationCode && (
            <Tag color="purple">{formatSpecialization(r.specializationCode)}</Tag>
          )}
          {r.fixedClassName && <Tag color="cyan">Cố định lớp: {r.fixedClassName}</Tag>}
          {r.togetherGroup && <Tag color="blue">Nhóm cùng lớp: {r.togetherGroup}</Tag>}
          {!r.specializationCode && !r.fixedClassName && !r.togetherGroup && '—'}
        </Space>
      ),
    },
    {
      title: 'Cập nhật',
      key: 'action',
      width: 210,
      align: 'center',
      render: (_, r) =>
        canManageSurvey && !isCompleted ? (
          <Space size={4}>
            <Button size="small" icon={<Edit3 size={13} />} onClick={() => openEditSurvey(r)}>
              Chọn hộ
            </Button>
            <Button
              size="small"
              icon={<LockKeyhole size={13} />}
              onClick={() => openEditConstraints(r)}
            >
              Ràng buộc
            </Button>
          </Space>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        title="Bước 4 — Khảo sát chọn tổ hợp môn CT GDPT 2018 & Ràng buộc xếp lớp"
        extra={
          onGoToPlacement && (
            <Button type="primary" icon={<ArrowRight size={15} />} onClick={onGoToPlacement}>
              Sang Bước 5: Sinh phương án xếp lớp
            </Button>
          )
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          message={`Hạn khảo sát chọn tổ hợp: ${formatDateTimeVi(campaign.choiceDeadline)}`}
          description="Quy tắc xét tổ hợp mặc định (thông lệ cần trường xác nhận): điểm tổng giảm dần, hòa điểm theo mã hồ sơ, xét NV1 rồi NV2. Trường hợp hết chỗ cả hai nguyện vọng sẽ xuất hiện ở danh sách cần xử lý tại Bước 5."
        />

        <Table<AdmissionCampaignOffer>
          rowKey="combinationCode"
          size="small"
          bordered
          pagination={false}
          scroll={{ x: 860 }}
          columns={offerColumns}
          dataSource={campaign.offers}
        />
      </Card>

      <Card
        size="small"
        title={`Danh sách nguyện vọng tổ hợp của học sinh đã nhập học (${students.length} học sinh)`}
        extra={
          <Space wrap>
            <Input
              allowClear
              aria-label="Tìm học sinh khảo sát tổ hợp"
              placeholder="Tìm tên hoặc mã hồ sơ..."
              prefix={<Search size={14} />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 220 }}
            />
            <Select
              aria-label="Lọc theo tổ hợp môn"
              style={{ width: 240 }}
              value={combinationFilter}
              onChange={(val) => setCombinationFilter(val)}
              options={[
                { value: '', label: 'Tất cả tổ hợp môn' },
                ...campaign.offers.map((c) => ({
                  value: c.combinationCode,
                  label: `${c.combinationCode} (chỉ tiêu ${c.quota})`,
                })),
              ]}
            />
          </Space>
        }
      >
        <Table<AdmissionApplication>
          rowKey="id"
          size="small"
          bordered
          loading={applicationsQuery.isLoading}
          scroll={{ x: 1080 }}
          columns={studentColumns}
          dataSource={students}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          locale={{ emptyText: 'Chưa có học sinh ở trạng thái Đã nhập học' }}
        />
      </Card>

      <Modal
        open={!!editingStudent}
        title={
          editingStudent
            ? `Cập nhật nguyện vọng tổ hợp môn — ${editingStudent.fullName}`
            : 'Cập nhật nguyện vọng tổ hợp'
        }
        onCancel={() => setEditingStudent(null)}
        onOk={handleSaveSurvey}
        okText="Lưu nguyện vọng"
        cancelText="Đóng"
        confirmLoading={updateChoicesMutation.isPending}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Nguyện vọng tổ hợp ưu tiên 1 (Bắt buộc):
            </Typography.Text>
            <Select
              aria-label="Chọn tổ hợp ưu tiên 1"
              style={{ width: '100%' }}
              value={firstChoice}
              onChange={setFirstChoice}
              options={campaign.offers.map((c) => ({
                value: c.combinationCode,
                label: `${c.combinationCode} — ${formatCombinationName(c.combinationCode, c.combinationName)} (CT ${c.quota})`,
              }))}
            />
          </div>

          <div>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Nguyện vọng tổ hợp ưu tiên 2 (Dự phòng khi NV1 vượt chỉ tiêu):
            </Typography.Text>
            <Select
              allowClear
              aria-label="Chọn tổ hợp ưu tiên 2"
              style={{ width: '100%' }}
              value={secondChoice || undefined}
              onChange={(val) => setSecondChoice(val ?? '')}
              options={campaign.offers.map((c) => ({
                value: c.combinationCode,
                label: `${c.combinationCode} — ${formatCombinationName(c.combinationCode, c.combinationName)} (CT ${c.quota})`,
              }))}
            />
          </div>

          <div>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              <Sparkles size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />
              Mã chuyên đề / Yêu cầu đặc biệt:
            </Typography.Text>
            <Select
              allowClear
              aria-label="Chọn chuyên đề hoặc yêu cầu đặc biệt"
              placeholder="Không có"
              style={{ width: '100%' }}
              value={specializationCode || undefined}
              onChange={(val) => setSpecializationCode(val ?? '')}
              options={SPECIALIZATION_OPTIONS}
            />
          </div>

          {surveyError && <Alert type="error" showIcon message={surveyError} />}
        </Space>
      </Modal>

      <Modal
        open={!!constraintStudent}
        title={
          constraintStudent
            ? `Ràng buộc xếp lớp — ${constraintStudent.fullName}`
            : 'Ràng buộc xếp lớp'
        }
        onCancel={() => setConstraintStudent(null)}
        onOk={handleSaveConstraints}
        okText="Lưu ràng buộc"
        cancelText="Đóng"
        confirmLoading={updateConstraintsMutation.isPending}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Cố định lớp (fixedClassName — tùy chọn):
            </Typography.Text>
            <Input
              aria-label="Tên lớp cố định"
              placeholder="Ví dụ: 10A1"
              value={fixedClassName}
              onChange={(e) => setFixedClassName(e.target.value)}
            />
          </div>
          <div>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Nhóm xếp cùng lớp (togetherGroup — ví dụ anh/chị/em sinh đôi):
            </Typography.Text>
            <Input
              aria-label="Mã nhóm xếp cùng lớp"
              placeholder="Ví dụ: TWIN-01"
              value={togetherGroup}
              onChange={(e) => setTogetherGroup(e.target.value)}
            />
          </div>
          <div>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Ghi chú chuyên môn:
            </Typography.Text>
            <Input.TextArea
              rows={2}
              aria-label="Ghi chú ràng buộc xếp lớp"
              placeholder="Ví dụ: Hỗ trợ y tế phòng tầng trệt..."
              value={constraintNotes}
              onChange={(e) => setConstraintNotes(e.target.value)}
            />
          </div>
          {constraintError && <Alert type="error" showIcon message={constraintError} />}
        </Space>
      </Modal>
    </Space>
  );
};
