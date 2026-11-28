import React, { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Empty,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircle2, FileSpreadsheet, IdCard, Printer, UserPlus } from 'lucide-react';
import { admissionApi } from './api';
import {
  buildClassRosterPrintHtml,
  buildStudentCardsPrintHtml,
  formatCombinationName,
  formatDateVi,
  formatGender,
  formatScore,
} from './labels';
import type {
  AdmissionApplication,
  AdmissionCampaign,
  CompleteAdmissionResult,
  MyClassStudentItem,
  MyPublishedClass,
} from './types';

export interface AdmissionFinalizePanelProps {
  campaign?: AdmissionCampaign | null;
  canFinalizeAdmission: boolean;
  canPrintAndExportRoster: boolean;
  isHomeroomViewerOnly?: boolean;
  onCampaignChanged: () => void;
}

export const AdmissionFinalizePanel: React.FC<AdmissionFinalizePanelProps> = ({
  campaign,
  canFinalizeAdmission,
  canPrintAndExportRoster,
  isHomeroomViewerOnly = false,
  onCampaignChanged,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const [printModalTitle, setPrintModalTitle] = useState<string>(
    'Xem trước bản in danh sách lớp 10 chuẩn khổ A4 (UTF-8)'
  );
  const [printPreviewHtml, setPrintPreviewHtml] = useState<string | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [completeResult, setCompleteResult] = useState<CompleteAdmissionResult | null>(null);

  const campaignId = campaign?.id ?? 0;

  const myClassesQuery = useQuery({
    queryKey: ['admission-my-classes'],
    queryFn: () => admissionApi.getMyClasses(),
    enabled: isHomeroomViewerOnly,
  });

  const placementQuery = useQuery({
    queryKey: ['admission-placement-plan', campaignId],
    queryFn: () => admissionApi.getPlacementPlan(campaignId),
    enabled: !isHomeroomViewerOnly && campaignId > 0,
  });

  const applicationsQuery = useQuery({
    queryKey: ['admission-applications', campaignId],
    queryFn: () => admissionApi.listApplications(campaignId),
    enabled: !isHomeroomViewerOnly && campaignId > 0,
  });

  const applicationsById = useMemo(() => {
    const map = new Map<number, AdmissionApplication>();
    for (const app of applicationsQuery.data ?? []) {
      map.set(app.id, app);
    }
    return map;
  }, [applicationsQuery.data]);

  const completeMutation = useMutation({
    mutationFn: (version: number) => admissionApi.completeCampaign(campaignId, { version }),
    onSuccess: (res) => {
      setCompleteResult(res);
      void message.success(
        `Đã hoàn tất tiếp nhận khóa mới: tạo ${res.createdStudents} hồ sơ/tài khoản HS, ${res.createdEnrollments} biên chế lớp và ${res.guardianInvites} thư mời liên kết PH!`
      );
      void queryClient.invalidateQueries({ queryKey: ['admission-placement-plan', campaignId] });
      void queryClient.invalidateQueries({ queryKey: ['admission-applications', campaignId] });
      onCampaignChanged();
    },
    onError: (err) => {
      void message.error(
        err instanceof Error
          ? err.message
          : 'Không thể thực hiện hoàn tất tiếp nhận đầu năm học.'
      );
    },
  });

  if (isHomeroomViewerOnly) {
    const myClasses = myClassesQuery.data ?? [];
    const myStudentColumns: ColumnsType<MyClassStudentItem> = [
      {
        title: 'STT',
        key: 'idx',
        width: 58,
        align: 'center',
        render: (_, __, idx) => idx + 1,
      },
      {
        title: 'Mã học sinh',
        dataIndex: 'studentCode',
        key: 'studentCode',
        width: 140,
        render: (code: string) => <code>{code}</code>,
      },
      {
        title: 'Họ và tên học sinh',
        dataIndex: 'fullName',
        key: 'fullName',
        render: (name: string) => <strong>{name}</strong>,
      },
      {
        title: 'Ngày sinh',
        dataIndex: 'birthDate',
        key: 'birthDate',
        width: 120,
        render: (d: string | null | undefined) => formatDateVi(d),
      },
      {
        title: 'Giới tính',
        dataIndex: 'gender',
        key: 'gender',
        width: 90,
        render: (g: string | null | undefined) => formatGender(g),
      },
    ];

    return (
      <Card
        title="Danh sách lớp 10 mới được phân công chủ nhiệm"
        loading={myClassesQuery.isLoading}
      >
        {myClasses.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Chưa có lớp 10 mới nào được công bố cho tài khoản GVCN hiện tại."
          />
        ) : (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            {myClasses.map((cls: MyPublishedClass) => (
              <div key={cls.className}>
                <Space style={{ marginBottom: 8 }} wrap>
                  <Typography.Text strong style={{ fontSize: 15 }}>
                    Lớp {cls.className}
                  </Typography.Text>
                  <Tag color="blue">
                    {cls.combinationCode} · {formatCombinationName(cls.combinationCode, cls.combinationName)}
                  </Tag>
                  <Tag color="geekblue">{cls.students.length} học sinh</Tag>
                </Space>
                <Table<MyClassStudentItem>
                  rowKey="studentCode"
                  size="small"
                  bordered
                  columns={myStudentColumns}
                  dataSource={cls.students}
                  pagination={{ pageSize: 25, showSizeChanger: false }}
                />
              </div>
            ))}
          </Space>
        )}
      </Card>
    );
  }

  if (!campaign) {
    return null;
  }

  const plan = placementQuery.data ?? null;
  const classes = plan?.classes ?? [];
  const filteredClasses =
    selectedClassFilter === 'ALL'
      ? classes
      : classes.filter((c) => c.className === selectedClassFilter);

  const isCompleted = campaign.status === 'COMPLETED' || plan?.status === 'COMPLETED';
  const canRunCompleteNow =
    canFinalizeAdmission &&
    Boolean(plan) &&
    !isCompleted &&
    (campaign.status === 'APPROVED' || plan?.status === 'APPROVED');

  const campaignTitle =
    campaign.name || `Tuyển sinh lớp 10 khóa ${campaign.intakeYear}–${campaign.intakeYear + 1}`;

  const handleOpenPrintPreview = (mode: 'print' | 'cards') => {
    if (filteredClasses.length === 0) {
      void message.warning('Chưa có danh sách lớp chính thức để tạo bản in.');
      return;
    }
    if (mode === 'cards') {
      setPrintModalTitle('Xem trước thẻ học sinh lớp 10 (Chỉ gồm Mã HS, Họ tên, Lớp)');
      setPrintPreviewHtml(
        buildStudentCardsPrintHtml(filteredClasses, applicationsById, campaignTitle)
      );
      return;
    }
    setPrintModalTitle('Xem trước bản in danh sách lớp 10 chuẩn khổ A4 (UTF-8)');
    setPrintPreviewHtml(
      buildClassRosterPrintHtml(filteredClasses, applicationsById, campaignTitle, campaign.intakeYear)
    );
  };

  const handleTriggerBrowserPrint = () => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      await admissionApi.exportClassesExcel(campaign.id);
      void message.success('Đã xuất danh sách lớp 10 mới ra tệp Excel (.xlsx).');
    } catch (err) {
      void message.error(
        err instanceof Error ? err.message : 'Không thể xuất danh sách lớp ra tệp Excel.'
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const rosterColumns: ColumnsType<AdmissionApplication> = [
    {
      title: 'STT',
      key: 'orderNumber',
      width: 58,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Mã học sinh',
      key: 'studentCode',
      width: 140,
      render: (_, s) => <code>{s.studentCode || s.applicationCode}</code>,
    },
    {
      title: 'Họ và tên học sinh',
      dataIndex: 'fullName',
      key: 'fullName',
      width: 210,
      render: (name: string) => <strong>{name}</strong>,
    },
    {
      title: 'Ngày sinh · Giới tính',
      key: 'dobGender',
      width: 165,
      render: (_, s) => `${formatDateVi(s.birthDate)} · ${formatGender(s.gender)}`,
    },
    {
      title: 'Trường THCS',
      dataIndex: 'middleSchool',
      key: 'middleSchool',
      width: 195,
    },
    {
      title: 'Điểm XT',
      dataIndex: 'totalScore',
      key: 'totalScore',
      width: 95,
      align: 'right',
      render: (sc: number) => <strong>{formatScore(sc)}</strong>,
    },
    {
      title: 'Cấp tài khoản & Thư mời PH',
      key: 'accountPolicy',
      width: 235,
      render: (_, s) =>
        s.studentId ? (
          <Tag color="success">Đã tạo tài khoản (đặt mật khẩu qua liên kết mời)</Tag>
        ) : (
          <Tag>Chờ hoàn tất sinh tài khoản</Tag>
        ),
    },
  ];

  const totalFinalizedCount =
    completeResult?.createdStudents ??
    (isCompleted ? campaign.counts?.DA_NHAP_HOC ?? classes.reduce((s, c) => s + c.size, 0) : 0);

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        title="Bước 6 — Hoàn tất sinh Mã học sinh, Hồ sơ, Tài khoản & Xuất bản danh sách lớp"
        extra={
          <Space wrap>
            {canPrintAndExportRoster && classes.length > 0 && (
              <>
                <Button icon={<Printer size={15} />} onClick={() => handleOpenPrintPreview('print')}>
                  Xem trước & In danh sách lớp (A4)
                </Button>
                <Button icon={<IdCard size={15} />} onClick={() => handleOpenPrintPreview('cards')}>
                  In thẻ học sinh
                </Button>
                <Button
                  icon={<FileSpreadsheet size={15} />}
                  loading={exportingExcel}
                  onClick={() => void handleExportExcel()}
                >
                  Xuất Excel danh sách lớp
                </Button>
              </>
            )}
            {canRunCompleteNow && plan && (
              <Popconfirm
                title="Xác nhận hoàn tất tiếp nhận đầu năm học?"
                description="Hệ thống sẽ tạo lớp, hồ sơ học sinh, tài khoản (không hiển thị mật khẩu dạng rõ — gửi liên kết đặt mật khẩu qua thông báo), ghi biên chế & đăng ký môn."
                okText="Xác nhận khởi tạo"
                cancelText="Kiểm tra lại"
                onConfirm={() => completeMutation.mutate(plan.version)}
              >
                <Button
                  type="primary"
                  icon={<UserPlus size={15} />}
                  loading={completeMutation.isPending}
                >
                  Hoàn tất tiếp nhận & Cấp mã học sinh
                </Button>
              </Popconfirm>
            )}
          </Space>
        }
      >
        <Row gutter={[16, 16]}>
          <Col xs={12} md={8}>
            <Statistic
              title="Hồ sơ & Tài khoản HS đã tạo"
              value={totalFinalizedCount}
              suffix="HS"
              valueStyle={{ color: '#15803D' }}
            />
          </Col>
          <Col xs={12} md={8}>
            <Statistic
              title="Bản ghi biên chế lớp"
              value={completeResult?.createdEnrollments ?? (isCompleted ? totalFinalizedCount : 0)}
              suffix="HS"
            />
          </Col>
          <Col xs={12} md={8}>
            <Statistic
              title="Thư mời liên kết Phụ huynh"
              value={completeResult?.guardianInvites ?? (isCompleted ? totalFinalizedCount : 0)}
              suffix="PH"
            />
          </Col>
        </Row>

        {isCompleted ? (
          <Alert
            type="success"
            showIcon
            icon={<CheckCircle2 size={16} />}
            style={{ marginTop: 14 }}
            message="Đợt tuyển sinh đã hoàn tất tiếp nhận khóa mới"
            description="Hồ sơ học sinh, tài khoản (kích hoạt bằng liên kết đặt mật khẩu một lần — không lưu/in mật khẩu dạng rõ), biên chế lớp và thư mời phụ huynh đã được khởi tạo an toàn."
          />
        ) : campaign.status !== 'APPROVED' && plan?.status !== 'APPROVED' ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 14 }}
            message="Chờ Ban Giám hiệu phê duyệt phương án xếp lớp tại Bước 5 trước khi cấp mã học sinh hàng loạt"
            description="Sau khi phương án xếp lớp chuyển sang trạng thái Đã phê duyệt, nút 'Hoàn tất tiếp nhận & Cấp mã học sinh' sẽ được kích hoạt."
          />
        ) : (
          <Alert
            type="info"
            showIcon
            style={{ marginTop: 14 }}
            message="Phương án xếp lớp đã được Ban Giám hiệu phê duyệt — Sẵn sàng cấp mã học sinh và khởi tạo hồ sơ đầu năm."
          />
        )}
      </Card>

      <Card
        size="small"
        title="Danh sách biên chế lớp 10 mới"
        extra={
          classes.length > 0 && (
            <Select
              aria-label="Chọn lớp 10 để xem hoặc in"
              style={{ width: 250 }}
              value={selectedClassFilter}
              onChange={setSelectedClassFilter}
              options={[
                { value: 'ALL', label: `Tất cả ${classes.length} lớp khối 10` },
                ...classes.map((r) => ({
                  value: r.className,
                  label: `Lớp ${r.className} — ${r.combinationCode} (${r.size} HS)`,
                })),
              ]}
            />
          )
        }
      >
        {filteredClasses.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Chưa có danh sách biên chế lớp chính thức cho đợt tuyển sinh này"
          />
        ) : (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            {filteredClasses.map((cls) => {
              const rows = cls.applicationIds
                .map((id) => applicationsById.get(id))
                .filter((a): a is AdmissionApplication => Boolean(a));
              return (
                <div key={cls.className}>
                  <div
                    style={{
                      marginBottom: 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <Space wrap>
                      <Typography.Text strong style={{ fontSize: 15 }}>
                        Lớp {cls.className} ({campaign.intakeYear}–{campaign.intakeYear + 1})
                      </Typography.Text>
                      <Tag color="blue">
                        {cls.combinationCode} ·{' '}
                        {formatCombinationName(cls.combinationCode, cls.combinationName)}
                      </Tag>
                      <Tag color="geekblue">{rows.length || cls.size} học sinh</Tag>
                    </Space>
                    <Typography.Text type="secondary">
                      GVCN: <strong>{cls.teacherName || 'Chưa phân công'}</strong>
                    </Typography.Text>
                  </div>

                  <Table<AdmissionApplication>
                    rowKey="id"
                    size="small"
                    bordered
                    scroll={{ x: 960 }}
                    pagination={{ pageSize: 20, showSizeChanger: false }}
                    columns={rosterColumns}
                    dataSource={rows}
                  />
                </div>
              );
            })}
          </Space>
        )}
      </Card>

      <Modal
        open={!!printPreviewHtml}
        title={printModalTitle}
        width={940}
        onCancel={() => setPrintPreviewHtml(null)}
        footer={[
          <Button key="close" onClick={() => setPrintPreviewHtml(null)}>
            Đóng xem trước
          </Button>,
          <Button
            key="print"
            type="primary"
            icon={<Printer size={15} />}
            onClick={handleTriggerBrowserPrint}
          >
            In / Lưu PDF
          </Button>,
        ]}
        destroyOnHidden
      >
        {printPreviewHtml && (
          <iframe
            ref={iframeRef}
            title="Xem trước bản in danh sách lớp 10 chuẩn A4"
            srcDoc={printPreviewHtml}
            style={{
              width: '100%',
              height: 560,
              border: '1px solid #CBD5E1',
              borderRadius: 6,
              background: '#FFFFFF',
            }}
          />
        )}
      </Modal>
    </Space>
  );
};
