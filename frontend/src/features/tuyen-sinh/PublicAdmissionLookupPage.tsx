import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Input,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  KeyRound,
  Lock,
  Search,
  Send,
} from 'lucide-react';
import { admissionApi } from './api';
import {
  APPLICATION_STATUS_COLORS,
  CHECKLIST_ITEM_LABELS,
  SPECIALIZATION_OPTIONS,
  formatApplicationStatus,
  formatCombinationName,
  formatDateTimeVi,
} from './labels';
import type { PublicLookupResponse, PublicOfferOption } from './types';

export const PublicAdmissionLookupPage: React.FC = () => {
  const { message } = AntdApp.useApp();

  const [lookupInput, setLookupInput] = useState('');
  const [activeLookupCode, setActiveLookupCode] = useState('');
  const [lookupResult, setLookupResult] = useState<PublicLookupResponse | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [firstChoice, setFirstChoice] = useState('');
  const [secondChoice, setSecondChoice] = useState('');
  const [specializationCode, setSpecializationCode] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const syncFormChoices = (data: PublicLookupResponse) => {
    const offers = data.offers ?? [];
    setFirstChoice(data.firstChoice ?? offers[0]?.combinationCode ?? '');
    setSecondChoice(data.secondChoice ?? offers[1]?.combinationCode ?? '');
    setSpecializationCode(data.specializationCode ?? '');
  };

  const lookupMutation = useMutation({
    mutationFn: (code: string) => admissionApi.lookupPublicByCode(code),
    onSuccess: (data, code) => {
      setActiveLookupCode(code.trim());
      setLookupResult(data);
      setLookupError(null);
      setFormError(null);
      syncFormChoices(data);
    },
    onError: (err) => {
      setLookupResult(null);
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Không tìm thấy hồ sơ trúng tuyển khớp với mã tra cứu đã nhập.'
      );
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => admissionApi.confirmPublicAdmission(activeLookupCode || lookupInput.trim()),
    onSuccess: (updated) => {
      setLookupResult(updated);
      setFormError(null);
      syncFormChoices(updated);
      void message.success('Đã ghi nhận xác nhận ý định nhập học thành công!');
    },
    onError: (err) => {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể xác nhận nhập học trực tuyến. Vui lòng kiểm tra thời hạn.'
      );
    },
  });

  const choicesMutation = useMutation({
    mutationFn: () =>
      admissionApi.submitPublicChoices({
        lookupCode: activeLookupCode || lookupInput.trim(),
        firstChoice,
        secondChoice,
        specializationCode: specializationCode || null,
      }),
    onSuccess: (updated) => {
      setLookupResult(updated);
      setFormError(null);
      syncFormChoices(updated);
      void message.success('Đã lưu nguyện vọng tổ hợp môn lớp 10 thành công!');
    },
    onError: (err) => {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu nguyện vọng tổ hợp môn. Vui lòng kiểm tra thời hạn.'
      );
    },
  });

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupInput.trim();
    if (cleaned.length < 4) {
      setLookupError(
        'Vui lòng nhập đầy đủ Mã tra cứu xác nhận nhập học được cấp trong thông báo trúng tuyển.'
      );
      return;
    }
    lookupMutation.mutate(cleaned);
  };

  const handleSubmitChoices = () => {
    setFormError(null);
    if (!lookupResult) return;
    if (!firstChoice) {
      setFormError('Vui lòng chọn Tổ hợp môn ưu tiên 1.');
      return;
    }
    if (!secondChoice) {
      setFormError('Vui lòng chọn Tổ hợp môn ưu tiên 2 (dự phòng khi NV1 đủ chỉ tiêu).');
      return;
    }
    if (firstChoice === secondChoice) {
      setFormError('Tổ hợp môn ưu tiên 2 phải khác Tổ hợp môn ưu tiên 1.');
      return;
    }
    choicesMutation.mutate();
  };

  const offerColumns: ColumnsType<PublicOfferOption> = [
    {
      title: 'Mã tổ hợp',
      dataIndex: 'combinationCode',
      key: 'combinationCode',
      width: 135,
      render: (c: string) => <code>{c}</code>,
    },
    {
      title: 'Tên tổ hợp tự chọn (CT GDPT 2018)',
      key: 'combinationName',
      render: (_, row) => (
        <div>
          <strong>{formatCombinationName(row.combinationCode, row.combinationName)}</strong>
          {row.subjects && row.subjects.length > 0 && (
            <div style={{ fontSize: 12, color: '#475569' }}>
              4 môn tự chọn: {row.subjects.join(', ')}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Chỉ tiêu mở',
      dataIndex: 'quota',
      key: 'quota',
      width: 105,
      align: 'right',
      render: (q: number) => `${q} HS`,
    },
    {
      title: 'Chỗ còn nhận',
      dataIndex: 'remainingQuota',
      key: 'remainingQuota',
      width: 130,
      align: 'right',
      render: (rem: number | null | undefined) =>
        typeof rem === 'number' ? (
          <Tag color={rem > 0 ? 'success' : 'warning'}>
            {rem > 0 ? `Còn ${rem} chỗ` : 'Đang xét điểm'}
          </Tag>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#EEF3F7',
        padding: '24px 12px 48px',
      }}
    >
      <div style={{ maxWidth: 920, margin: '0 auto' }}>
        <Space style={{ marginBottom: 12 }}>
          <Button type="link" href="/" icon={<ArrowLeft size={15} />} style={{ paddingLeft: 0 }}>
            Về Cổng thông tin Trường THPT Phan Văn Hớn
          </Button>
        </Space>

        <Card
          style={{
            borderRadius: 12,
            borderTop: '4px solid #0B417E',
            boxShadow: '0 8px 28px rgba(15, 23, 42, 0.08)',
          }}
        >
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <div>
              <Tag color="geekblue" style={{ marginBottom: 6 }}>
                SỞ GIÁO DỤC & ĐÀO TẠO TP. HỒ CHÍ MINH · TRƯỜNG THPT PHAN VĂN HỚN
              </Tag>
              <Typography.Title level={3} style={{ margin: 0, color: '#092E4C' }}>
                Cổng xác nhận nhập học & Đăng ký tổ hợp môn lớp 10
              </Typography.Title>
              <Typography.Paragraph style={{ margin: '6px 0 0', color: '#475569' }}>
                Dành cho học sinh trúng tuyển lớp 10 và phụ huynh thực hiện xác nhận ý định nhập học
                trực tuyến, chọn nguyện vọng tổ hợp môn Chương trình GDPT 2018 (không cần đăng nhập
                tài khoản nội bộ).
              </Typography.Paragraph>
            </div>

            <Alert
              type="info"
              showIcon
              icon={<Lock size={16} />}
              message="Bảo vệ dữ liệu cá nhân học sinh"
              description="Cổng tra cứu chỉ gửi mã qua POST (không đưa mã lên URL) và chỉ trả trạng thái tiếp nhận cùng lựa chọn tổ hợp, tuyệt đối không công khai họ tên, SBD hay bảng điểm thí sinh."
            />

            <form onSubmit={handleLookupSubmit}>
              <Row gutter={[10, 10]} align="middle">
                <Col xs={24} sm={17}>
                  <Input
                    size="large"
                    aria-label="Mã tra cứu xác nhận nhập học"
                    prefix={<KeyRound size={16} color="#1D4ED8" />}
                    placeholder="Nhập Mã tra cứu (tối thiểu 10 ký tự từ thông báo trúng tuyển)"
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    maxLength={64}
                  />
                </Col>
                <Col xs={24} sm={7}>
                  <Button
                    type="primary"
                    htmlType="submit"
                    size="large"
                    block
                    icon={<Search size={16} />}
                    loading={lookupMutation.isPending}
                  >
                    Tra cứu hồ sơ
                  </Button>
                </Col>
              </Row>
            </form>

            {lookupError && (
              <Alert
                type="error"
                showIcon
                message="Không tra cứu được hồ sơ tuyển sinh"
                description={lookupError}
              />
            )}

            {lookupResult && (
              <>
                <Divider style={{ margin: '8px 0' }} />

                <Card
                  size="small"
                  style={{ background: '#F8FAFC', borderColor: '#BFDBFE' }}
                  title={
                    <Space wrap>
                      <strong>Trạng thái hồ sơ theo Mã tra cứu</strong>
                      <Tag color={APPLICATION_STATUS_COLORS[lookupResult.status] ?? 'default'}>
                        {formatApplicationStatus(lookupResult.status, lookupResult.statusLabel)}
                      </Tag>
                    </Space>
                  }
                >
                  <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
                    <Descriptions.Item label="Xác nhận ý định nhập học">
                      {lookupResult.confirmed ? (
                        <Tag color="success">
                          Đã xác nhận
                          {lookupResult.confirmedAt
                            ? ` (${formatDateTimeVi(lookupResult.confirmedAt)})`
                            : ''}
                        </Tag>
                      ) : (
                        <Tag color="warning">Chưa xác nhận trực tuyến</Tag>
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="Lớp 10 chính thức">
                      {lookupResult.className ? (
                        <Tag color="success">Lớp {lookupResult.className}</Tag>
                      ) : (
                        'Đang chờ công bố kết quả xếp lớp'
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="Hạn xác nhận nhập học">
                      <Space size={4}>
                        <CalendarClock size={14} />
                        <span>{formatDateTimeVi(lookupResult.enrollmentDeadline)}</span>
                      </Space>
                    </Descriptions.Item>
                    <Descriptions.Item label="Hạn chọn tổ hợp môn">
                      <Space size={4}>
                        <CalendarClock size={14} />
                        <span>{formatDateTimeVi(lookupResult.choiceDeadline)}</span>
                      </Space>
                    </Descriptions.Item>
                    <Descriptions.Item label="Nguyện vọng tổ hợp đã lưu" span={2}>
                      Ưu tiên 1: <strong>{lookupResult.firstChoice || 'Chưa chọn'}</strong> · Ưu
                      tiên 2: <strong>{lookupResult.secondChoice || 'Chưa chọn'}</strong>
                      {lookupResult.assignedCombination
                        ? ` · Tổ hợp được xếp: ${lookupResult.assignedCombination}`
                        : ''}
                    </Descriptions.Item>
                  </Descriptions>

                  {lookupResult.confirmed && (
                    <Alert
                      type="success"
                      showIcon
                      icon={<CheckCircle2 size={16} />}
                      style={{ marginTop: 12 }}
                      message="Đã ghi nhận xác nhận ý định nhập học trực tuyến"
                      description="Phụ huynh vui lòng mang đủ 4 loại giấy tờ gốc đến bàn Giáo vụ đúng lịch tập trung để hoàn tất hồ sơ giấy chính thức."
                    />
                  )}
                </Card>

                {!lookupResult.canConfirm && !lookupResult.confirmed && (
                  <Alert
                    type="warning"
                    showIcon
                    message="Đã hết thời hạn xác nhận nhập học trực tuyến"
                    description="Cổng xác nhận trực tuyến đã đóng theo mốc thời gian quy định. Quý phụ huynh vui lòng liên hệ trực tiếp văn phòng Giáo vụ Trường THPT Phan Văn Hớn."
                  />
                )}

                {lookupResult.canConfirm && !lookupResult.confirmed && (
                  <Card
                    size="small"
                    title="Bước 1 — Xác nhận ý định nhập học trực tuyến"
                  >
                    <Space direction="vertical" size="small" style={{ width: '100%' }}>
                      <Typography.Text type="secondary">
                        Xác nhận ý định theo học lớp 10 tại Trường THPT Phan Văn Hớn trước thời hạn{' '}
                        {formatDateTimeVi(lookupResult.enrollmentDeadline)}.
                      </Typography.Text>
                      <Button
                        type="primary"
                        size="large"
                        icon={<CheckCircle2 size={16} />}
                        loading={confirmMutation.isPending}
                        onClick={() => confirmMutation.mutate()}
                      >
                        Xác nhận ý định nhập học
                      </Button>
                    </Space>
                  </Card>
                )}

                <Card size="small" title="Bảng chỉ tiêu các tổ hợp môn tự chọn lớp 10 (CT GDPT 2018)">
                  <Table<PublicOfferOption>
                    rowKey="combinationCode"
                    size="small"
                    bordered
                    pagination={false}
                    scroll={{ x: 640 }}
                    columns={offerColumns}
                    dataSource={lookupResult.offers ?? []}
                  />
                </Card>

                {lookupResult.canChoose && (
                  <Card
                    size="small"
                    title="Bước 2 — Đăng ký nguyện vọng tổ hợp môn (Ưu tiên 1 – 2)"
                  >
                    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                      <Row gutter={[12, 12]}>
                        <Col xs={24} md={12}>
                          <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                            Tổ hợp môn ưu tiên 1 (Nguyện vọng 1):
                          </Typography.Text>
                          <Select
                            aria-label="Chọn tổ hợp ưu tiên 1 công khai"
                            style={{ width: '100%' }}
                            value={firstChoice || undefined}
                            onChange={setFirstChoice}
                            options={(lookupResult.offers ?? []).map((c) => ({
                              value: c.combinationCode,
                              label: `${c.combinationCode} — ${formatCombinationName(c.combinationCode, c.combinationName)}`,
                            }))}
                          />
                        </Col>

                        <Col xs={24} md={12}>
                          <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                            Tổ hợp môn ưu tiên 2 (Dự phòng khi NV1 vượt chỉ tiêu):
                          </Typography.Text>
                          <Select
                            aria-label="Chọn tổ hợp ưu tiên 2 công khai"
                            style={{ width: '100%' }}
                            value={secondChoice || undefined}
                            onChange={setSecondChoice}
                            options={(lookupResult.offers ?? []).map((c) => ({
                              value: c.combinationCode,
                              label: `${c.combinationCode} — ${formatCombinationName(c.combinationCode, c.combinationName)}`,
                            }))}
                          />
                        </Col>
                      </Row>

                      <Row gutter={[12, 12]} align="bottom">
                        <Col xs={24} md={14}>
                          <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                            Chuyên đề / Yêu cầu đặc biệt (tùy chọn):
                          </Typography.Text>
                          <Select
                            allowClear
                            aria-label="Chọn chuyên đề hoặc yêu cầu đặc biệt công khai"
                            placeholder="Không có"
                            style={{ width: '100%' }}
                            value={specializationCode || undefined}
                            onChange={(val) => setSpecializationCode(val ?? '')}
                            options={SPECIALIZATION_OPTIONS}
                          />
                        </Col>
                        <Col xs={24} md={10}>
                          <Button
                            type="primary"
                            size="large"
                            block
                            icon={<Send size={15} />}
                            loading={choicesMutation.isPending}
                            onClick={handleSubmitChoices}
                          >
                            Lưu nguyện vọng tổ hợp
                          </Button>
                        </Col>
                      </Row>

                      {formError && <Alert type="error" showIcon message={formError} />}
                    </Space>
                  </Card>
                )}

                <Card size="small" title="Hướng dẫn chuẩn bị hồ sơ giấy nộp trực tiếp tại trường">
                  <ul style={{ margin: 0, paddingLeft: 20, color: '#334155', lineHeight: 1.7 }}>
                    <li>{CHECKLIST_ITEM_LABELS.transcript}</li>
                    <li>{CHECKLIST_ITEM_LABELS.birthCertificate}</li>
                    <li>{CHECKLIST_ITEM_LABELS.graduationCertificate}</li>
                    <li>{CHECKLIST_ITEM_LABELS.photo}</li>
                  </ul>
                </Card>
              </>
            )}
          </Space>
        </Card>
      </div>
    </div>
  );
};
