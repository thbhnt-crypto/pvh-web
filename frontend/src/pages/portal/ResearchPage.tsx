import { useRef, useState } from 'react';
import { Alert, App, Button, Card, Checkbox, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { AsyncStateView } from '../../components/common/AsyncStateView';

const labels = ['TUYEN_SINH', 'GIAO_VU', 'CHUYEN_CAN', 'CHUYEN_MON', 'THU_VIEN', 'VAN_PHONG', 'BAN_GIAM_HIEU', 'TAI_KHOAN'];
const INTENT_LABELS: Record<string, string> = {
  TUYEN_SINH: 'Tuyển sinh',
  GIAO_VU: 'Giáo vụ',
  CHUYEN_CAN: 'Chuyên cần',
  CHUYEN_MON: 'Chuyên môn',
  THU_VIEN: 'Thư viện',
  VAN_PHONG: 'Văn phòng',
  BAN_GIAM_HIEU: 'Ban Giám hiệu',
  TAI_KHOAN: 'Tài khoản',
};
const FEEDBACK_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
};

interface Model {
  version: string;
  variant: string;
  seed: number;
  macroF1: number;
  validationMacroF1: number;
  averageForgetting: number;
  mlpP95Ms: number;
  checkpointBytes: number;
  oodRejection: number;
  idRejection: number;
  optimizerSteps: number[];
  selectedOnValidation: boolean;
  phases: { accuracy: number; macroF1: number; classAccuracy: (number | null)[]; confusionMatrix: number[][] }[];
}

interface Feedback {
  id: number;
  user_id: number;
  helpful: boolean;
  notes: string | null;
  training_text: string | null;
  consent: boolean;
  label: string | null;
  group_id: string | null;
  status: string;
}

export function ResearchPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Model>();
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [review, setReview] = useState<Feedback>();
  const [busy, setBusy] = useState(false);
  const [contributing, setContributing] = useState(false);
  const reviewLock = useRef(false);
  const contributeLock = useRef(false);
  const [form] = Form.useForm();
  const [contributeForm] = Form.useForm();

  const models = useQuery({
    queryKey: ['research-models'],
    queryFn: () => apiClient.get<{ models: Model[]; datasetReady: boolean }>('/ai/research/models'),
    retry: false,
  });
  const releases = useQuery({
    queryKey: ['research-releases'],
    queryFn: () => apiClient.get<{ version: string; active: boolean; activated_at: string }[]>('/ai/research/releases'),
    retry: false,
  });
  const feedback = useQuery({
    queryKey: ['research-feedback', status, page],
    queryFn: () => apiClient.get<Feedback[]>('/ai/research/feedback', { params: { status, page } }),
    retry: false,
  });

  const activate = async (version: string) => {
    try {
      await apiClient.post(`/ai/research/models/${version}/activate`);
      void qc.invalidateQueries({ queryKey: ['research-releases'] });
      void message.success('Đã kích hoạt phiên bản');
    } catch (e) {
      void message.error((e as Error).message);
    }
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <h1>Nghiên cứu định tuyến đa nhịp</h1>
      <Alert
        type="info"
        message="Mục tiêu điểm F1 trung bình vĩ mô ≥ 0,80; chưa có số đo thì chưa đạt nghiệm thu. Chọn mô hình và ngưỡng bằng tập kiểm định; báo cáo kiểm thử chỉ phục vụ đánh giá. Mô hình chỉ gợi ý, người dùng quyết định bộ phận."
      />
      <Card title="Bảy đối chứng · ba hạt giống ngẫu nhiên">
        <AsyncStateView
          loading={models.isLoading}
          error={models.error}
          empty={!models.data?.models.length}
          emptyMessage="Chưa có thực nghiệm được đo. Cần bộ 1.200 mẫu + 120 mẫu ngoài miền đã duyệt, bộ mã hóa cục bộ và chạy quy trình thực nghiệm."
        >
          <Table<Model> rowKey="version" dataSource={models.data?.models} scroll={{ x: 1200 }} columns={[
            { title: 'Cấu hình', dataIndex: 'variant' },
            { title: 'Hạt giống', dataIndex: 'seed' },
            { title: 'F1 kiểm định', render: (_, r) => r.validationMacroF1.toFixed(3) },
            { title: 'F1 kiểm thử', render: (_, r) => r.macroF1.toFixed(3) },
            { title: 'Độ quên TB', render: (_, r) => r.averageForgetting.toFixed(3) },
            { title: 'Độ trễ p95 (ms)', render: (_, r) => r.mlpP95Ms.toFixed(2) },
            { title: 'Dung lượng', render: (_, r) => `${(r.checkpointBytes / 1024).toFixed(0)} KB` },
            {
              title: 'Thao tác',
              render: (_, r) => (
                <Space>
                  <Button onClick={() => setSelected(r)}>Chi tiết</Button>
                  {r.selectedOnValidation && (
                    <Popconfirm title="Kích hoạt phiên bản đã chọn qua kiểm định?" onConfirm={() => activate(r.version)}>
                      <Button type="primary">Kích hoạt</Button>
                    </Popconfirm>
                  )}
                </Space>
              ),
            },
          ]} />
        </AsyncStateView>
      </Card>
      <Card title="Phiên bản đã duyệt / Khôi phục">
        <AsyncStateView loading={releases.isLoading} error={releases.error}>
          <Table rowKey="version" scroll={{ x: 520 }} dataSource={releases.data} columns={[
            { title: 'Phiên bản', dataIndex: 'version' },
            { title: 'Thời gian', dataIndex: 'activated_at' },
            {
              title: 'Trạng thái',
              render: (_, r) => r.active ? <Tag color="green">Đang dùng</Tag> : (
                <Popconfirm title="Khôi phục phiên bản đã duyệt này?" onConfirm={() => activate(r.version)}>
                  <Button>Khôi phục</Button>
                </Popconfirm>
              ),
            },
          ]} />
        </AsyncStateView>
      </Card>
      <Card title="Duyệt phản hồi và nhãn">
        <Select
          aria-label="Trạng thái phản hồi"
          style={{ width: 180, marginBottom: 12 }}
          value={status}
          options={Object.entries(FEEDBACK_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          onChange={v => { setStatus(v); setPage(1); }}
        />
        <AsyncStateView loading={feedback.isLoading} error={feedback.error}>
          <Table rowKey="id" scroll={{ x: 900 }} dataSource={feedback.data} pagination={false} columns={[
            { title: 'ID', dataIndex: 'id' },
            { title: 'Góp ý', dataIndex: 'notes' },
            { title: 'Văn bản tự nguyện', dataIndex: 'training_text' },
            { title: 'Đồng thuận', render: (_, r) => r.consent ? 'Có' : 'Không' },
            { title: 'Nhãn', render: (_, r) => r.label ? (INTENT_LABELS[r.label] ?? r.label) : '—' },
            { title: 'Nhóm', dataIndex: 'group_id' },
            { title: 'Thao tác', render: (_, r) => r.status === 'PENDING' && <Button onClick={() => { setReview(r); form.resetFields(); }}>Duyệt</Button> },
          ]} />
          <Space wrap style={{ marginTop: 12 }}>
            <Button disabled={page === 1} onClick={() => setPage(p => p - 1)}>Trang trước</Button>
            <span>Trang {page}</span>
            <Button disabled={(feedback.data?.length || 0) < 50} onClick={() => setPage(p => p + 1)}>Trang sau</Button>
            <Button onClick={async () => { try { const rows = await apiClient.get('/ai/research/approved-feedback'); const url = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'approved-feedback.json'; a.click(); URL.revokeObjectURL(url); } catch (e) { void message.error((e as Error).message); } }}>
              Xuất dữ liệu đã duyệt
            </Button>
          </Space>
        </AsyncStateView>
      </Card>
      <Card title="Góp dữ liệu tình huống tự nguyện">
        <p>Chỉ nhập câu tình huống tổng hợp, không có tên, số điện thoại, mã học sinh hoặc hồ sơ thật. Dữ liệu sẽ chờ người khác duyệt và không tự huấn luyện.</p>
        <Form
          form={contributeForm}
          layout="vertical"
          onFinish={async v => {
            if (contributeLock.current) return;
            contributeLock.current = true;
            setContributing(true);
            try {
              await apiClient.post('/ai/feedback', { ...v, trainingText: v.trainingText.trim(), helpful: true });
              contributeForm.resetFields();
              void message.success('Đã gửi tình huống chờ duyệt');
            } catch (e) {
              void message.error((e as Error).message);
            } finally {
              contributeLock.current = false;
              setContributing(false);
            }
          }}
        >
          <Form.Item name="trainingText" label="Tình huống" rules={[{ required: true, whitespace: true, max: 1000, message: 'Vui lòng nhập nội dung tình huống hợp lệ' }]}>
            <Input.TextArea maxLength={1000} />
          </Form.Item>
          <Form.Item name="consent" valuePropName="checked" rules={[{ validator: (_, v) => v ? Promise.resolve() : Promise.reject(new Error('Cần đồng ý trước khi gửi')) }]}>
            <Checkbox>Đồng ý dùng nội dung này làm dữ liệu nghiên cứu sau khi duyệt</Checkbox>
          </Form.Item>
          <Button htmlType="submit" type="primary" loading={contributing}>Gửi</Button>
        </Form>
      </Card>
      <Modal title="Duyệt phản hồi" open={!!review} onCancel={() => setReview(undefined)} onOk={() => form.submit()} confirmLoading={busy}>
        <Form
          form={form}
          layout="vertical"
          onFinish={async values => {
            if (!review || reviewLock.current) return;
            reviewLock.current = true;
            setBusy(true);
            try {
              await apiClient.post(`/ai/research/feedback/${review.id}/review`, { ...values, notes: values.notes.trim() });
              setReview(undefined);
              void qc.invalidateQueries({ queryKey: ['research-feedback'] });
            } catch (e) {
              void message.error((e as Error).message);
            } finally {
              reviewLock.current = false;
              setBusy(false);
            }
          }}
        >
          <p>{review?.training_text || review?.notes}</p>
          <Form.Item name="status" label="Quyết định" rules={[{ required: true }]}>
            <Select options={[{ value: 'APPROVED', label: 'Duyệt vào dữ liệu' }, { value: 'REJECTED', label: 'Không dùng để học' }]} />
          </Form.Item>
          <Form.Item name="label" label="Nhãn ý định">
            <Select allowClear options={labels.map(value => ({ value, label: INTENT_LABELS[value] ?? value }))} />
          </Form.Item>
          <Form.Item name="groupId" label="Mã nhóm tình huống (các cách diễn đạt dùng chung mã)"><Input maxLength={128} /></Form.Item>
          <Form.Item name="notes" label="Ghi chú kiểm tra dữ liệu và quyền riêng tư" rules={[{ required: true, whitespace: true, max: 2000, message: 'Vui lòng nhập ghi chú kiểm duyệt' }]}>
            <Input.TextArea maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>
      <Modal title={selected?.version} open={!!selected} width={1000} footer={null} onCancel={() => setSelected(undefined)}>
        {selected && (
          <>
            <p>Từ chối ngoài miền: {(selected.oodRejection * 100).toFixed(1)}% · Từ chối trong miền: {(selected.idRejection * 100).toFixed(1)}% · Bước tối ưu: {selected.optimizerSteps.join(' / ')}</p>
            <h3>Diễn biến sau từng đợt</h3>
            <Table rowKey="phase" scroll={{ x: 560 }} pagination={false} dataSource={selected.phases.map((p, i) => ({ ...p, phase: i }))} columns={[
              { title: 'Đợt', dataIndex: 'phase' },
              { title: 'Độ chính xác', render: (_, r) => r.accuracy.toFixed(3) },
              { title: 'F1 vĩ mô (8 đầu ra)', render: (_, r) => r.macroF1.toFixed(3) },
              { title: 'Chính xác theo nhóm', render: (_, r) => r.classAccuracy.map(v => v === null ? '—' : v.toFixed(2)).join(' / ') },
            ]} />
            <h3>Ma trận nhầm lẫn sau đợt cuối</h3>
            <Table scroll={{ x: 900 }} rowKey="label" pagination={false} dataSource={selected.phases[2].confusionMatrix.map((row, i) => ({ label: INTENT_LABELS[labels[i]] ?? labels[i], ...Object.fromEntries(row.map((v, j) => [String(j), v])) }))} columns={[
              { title: 'Thật / Dự đoán', dataIndex: 'label' },
              ...labels.map((label, i) => ({ title: INTENT_LABELS[label] ?? label, dataIndex: String(i) })),
            ]} />
          </>
        )}
      </Modal>
    </Space>
  );
}
