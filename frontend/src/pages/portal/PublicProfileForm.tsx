import { App, Alert, Button, Card, Form, Input, Space, Switch } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { leadershipApi } from '../../api/leadership';
import type { LeadershipProfile } from '../../api/leadership';
import { AsyncStateView } from '../../components/common/AsyncStateView';
export function PublicProfileForm() {
  const cache=useQueryClient(); const { message }=App.useApp();
  const [form]=Form.useForm<LeadershipProfile>();
  const q=useQuery({ queryKey: ['leadership','own'], queryFn: leadershipApi.own });
  const save=useMutation({ mutationFn: leadershipApi.save, onSuccess: data => { cache.setQueryData(['leadership','own'],data); void cache.invalidateQueries({ queryKey: ['public','leadership'] }); void message.success(data.published?'Đã cập nhật hồ sơ công vụ công khai':'Đã lưu hồ sơ công vụ ở trạng thái ẩn'); } });
  return <Card title="Hồ sơ công vụ BGH trên cổng công khai" style={{ marginTop: 24 }}>
    <p>Chỉ các trường dưới đây được công bố khi bật hiển thị. Email và điện thoại tài khoản không tự đưa lên trang công khai.</p>
    <AsyncStateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}>{q.data && <Form form={form} key={q.data.version} layout="vertical" initialValues={q.data} disabled={save.isPending} onFinish={values => { if(!save.isPending) save.mutate({ ...values,version:q.data!.version }); }}>
      <Form.Item name="displayName" label="Tên hiển thị công khai" rules={[{ required:true,whitespace:true }]}><Input maxLength={128} /></Form.Item>
      <Form.Item name="title" label="Chức danh công vụ" rules={[{ required:true,whitespace:true }]}><Input maxLength={128} /></Form.Item>
      <Form.Item name="publicEmail" label="Email công vụ công khai" rules={[{ type:'email' }]}><Input maxLength={255} /></Form.Item>
      <Form.Item name="publicPhone" label="Điện thoại công vụ công khai" rules={[{ pattern:/^[0-9+(). -]{0,32}$/,message:'Chỉ nhập số và ký hiệu điện thoại thông dụng' }]}><Input maxLength={32} /></Form.Item>
      <Form.Item name="officeHours" label="Lịch tiếp / thông tin liên hệ công vụ"><Input.TextArea rows={3} maxLength={1000} /></Form.Item>
      <Form.Item name="published" label="Hiển thị hồ sơ trên trang Giới thiệu" valuePropName="checked"><Switch /></Form.Item>
      {save.error && <Alert type="error" message={save.error.message} style={{ marginBottom:16 }} />}
      <Space wrap><Button htmlType="submit" type="primary" loading={save.isPending}>Lưu hồ sơ công vụ</Button><Button disabled={save.isPending} onClick={() => { void q.refetch().then(result => { if(result.data) form.setFieldsValue(result.data); }); }}>Tải lại hồ sơ công vụ</Button></Space>
    </Form>}</AsyncStateView>
  </Card>;
}
