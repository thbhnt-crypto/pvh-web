import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Form,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  AlertTriangle,
  CheckCircle2,
  FileDown,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCog,
} from 'lucide-react';
import { academicApi } from '@/api/academic';
import { examSessionApi } from './api';
import {
  formatExamDate,
  formatFriendlyExamError,
  getExamShiftColor,
  getExamShiftLabel,
  getSubjectVietnameseName,
} from './labels';
import type {
  ExamInvigilationDto,
  ExamSessionDto,
  ExamShift,
  TeacherInvigilationBalanceDto,
  UpdateInvigilationProctorsPayload,
} from './types';

export interface ExamInvigilationPanelProps {
  exam: ExamSessionDto;
  canManageExams: boolean;
  onInvigilationChanged?: () => void;
}

export const ExamInvigilationPanel: React.FC<ExamInvigilationPanelProps> = ({
  exam,
  canManageExams,
  onInvigilationChanged,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [editingRow, setEditingRow] = useState<ExamInvigilationDto | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [form] = Form.useForm<UpdateInvigilationProctorsPayload>();

  const invQuery = useQuery({
    queryKey: ['ky-thi', 'invigilations', exam.id],
    queryFn: () => examSessionApi.listInvigilations(exam.id),
  });

  const teachersQuery = useQuery({
    queryKey: ['academic', 'teachers', 'exam-invigilation'],
    queryFn: academicApi.teachers,
    enabled: canManageExams,
    retry: false,
  });

  const autoAssignMutation = useMutation({
    mutationFn: () => examSessionApi.autoAssignInvigilations(exam.id),
    onSuccess: (res) => {
      setPanelError(null);
      void queryClient.invalidateQueries({ queryKey: ['ky-thi'] });
      onInvigilationChanged?.();
      void message.success(
        `Đã phân công coi thi tự động cho ${res.assignments.length} phòng-ca (2 giám thị/phòng, không coi môn mình dạy, cân bằng số ca).`
      );
    },
    onError: (err) => setPanelError(formatFriendlyExamError(err)),
  });

  const updateProctorMutation = useMutation({
    mutationFn: (values: UpdateInvigilationProctorsPayload) => {
      if (!editingRow) throw new Error('Chưa chọn ca coi thi');
      if (values.proctor1Id && values.proctor1Id === values.proctor2Id) {
        throw new Error('SAME_PROCTOR');
      }
      return examSessionApi.updateInvigilationProctors(
        exam.id,
        editingRow.examRoomId || editingRow.id,
        values
      );
    },
    onSuccess: () => {
      setModalError(null);
      setPanelError(null);
      setEditingRow(null);
      form.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['ky-thi', 'invigilations', exam.id] });
      onInvigilationChanged?.();
      void message.success('Đã cập nhật phân công giám thị phòng thi');
    },
    onError: (err) => {
      const friendly = formatFriendlyExamError(err);
      setModalError(friendly);
      setPanelError(friendly);
    },
  });

  if (invQuery.isPending) {
    return <Card loading title="Đang tải bảng phân công coi thi..." />;
  }

  if (invQuery.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải dữ liệu phân công coi thi"
        description={formatFriendlyExamError(invQuery.error)}
        action={
          <Button
            size="small"
            type="primary"
            icon={<RefreshCw size={13} />}
            onClick={() => void invQuery.refetch()}
          >
            Thử tải lại
          </Button>
        }
      />
    );
  }

  const overview = invQuery.data ?? { assignments: [], teacherBalances: [] };
  const assignments = overview.assignments;
  const teacherBalances = overview.teacherBalances;
  const isLocked = exam.status === 'COMPLETED' || exam.status === 'LOCKED';
  const editable = canManageExams && !isLocked;

  // Xây dựng danh sách lựa chọn giáo viên kết hợp từ API học vụ và bảng cân bằng
  const teacherMap = new Map<number, string>();
  for (const t of teachersQuery.data ?? []) {
    teacherMap.set(t.id, t.fullName);
  }
  for (const b of teacherBalances) {
    if (!teacherMap.has(b.teacherId)) {
      teacherMap.set(
        b.teacherId,
        b.subjectName ? `${b.teacherName} (Môn ${b.subjectName})` : b.teacherName
      );
    }
  }
  for (const a of assignments) {
    if (a.proctor1Id && a.proctor1Name && !teacherMap.has(a.proctor1Id)) {
      teacherMap.set(a.proctor1Id, a.proctor1Name);
    }
    if (a.proctor2Id && a.proctor2Name && !teacherMap.has(a.proctor2Id)) {
      teacherMap.set(a.proctor2Id, a.proctor2Name);
    }
  }
  const teacherOptions = Array.from(teacherMap.entries()).map(([id, label]) => ({
    value: id,
    label,
  }));

  const maxDuty =
    teacherBalances.length > 0 ? Math.max(...teacherBalances.map((b) => b.dutyCount)) : 0;
  const minDuty =
    teacherBalances.length > 0 ? Math.min(...teacherBalances.map((b) => b.dutyCount)) : 0;

  const assignmentColumns: ColumnsType<ExamInvigilationDto> = [
    {
      title: 'Ngày & Ca thi',
      key: 'dateShift',
      width: 175,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          <strong>{formatExamDate(r.examDate)}</strong>
          <Tag color={getExamShiftColor(r.shift as ExamShift)} style={{ margin: 0 }}>
            {getExamShiftLabel(r.shift as ExamShift)}
          </Tag>
        </Space>
      ),
    },
    {
      title: 'Khối – Môn thi',
      key: 'subject',
      width: 175,
      render: (_, r) => (
        <div>
          <Tag color="geekblue">Khối {r.gradeLevel}</Tag>
          <div style={{ fontWeight: 600, marginTop: 2 }}>
            {getSubjectVietnameseName(r.subjectId, r.subjectName)}
          </div>
        </div>
      ),
    },
    {
      title: 'Phòng thi',
      dataIndex: 'roomName',
      key: 'roomName',
      width: 115,
      render: (rm: string) => <Tag color="blue">Phòng {rm}</Tag>,
    },
    {
      title: 'Giám thị 1',
      dataIndex: 'proctor1Name',
      key: 'proctor1Name',
      width: 185,
      render: (name: string | null) =>
        name ? <strong>{name}</strong> : <Typography.Text type="secondary">Chưa xếp</Typography.Text>,
    },
    {
      title: 'Giám thị 2',
      dataIndex: 'proctor2Name',
      key: 'proctor2Name',
      width: 185,
      render: (name: string | null) =>
        name ? <strong>{name}</strong> : <Typography.Text type="secondary">Chưa xếp</Typography.Text>,
    },
    {
      title: 'Kiểm tra ràng buộc',
      key: 'conflictWarning',
      width: 210,
      render: (_, r) =>
        r.conflictWarning ? (
          <Tag color="warning" icon={<AlertTriangle size={12} style={{ marginRight: 4 }} />}>
            {formatFriendlyExamError(r.conflictWarning)}
          </Tag>
        ) : r.proctor1Id && r.proctor2Id ? (
          <Tag color="success" icon={<CheckCircle2 size={12} style={{ marginRight: 4 }} />}>
            Hợp lệ (2 giám thị)
          </Tag>
        ) : (
          <Tag color="default">Chờ phân công đủ 2 GV</Tag>
        ),
    },
    ...(editable
      ? [
          {
            title: 'Thao tác',
            key: 'action',
            width: 135,
            render: (_: unknown, r: ExamInvigilationDto) => (
              <Button
                size="small"
                icon={<UserCog size={13} />}
                aria-label={`Đổi giám thị phòng ${r.roomName}`}
                onClick={() => {
                  setModalError(null);
                  setEditingRow(r);
                }}
              >
                Đổi giám thị
              </Button>
            ),
          },
        ]
      : []),
  ];

  const balanceColumns: ColumnsType<TeacherInvigilationBalanceDto> = [
    {
      title: 'STT',
      key: 'stt',
      width: 58,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Họ và tên giáo viên',
      dataIndex: 'teacherName',
      key: 'teacherName',
      render: (name: string) => <strong>{name}</strong>,
    },
    {
      title: 'Môn giảng dạy',
      key: 'subjectName',
      width: 165,
      render: (_, b) =>
        b.subjectName || b.subjectId
          ? getSubjectVietnameseName(b.subjectId, b.subjectName)
          : 'Tổ bộ môn',
    },
    {
      title: 'Số ca coi thi được giao',
      dataIndex: 'dutyCount',
      key: 'dutyCount',
      width: 175,
      align: 'center',
      render: (cnt: number) => (
        <Tag color="blue" style={{ fontWeight: 700 }}>
          {cnt} buổi coi thi
        </Tag>
      ),
    },
    {
      title: 'Đánh giá cân bằng',
      key: 'balanceStatus',
      width: 180,
      render: () =>
        maxDuty - minDuty <= 1 ? (
          <Tag color="success">Phân bổ đồng đều</Tag>
        ) : (
          <Tag color="processing">Chênh lệch {maxDuty - minDuty} ca</Tag>
        ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      {panelError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setPanelError(null)}
          message="Cảnh báo ràng buộc phân công coi thi"
          description={panelError}
        />
      )}

      <Card
        size="small"
        style={{ borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0' }}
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
          <Space wrap size={8}>
            <ShieldCheck size={17} color="#15803D" />
            <Typography.Text style={{ color: '#334155' }}>
              Quy tắc tự động: <strong>2 Giám thị / phòng-ca</strong> · Không coi môn mình dạy cùng
              khối · Không trùng tiết TKB / ca khác · Cân bằng số buổi coi thi
            </Typography.Text>
          </Space>

          {canManageExams && (
            <Space wrap>
              {!isLocked && (
                <Button
                  type="primary"
                  icon={<Sparkles size={15} />}
                  loading={autoAssignMutation.isPending}
                  onClick={() => autoAssignMutation.mutate()}
                >
                  Phân công coi thi tự động
                </Button>
              )}

              <Button
                icon={<FileDown size={15} />}
                loading={exporting}
                disabled={assignments.length === 0}
                onClick={async () => {
                  if (exporting) return;
                  setExporting(true);
                  setPanelError(null);
                  try {
                    const { filename } = await examSessionApi.exportInvigilationsExcel(exam.id);
                    void message.success(`Đã xuất tệp Excel phân công coi thi: ${filename}`);
                  } catch (err) {
                    setPanelError(formatFriendlyExamError(err));
                  } finally {
                    setExporting(false);
                  }
                }}
              >
                Xuất Excel phân công coi thi
              </Button>
            </Space>
          )}
        </div>
      </Card>

      <Card
        size="small"
        style={{ borderRadius: 8, width: '100%', minWidth: 0 }}
        title={`Bảng phân công coi thi theo Ca – Phòng (${assignments.length} phòng-ca)`}
      >
        <div style={{ width: '100%', minWidth: 0, overflowX: 'auto' }}>
          <Table<ExamInvigilationDto>
            rowKey="id"
            size="small"
            bordered
            columns={assignmentColumns}
            dataSource={assignments}
            scroll={{ x: 860 }}
            pagination={{ pageSize: 12, showSizeChanger: false }}
            locale={{
              emptyText:
                'Chưa có bảng phân công coi thi. Hãy xếp phòng thi trước rồi bấm "Phân công coi thi tự động".',
            }}
          />
        </div>
      </Card>

      {teacherBalances.length > 0 && (
        <Card
          size="small"
          style={{ borderRadius: 8, width: '100%', minWidth: 0 }}
          title={
            <Space wrap>
              <span>Thống kê cân bằng số buổi coi thi của giáo viên</span>
              <Tag color="geekblue">
                Thấp nhất: {minDuty} ca · Cao nhất: {maxDuty} ca
              </Tag>
            </Space>
          }
        >
          <div style={{ width: '100%', minWidth: 0, overflowX: 'auto' }}>
            <Table<TeacherInvigilationBalanceDto>
              rowKey="teacherId"
              size="small"
              bordered
              columns={balanceColumns}
              dataSource={teacherBalances}
              scroll={{ x: 640 }}
              pagination={{ pageSize: 10, showSizeChanger: false }}
            />
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(editingRow)}
        title={
          editingRow
            ? `Đổi giám thị — Phòng ${editingRow.roomName} (${getSubjectVietnameseName(
                editingRow.subjectId,
                editingRow.subjectName
              )} Khối ${editingRow.gradeLevel})`
            : 'Đổi giám thị coi thi'
        }
        onCancel={() => {
          if (updateProctorMutation.isPending) return;
          setModalError(null);
          setEditingRow(null);
        }}
        onOk={() => form.submit()}
        confirmLoading={updateProctorMutation.isPending}
        okText="Lưu phân công"
        cancelText="Đóng"
        width="min(520px, 95vw)"
        destroyOnHidden
      >
        {modalError && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Phát hiện xung đột coi thi"
            description={modalError}
          />
        )}

        <Form<UpdateInvigilationProctorsPayload>
          key={editingRow?.id ?? 'new'}
          form={form}
          layout="vertical"
          initialValues={
            editingRow
              ? {
                  proctor1Id: editingRow.proctor1Id,
                  proctor2Id: editingRow.proctor2Id,
                }
              : undefined
          }
          onFinish={(vals) => updateProctorMutation.mutate(vals)}
        >
          <Form.Item
            name="proctor1Id"
            label="Giám thị 1 (Cán bộ coi thi trong phòng)"
            rules={[{ required: true, message: 'Vui lòng chọn Giám thị 1' }]}
          >
            <Select
              aria-label="Chọn Giám thị 1"
              showSearch
              optionFilterProp="label"
              options={teacherOptions}
            />
          </Form.Item>

          <Form.Item
            name="proctor2Id"
            label="Giám thị 2 (Cán bộ coi thi phối hợp)"
            rules={[{ required: true, message: 'Vui lòng chọn Giám thị 2' }]}
          >
            <Select
              aria-label="Chọn Giám thị 2"
              showSearch
              optionFilterProp="label"
              options={teacherOptions}
            />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
