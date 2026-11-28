import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Input,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  KeyRound,
  Upload,
  Users,
} from 'lucide-react';
import type { AcademicYear, SchoolClass } from '@/types/academic';
import { taiKhoanHsPhApi } from './api';
import { IMPORT_ACTION_LABELS, formatDateVn, formatGender } from './labels';
import type {
  StudentFamilyImportPreviewDto,
  StudentFamilyImportPreviewRowDto,
  StudentFamilyImportResultDto,
} from './types';

interface StudentFamilyExcelPanelProps {
  years: AcademicYear[];
  selectedYearId?: number;
  onChangeYear: (yearId: number) => void;
  classes: SchoolClass[];
  canBulkImport: boolean;
  defaultClassId?: number;
}

export const StudentFamilyExcelPanel: React.FC<StudentFamilyExcelPanelProps> = ({
  years,
  selectedYearId,
  onChangeYear,
  classes,
  canBulkImport,
  defaultClassId,
}) => {
  const queryClient = useQueryClient();
  const [classId, setClassId] = useState<number | undefined>(defaultClassId);
  const [file, setFile] = useState<File | undefined>(undefined);
  const [preview, setPreview] = useState<StudentFamilyImportPreviewDto | null>(null);
  const [importResult, setImportResult] = useState<StudentFamilyImportResultDto | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const effectiveClassId = classId ?? defaultClassId ?? classes[0]?.id;

  const previewMutation = useMutation({
    mutationFn: () =>
      taiKhoanHsPhApi.previewStudentFamilyImport(file!, selectedYearId!, effectiveClassId!),
    onSuccess: (data) => {
      setPreview(data);
      setImportResult(null);
      if (data.valid && data.canImport) {
        void message.success(
          `Kiểm tra hợp lệ ${data.validRowCount}/${data.totalRows} dòng. Sẵn sàng xác nhận nhập.`
        );
      } else {
        void message.warning(
          `Phát hiện ${data.errorRowCount} dòng lỗi trong tệp Excel. Vui lòng xem chi tiết bên dưới.`
        );
      }
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      taiKhoanHsPhApi.confirmStudentFamilyImport(
        file!,
        selectedYearId!,
        effectiveClassId!,
        preview!.previewToken
      ),
    onSuccess: (res) => {
      setImportResult(res);
      void queryClient.invalidateQueries({ queryKey: ['m13'] });
      void queryClient.invalidateQueries({ queryKey: ['academic'] });
      void message.success(
        `Đã nhập hoàn tất: tạo mới ${res.createdStudents} HS, cập nhật ${res.updatedStudents} HS, tạo ${res.createdParentAccounts} tài khoản PH (dùng lại ${res.reusedParentAccounts} tài khoản anh/chị em).`
      );
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const handleDownload = async (key: string, action: () => Promise<{ filename: string }>) => {
    setDownloadingKey(key);
    try {
      const res = await action();
      void message.success(`Đã tải tệp ${res.filename}`);
    } catch (err: unknown) {
      void message.error(err instanceof Error ? err.message : 'Không thể tải tệp Excel.');
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      {/* Chọn năm học & lớp + Nút tải mẫu / xuất dữ liệu / xuất bàn giao GVCN */}
      <Card
        title={
          <Space>
            <FileSpreadsheet size={18} color="#173B5B" />
            <span>Mẫu Excel 17 cột & Bảng bàn giao tài khoản GVCN</span>
          </Space>
        }
      >
        <Space wrap style={{ marginBottom: 16 }}>
          <Space>
            <Typography.Text strong>Năm học:</Typography.Text>
            <Select
              aria-label="Năm học Excel"
              style={{ width: 170 }}
              value={selectedYearId}
              onChange={(v) => {
                onChangeYear(v);
                setPreview(null);
                setImportResult(null);
              }}
              options={years.map((y) => ({ value: y.id, label: y.name }))}
            />
          </Space>
          <Space>
            <Typography.Text strong>Lớp học:</Typography.Text>
            <Select
              aria-label="Lớp học Excel"
              style={{ width: 170 }}
              placeholder="Chọn lớp"
              value={effectiveClassId}
              onChange={(v) => {
                setClassId(v);
                setPreview(null);
                setImportResult(null);
              }}
              options={classes.map((c) => ({
                value: c.id,
                label: c.homeroomTeacherName ? `${c.name} (${c.homeroomTeacherName})` : c.name,
              }))}
            />
          </Space>
        </Space>

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Bảng bàn giao GVCN chỉ chứa Tên đăng nhập (Mã HS / SĐT), trạng thái kích hoạt và Mã / Liên kết kích hoạt một lần — tuyệt đối không chứa mật khẩu văn bản thường."
        />

        <Space wrap>
          {canBulkImport && (
            <>
              <Button
                icon={<Download size={15} />}
                loading={downloadingKey === 'template'}
                onClick={() =>
                  void handleDownload('template', () =>
                    taiKhoanHsPhApi.downloadStudentFamilyTemplate(effectiveClassId)
                  )
                }
              >
                Tải file Excel mẫu (17 cột)
              </Button>
              <Button
                icon={<FileSpreadsheet size={15} />}
                disabled={!selectedYearId || !effectiveClassId}
                loading={downloadingKey === 'export'}
                onClick={() =>
                  void handleDownload('export', () =>
                    taiKhoanHsPhApi.exportStudentFamilyExcel(selectedYearId!, effectiveClassId)
                  )
                }
              >
                Xuất danh sách HS + Gia đình (.xlsx)
              </Button>
            </>
          )}
          <Button
            type="primary"
            icon={<KeyRound size={15} />}
            disabled={!effectiveClassId}
            loading={downloadingKey === 'handover'}
            onClick={() =>
              void handleDownload('handover', () =>
                taiKhoanHsPhApi.exportClassHandoverExcel(effectiveClassId!, selectedYearId)
              )
            }
          >
            Xuất bảng bàn giao GVCN (.xlsx)
          </Button>
        </Space>
      </Card>

      {/* Khu vực Nhập hàng loạt từ Excel (chỉ Giáo vụ / BGH) */}
      {canBulkImport && (
        <Card
          title={
            <Space>
              <Upload size={18} color="#173B5B" />
              <span>Nhập hàng loạt "Danh sách học sinh + Thông tin gia đình" (.xlsx)</span>
            </Space>
          }
        >
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <Alert
              type="info"
              showIcon
              message="Quy trình 2 bước an toàn: Chọn tệp .xlsx theo mẫu 17 cột (sheet 'Danh sach HS - Gia dinh') → Bấm 'Xem trước & Kiểm tra lỗi' → Khi 100% hợp lệ mới bấm 'Xác nhận nhập'. Hai học sinh cùng SĐT cha/mẹ sẽ tự động dùng chung 1 tài khoản phụ huynh."
            />

            <Space wrap align="center">
              <Input
                aria-label="Chọn tệp Excel học sinh và gia đình"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={previewMutation.isPending || confirmMutation.isPending}
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  setFile(chosen);
                  setPreview(null);
                  setImportResult(null);
                }}
              />
              <Button
                type="default"
                icon={<FileUp size={15} />}
                disabled={
                  !file ||
                  !selectedYearId ||
                  !effectiveClassId ||
                  previewMutation.isPending ||
                  confirmMutation.isPending
                }
                loading={previewMutation.isPending}
                onClick={() => previewMutation.mutate()}
              >
                Xem trước & Kiểm tra lỗi
              </Button>
              <Popconfirm
                title="Xác nhận nhập toàn bộ học sinh & tài khoản phụ huynh hợp lệ vào lớp đã chọn?"
                okText="Xác nhận nhập"
                cancelText="Hủy"
                disabled={!preview?.canImport || !preview.previewToken || confirmMutation.isPending}
                onConfirm={() => confirmMutation.mutate()}
              >
                <Button
                  type="primary"
                  icon={<CheckCircle2 size={15} />}
                  disabled={
                    !preview?.canImport ||
                    !preview.previewToken ||
                    !!importResult ||
                    confirmMutation.isPending
                  }
                  loading={confirmMutation.isPending}
                >
                  Xác nhận nhập vào hệ thống
                </Button>
              </Popconfirm>
            </Space>

            {previewMutation.error && (
              <Alert
                type="error"
                showIcon
                message="Lỗi xem trước tệp Excel"
                description={(previewMutation.error as Error).message}
              />
            )}

            {confirmMutation.error && (
              <Alert
                type="error"
                showIcon
                message="Lỗi xác nhận nhập Excel"
                description={(confirmMutation.error as Error).message}
              />
            )}

            {importResult && (
              <Alert
                type="success"
                showIcon
                message="Nhập hàng loạt thành công!"
                description={
                  <Space wrap size="large" style={{ marginTop: 8 }}>
                    <span>
                      HS tạo mới: <strong>{importResult.createdStudents}</strong>
                    </span>
                    <span>
                      HS cập nhật: <strong>{importResult.updatedStudents}</strong>
                    </span>
                    <span>
                      Tài khoản PH tạo mới: <strong>{importResult.createdParentAccounts}</strong>
                    </span>
                    <span>
                      PH anh/chị em dùng lại: <strong>{importResult.reusedParentAccounts}</strong>
                    </span>
                    <span>
                      Liên kết PH–HS: <strong>{importResult.createdLinks}</strong>
                    </span>
                    <span>
                      Mã kích hoạt đã cấp: <strong>{importResult.activationTokensIssued}</strong>
                    </span>
                  </Space>
                }
              />
            )}

            {preview && (
              <>
                <Divider style={{ margin: '12px 0' }} />
                {preview.fileErrors.length > 0 && (
                  <Alert
                    type="error"
                    showIcon
                    message="Lỗi cấu trúc tệp Excel"
                    description={
                      <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                        {preview.fileErrors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    }
                  />
                )}

                <Row gutter={[12, 12]}>
                  <Col xs={12} sm={8} lg={4}>
                    <Card size="small">
                      <Statistic title="Tổng dòng" value={preview.totalRows} />
                    </Card>
                  </Col>
                  <Col xs={12} sm={8} lg={4}>
                    <Card size="small">
                      <Statistic
                        title="Dòng hợp lệ"
                        value={preview.validRowCount}
                        valueStyle={{ color: '#15803D' }}
                      />
                    </Card>
                  </Col>
                  <Col xs={12} sm={8} lg={4}>
                    <Card size="small">
                      <Statistic
                        title="Dòng có lỗi"
                        value={preview.errorRowCount}
                        valueStyle={{
                          color: preview.errorRowCount > 0 ? '#DC2626' : '#15803D',
                        }}
                      />
                    </Card>
                  </Col>
                  <Col xs={12} sm={8} lg={4}>
                    <Card size="small">
                      <Statistic
                        title="HS mới / cập nhật"
                        value={`${preview.newStudentsCount} / ${preview.updatedStudentsCount}`}
                      />
                    </Card>
                  </Col>
                  <Col xs={12} sm={8} lg={4}>
                    <Card size="small">
                      <Statistic
                        title="PH mới / dùng lại"
                        value={`${preview.newParentAccountsCount} / ${preview.reusedParentAccountsCount}`}
                      />
                    </Card>
                  </Col>
                  <Col xs={12} sm={8} lg={4}>
                    <Card size="small">
                      <Statistic
                        title="Nhóm anh/chị em"
                        value={preview.siblingGroupsDetected}
                        prefix={<Users size={15} />}
                        valueStyle={{ color: '#0B57D0' }}
                      />
                    </Card>
                  </Col>
                </Row>

                <Table<StudentFamilyImportPreviewRowDto>
                  rowKey="rowNumber"
                  size="small"
                  scroll={{ x: 860 }}
                  dataSource={preview.rows}
                  pagination={{ pageSize: 15, showSizeChanger: false }}
                  columns={[
                    { title: 'Dòng', dataIndex: 'rowNumber', width: 64 },
                    {
                      title: 'Mã HS',
                      render: (_, r) => (
                        <Space direction="vertical" size={2}>
                          <strong>{r.studentCode || '—'}</strong>
                          {r.autoGeneratedCode && <Tag color="cyan">Tự sinh</Tag>}
                        </Space>
                      ),
                    },
                    { title: 'Họ tên học sinh', dataIndex: 'fullName' },
                    {
                      title: 'Ngày sinh',
                      render: (_, r) => formatDateVn(r.dateOfBirth),
                    },
                    {
                      title: 'Giới tính',
                      render: (_, r) => formatGender(r.gender),
                    },
                    {
                      title: 'SĐT Cha / Mẹ / Giám hộ',
                      render: (_, r) => (
                        <Space direction="vertical" size={2}>
                          <span>
                            {[r.fatherPhone, r.motherPhone, r.otherGuardianPhone]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </span>
                          {(r.sharedSiblingPhones?.length ?? 0) > 0 && (
                            <Tag color="purple">
                              Chung PH anh/chị em ({r.sharedSiblingPhones!.join(', ')})
                            </Tag>
                          )}
                        </Space>
                      ),
                    },
                    {
                      title: 'Thao tác',
                      render: (_, r) => (
                        <Tag color={r.action === 'CREATE' ? 'blue' : 'geekblue'}>
                          {IMPORT_ACTION_LABELS[r.action] ?? r.action}
                        </Tag>
                      ),
                    },
                    {
                      title: 'Kiểm tra hợp lệ',
                      render: (_, r) =>
                        r.valid ? (
                          <Tag color="green">Hợp lệ</Tag>
                        ) : (
                          <Space direction="vertical" size={2}>
                            <Tag color="red">Có lỗi</Tag>
                            {r.errors.map((err, idx) => (
                              <Typography.Text key={idx} type="danger" style={{ fontSize: 12 }}>
                                • {err}
                              </Typography.Text>
                            ))}
                          </Space>
                        ),
                    },
                  ]}
                />
              </>
            )}
          </Space>
        </Card>
      )}
    </Space>
  );
};
