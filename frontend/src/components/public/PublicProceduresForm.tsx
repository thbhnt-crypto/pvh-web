import React, { useState } from 'react';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { Card, Input, Select, Button, Alert, Tabs, Tag, Upload, Typography, Timeline } from 'antd';
import { Send, Search, CheckCircle2, AlertCircle } from 'lucide-react';
import { publicApi } from '../../api/public';
import type { PublicProcedureFormData, PublicProcedureResponse } from '../../types/content';
import { DepartmentSuggestion } from './DepartmentSuggestion';

const PROCEDURE_TYPE_LABELS: Record<string, string> = {
  XIN_CAP_BAN_SAO: 'Xin cấp bản sao học bạ / bằng cấp',
  XIN_CHUYEN_TRUONG: 'Xin chuyển trường',
  XIN_XAC_NHAN: 'Xin giấy xác nhận học sinh',
  XIN_NGHI_HOC_TAM_THOI: 'Xin bảo lưu / nghỉ học tạm thời',
  PHUC_KHAO: 'Đơn phúc khảo bài thi',
  CONTACT: 'Liên hệ / Góp ý công dân',
  GOP_Y: 'Góp ý / Phản ánh',
};

export const PublicProceduresForm: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'submit' | 'lookup'>('submit');

  // React Hook Form for submission
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PublicProcedureFormData>({
    defaultValues: {
      fullName: '',
      studentCode: '',
      studentClass: '',
      phone: '',
      email: '',
      procedureType: 'XIN_CAP_BAN_SAO',
      reason: '',
    },
  });

  const reason = useWatch({ control, name: 'reason' });
  const [submitSuccess, setSubmitSuccess] = useState<PublicProcedureResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<Array<{ id: string; name: string }>>([]);
  const [uploading, setUploading] = useState(false);

  // Lookup state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<PublicProcedureResponse | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const onSubmit = async (data: PublicProcedureFormData) => {
    if (uploading) return;
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const res = await publicApi.submitProcedure({
        ...data,
        fullName: data.fullName.trim(),
        reason: data.reason.trim(),
        attachmentIds: attachments.map((f) => f.id),
      });
      setSubmitSuccess(res);
      setAttachments([]);
      reset();
    } catch (err: any) {
      // Honest error reporting: do NOT generate fake codes!
      setSubmitError(
        err?.message || 'Không thể gửi hồ sơ lên máy chủ. Vui lòng kiểm tra lại kết nối hoặc thử lại sau.'
      );
    }
  };

  const onLookup = async () => {
    const trimmed = lookupCode.trim().toUpperCase();
    if (!trimmed) {
      setLookupError('Vui lòng nhập mã hồ sơ cần tra cứu.');
      return;
    }

    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);

    try {
      const res = await publicApi.lookupProcedure(trimmed);
      if (res && res.requestCode) {
        setLookupResult(res);
      } else {
        setLookupError(`Không tìm thấy hồ sơ với mã "${trimmed}". Vui lòng kiểm tra lại.`);
      }
    } catch (err: any) {
      setLookupError(
        err?.message || `Không thể tra cứu hồ sơ "${trimmed}". Vui lòng thử lại sau.`
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return <Tag color="success">ĐÃ HOÀN THÀNH</Tag>;
      case 'PROCESSING':
        return <Tag color="processing">ĐANG THẨM ĐỊNH</Tag>;
      case 'REJECTED':
        return <Tag color="error">TỪ CHỐI</Tag>;
      case 'SUBMITTED':
        return <Tag color="default">ĐÃ GỬI HỒ SƠ</Tag>;
      default:
        return <Tag color="default">CHỜ TIẾP NHẬN</Tag>;
    }
  };

  return (
    <Card
      style={{
        borderRadius: 8,
        border: '1px solid #D9E1EA',
        boxShadow: '0 4px 12px rgba(23, 59, 91, 0.05)',
      }}
      styles={{ body: { padding: 28 } }}
    >
      <Tabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as any)}
        items={[
          {
            key: 'submit',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <Send size={16} /> Nộp hồ sơ trực tuyến
              </span>
            ),
            children: (
              <div style={{ maxWidth: 680, margin: '16px auto 0' }}>
                <div style={{ marginBottom: 20 }}>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
                    Đăng ký giải quyết thủ tục hành chính
                  </h3>
                  <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
                    Hệ thống một cửa hỗ trợ tiếp nhận hồ sơ trực tuyến dành cho phụ huynh và học sinh.
                  </p>
                </div>

                {submitSuccess && (
                  <Alert
                    type="success"
                    showIcon
                    icon={<CheckCircle2 size={24} />}
                    style={{ marginBottom: 24 }}
                    message="Nộp hồ sơ thành công"
                    description={
                      <div>
                        <p style={{ margin: '6px 0' }}>
                          Mã hồ sơ của bạn là: <Typography.Text strong copyable style={{ overflowWrap: 'anywhere' }}>{submitSuccess.requestCode}</Typography.Text>
                        </p>
                        <p style={{ margin: '6px 0', fontSize: '13px', color: '#475569' }}>
                          Hãy lưu mã bí mật này để tra cứu tiến độ. Người có mã sẽ đọc được phản hồi hồ sơ.
                        </p>
                        <Button
                          size="small"
                          type="link"
                          onClick={() => {
                            setLookupCode(submitSuccess.requestCode);
                            setActiveTab('lookup');
                          }}
                        >
                          → Chuyển sang tab tra cứu mã này
                        </Button>
                      </div>
                    }
                  />
                )}

                {submitError && (
                  <Alert
                    type="error"
                    showIcon
                    icon={<AlertCircle size={20} />}
                    style={{ marginBottom: 24 }}
                    message="Lỗi khi nộp hồ sơ"
                    description={submitError}
                  />
                )}

                <form onSubmit={handleSubmit(onSubmit)} noValidate>
                  {/* Procedure Type */}
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B' }}>
                      Loại thủ tục đề nghị <span style={{ color: '#E02424' }}>*</span>
                    </label>
                    <Controller
                      name="procedureType"
                      control={control}
                      rules={{ required: 'Vui lòng chọn loại thủ tục' }}
                      render={({ field }) => (
                        <Select
                          {...field}
                          size="large"
                          style={{ width: '100%' }}
                          options={[
                            { value: 'XIN_CAP_BAN_SAO', label: 'Xin cấp bản sao học bạ / Giấy chứng nhận tốt nghiệp' },
                            { value: 'XIN_CHUYEN_TRUONG', label: 'Xin chuyển trường (Chuyển đi / Chuyển đến)' },
                            { value: 'XIN_XAC_NHAN', label: 'Xin xác nhận đang là học sinh nhà trường' },
                            { value: 'XIN_NGHI_HOC_TAM_THOI', label: 'Xin bảo lưu kết quả / Nghỉ học tạm thời' },
                            { value: 'CONTACT', label: 'Liên hệ / Phản ánh / Góp ý' },
                          ]}
                        />
                      )}
                    />
                  </div>

                  {/* Full Name */}
                  <div style={{ marginBottom: 16 }}>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B' }}>
                      Họ và tên người nộp / Học sinh <span style={{ color: '#E02424' }}>*</span>
                    </label>
                    <Controller
                      name="fullName"
                      control={control}
                      rules={{
                        required: 'Vui lòng nhập họ và tên',
                        minLength: { value: 2, message: 'Họ và tên tối thiểu 2 ký tự' },
                        validate: (v) =>
                          (v ?? '').trim().length >= 2 ||
                          'Họ và tên tối thiểu 2 ký tự (không chỉ gồm khoảng trắng)',
                      }}
                      render={({ field }) => (
                        <Input
                          {...field}
                          size="large"
                          placeholder="Ví dụ: Nguyễn Văn An"
                          status={errors.fullName ? 'error' : ''}
                        />
                      )}
                    />
                    {errors.fullName && (
                      <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
                        {errors.fullName.message}
                      </span>
                    )}
                  </div>

                  {/* Student Code & Class */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16, marginBottom: 16 }}>
                    <div>
                      <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B' }}>
                        Mã số học sinh (nếu có)
                      </label>
                      <Controller
                        name="studentCode"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} size="large" maxLength={32} placeholder="Ví dụ: PVH1201" />
                        )}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B' }}>
                        Lớp học
                      </label>
                      <Controller
                        name="studentClass"
                        control={control}
                        render={({ field }) => (
                          <Input {...field} size="large" maxLength={32} placeholder="Ví dụ: 12A1" />
                        )}
                      />
                    </div>
                  </div>

                  {/* Phone & Email */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 16, marginBottom: 16 }}>
                    <div>
                      <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B' }}>
                        Số điện thoại liên hệ <span style={{ color: '#E02424' }}>*</span>
                      </label>
                      <Controller
                        name="phone"
                        control={control}
                        rules={{
                          required: 'Vui lòng nhập số điện thoại',
                          pattern: {
                            value: /^[0-9]{10,11}$/,
                            message: 'Số điện thoại gồm 10 hoặc 11 chữ số',
                          },
                        }}
                        render={({ field }) => (
                          <Input
                            {...field}
                            size="large"
                            placeholder="Ví dụ: 0912345678"
                            status={errors.phone ? 'error' : ''}
                          />
                        )}
                      />
                      {errors.phone && (
                        <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
                          {errors.phone.message}
                        </span>
                      )}
                    </div>
                    <div>
                      <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B' }}>
                        Email nhận thông báo
                      </label>
                      <Controller
                        name="email"
                        control={control}
                        rules={{
                          pattern: {
                            value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                            message: 'Địa chỉ email không hợp lệ',
                          },
                        }}
                        render={({ field }) => (
                          <Input
                            {...field}
                            size="large"
                            placeholder="nguyenvanan@gmail.com"
                            status={errors.email ? 'error' : ''}
                          />
                        )}
                      />
                      {errors.email && (
                        <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
                          {errors.email.message}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Reason / Details */}
                  <div style={{ marginBottom: 24 }}>
                    <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B' }}>
                      Nội dung chi tiết yêu cầu <span style={{ color: '#E02424' }}>*</span>
                    </label>
                    <Controller
                      name="reason"
                      control={control}
                      rules={{
                        required: 'Vui lòng nhập lý do hoặc nội dung chi tiết',
                        minLength: { value: 10, message: 'Nội dung tối thiểu 10 ký tự' },
                        validate: (v) =>
                          (v ?? '').trim().length >= 10 ||
                          'Nội dung tối thiểu 10 ký tự (không chỉ gồm khoảng trắng)',
                      }}
                      render={({ field }) => (
                        <Input.TextArea
                          {...field}
                          rows={4} maxLength={4000} showCount
                          placeholder="Mô tả cụ thể mục đích xin cấp giấy tờ hoặc tình huống chuyển trường..."
                          status={errors.reason ? 'error' : ''}
                        />
                      )}
                    />
                    {errors.reason && (
                      <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
                        {errors.reason.message}
                      </span>
                    )}
                  </div>

                  <div style={{ marginBottom: 20 }}>
                    <DepartmentSuggestion text={reason || ''} />
                    <Upload accept="application/pdf,image/png,image/jpeg" showUploadList={false} disabled={uploading || isSubmitting || attachments.length >= 5} beforeUpload={file => {
                      setUploading(true); setSubmitError(null);
                      void publicApi.uploadProcedureFile(file).then(f => setAttachments(previous => [...previous, f])).catch((e: unknown) => setSubmitError(e instanceof Error ? e.message : 'Tải tệp thất bại')).finally(() => setUploading(false));
                      return false;
                    }}><Button loading={uploading} disabled={attachments.length >= 5}>Đính kèm PDF / ảnh</Button></Upload>
                    <div style={{ fontSize: 13, marginTop: 4 }}>Tối đa 5 tệp, 10 MB/tệp.</div>
                    {attachments.map(f => <Tag key={f.id} closable={!isSubmitting} onClose={() => setAttachments(previous => previous.filter(p => p.id !== f.id))}>{f.name}</Tag>)}
                  </div>
                  <Button
                    type="primary"
                    size="large"
                    htmlType="submit"
                    loading={isSubmitting}
                    disabled={uploading}
                    icon={<Send size={18} />}
                    style={{
                      backgroundColor: '#173B5B',
                      borderColor: '#173B5B',
                      width: '100%',
                      fontWeight: 700,
                    }}
                  >
                    {isSubmitting ? 'Đang gửi hồ sơ...' : 'Xác nhận nộp hồ sơ'}
                  </Button>
                </form>
              </div>
            ),
          },
          {
            key: 'lookup',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <Search size={16} /> Tra cứu tiến độ hồ sơ
              </span>
            ),
            children: (
              <div style={{ maxWidth: 600, margin: '16px auto 0' }}>
                <div style={{ marginBottom: 20 }}>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
                    Tra cứu tình trạng hồ sơ bằng mã bảo mật
                  </h3>
                  <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
                    Nhập đúng mã hồ sơ đã được cấp khi nộp đơn để kiểm tra tiến độ thụ lý của nhà trường.
                  </p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
                  <Input
                    size="large"
                    placeholder="Dán đầy đủ mã HS- đã nhận khi nộp"
                    maxLength={51} aria-label="Mã hồ sơ bí mật"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value)}
                    onPressEnter={onLookup}
                  />
                  <Button
                    type="primary"
                    size="large"
                    icon={<Search size={18} />}
                    onClick={onLookup}
                    loading={lookupLoading}
                    style={{ backgroundColor: '#173B5B', borderColor: '#173B5B', fontWeight: 600 }}
                  >
                    Tra cứu
                  </Button>
                </div>

                {lookupError && (
                  <Alert
                    type="warning"
                    showIcon
                    icon={<AlertCircle size={20} />}
                    style={{ marginBottom: 20 }}
                    message="Thông báo tra cứu"
                    description={lookupError}
                  />
                )}

                {lookupResult && (
                  <div
                    style={{
                      border: '1px solid #D9E1EA',
                      borderRadius: 6,
                      padding: 20,
                      backgroundColor: '#F8FAFC',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                      <h4 style={{ margin: 0, fontSize: '16px', color: '#173B5B', fontWeight: 700, overflowWrap: 'anywhere', minWidth: 0 }}>
                        Mã hồ sơ: {lookupResult.requestCode}
                      </h4>
                      {getStatusBadge(lookupResult.status)}
                    </div>

                    <div style={{ fontSize: '14px', lineHeight: 1.8, color: '#334155' }}>
                      <div>
                        <strong>Thủ tục:</strong>{' '}
                        {PROCEDURE_TYPE_LABELS[lookupResult.procedureType] ??
                          lookupResult.procedureType}
                      </div>
                      <div><strong>Thời điểm tiếp nhận:</strong> {new Date(lookupResult.submittedAt).toLocaleString('vi-VN')}</div>
                      <div><strong>Cán bộ được phân công:</strong> {lookupResult.assignedToName || 'Chưa phân công'}</div>
                      <div><strong>Ngày hẹn trả kết quả:</strong> {lookupResult.appointmentDate ? new Date(`${lookupResult.appointmentDate}T00:00:00`).toLocaleDateString('vi-VN') : 'Chưa có ngày hẹn'}</div>
                      {lookupResult.note && (
                        <div style={{ marginTop: 8, padding: 10, backgroundColor: '#FFFFFF', borderRadius: 4, border: '1px solid #E2E8F0' }}>
                          <strong>Ghi chú từ Văn phòng Nhà trường:</strong> {lookupResult.note}
                        </div>
                      )}
                      {!!lookupResult.history?.length && <><h4>Lịch sử xử lý hồ sơ</h4><Timeline items={lookupResult.history.map(event => ({ children: <div style={{ overflowWrap: 'anywhere' }}>
                        <div>{new Date(event.createdAt).toLocaleString('vi-VN')} · {event.status === 'SUBMITTED' ? 'Đã gửi hồ sơ' : getStatusBadge(event.status)}</div>
                        <p style={{ whiteSpace: 'pre-wrap', margin: '4px 0' }}>{event.note}</p>
                        {event.appointmentDate && <div>Hẹn trả kết quả: {new Date(`${event.appointmentDate}T00:00:00`).toLocaleDateString('vi-VN')}</div>}
                      </div> }))} /></>}
                    </div>
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />
    </Card>
  );
};
