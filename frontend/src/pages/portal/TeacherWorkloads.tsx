import { useState } from 'react';
import { Alert, App, Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Space, Table, Tag } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { reportingApi, type TeacherLoad } from '../../api/reporting';
import { AsyncStateView } from '../../components/common/AsyncStateView';

function today() { return new Date().toLocaleDateString('en-CA', { timeZone:'Asia/Ho_Chi_Minh' }); }
function weekCaption(value:string) {
  const start=new Date(`${value||today()}T12:00:00`); start.setDate(start.getDate()-(start.getDay()+6)%7);
  const end=new Date(start); end.setDate(end.getDate()+6);
  return `${start.toLocaleDateString('vi-VN')} – ${end.toLocaleDateString('vi-VN')}`;
}
const statuses={ UNCONFIGURED:'Chưa cài định mức',UNDER:'Thiếu so với định mức',ON_TARGET:'Đủ định mức',OVER:'Vượt định mức' };
export function TeacherWorkloads({ academicYearId, startDate, endDate }: { academicYearId?:number; startDate?:string; endDate?:string }) {
  const cache=useQueryClient(); const { message }=App.useApp(); const [week,setWeek]=useState(today); const [editing,setEditing]=useState<TeacherLoad>();
  const [form]=Form.useForm<{ targetPeriods:number; minutesPerPeriod:number }>();
  const q=useQuery({ queryKey:['teacher-load',week,academicYearId],queryFn:() => reportingApi.teachers(week||undefined,academicYearId),enabled:!!academicYearId });
  const save=useMutation({ mutationFn:(v:{ targetPeriods:number; minutesPerPeriod:number }) => reportingApi.saveWorkload(editing!.id,editing!.academicYearId!,{ ...v,version:editing!.targetVersion }),onSuccess:() => { setEditing(undefined); void cache.invalidateQueries({ queryKey:['teacher-load'] }); void message.success('Đã lưu định mức cho năm học đã chọn'); } });
  const clear=useMutation({ mutationFn:(r:TeacherLoad) => reportingApi.clearWorkload(r.id,r.academicYearId!,r.targetVersion),onSuccess:() => { void cache.invalidateQueries({ queryKey:['teacher-load'] }); void message.success('Đã bỏ định mức, giữ trạng thái chưa cấu hình'); } });
  return <Card title="Lịch dạy theo tuần">
    <Space wrap style={{ marginBottom:12 }}><label>Ngày trong tuần <Input aria-label="Ngày trong tuần báo cáo lịch dạy" type="date" value={week} min={startDate} max={endDate} onChange={e => setWeek(e.target.value)} style={{ width:180 }} /></label><Button onClick={() => setWeek(today())}>Tuần hiện tại</Button><Button loading={q.isFetching} disabled={save.isPending||clear.isPending} onClick={() => { setEditing(undefined); void q.refetch(); }}>Tải lại lịch dạy / định mức</Button></Space>
    <p>Tuần Thứ Hai – Chủ nhật: {weekCaption(week)}. Tổng hợp lịch theo ngày đã chọn; định mức theo năm học phía trên.</p>
    <p>Tiết quy đổi = tổng phút đã lên lịch / số phút một tiết do nhà trường cấu hình. Chưa cài định mức thì chưa đánh giá thiếu/vượt. Đây là lịch dự kiến, không xác nhận thực dạy hoặc tự áp dụng quy định pháp lý.</p>
    {clear.error && <Alert type="error" message={clear.error.message} />}
    <AsyncStateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}><Table aria-label="Lịch dạy theo tuần" rowKey="id" dataSource={q.data} scroll={{ x:1200 }} columns={[
      { title:'Giáo viên',dataIndex:'fullName' }, { title:'Tổ / Phòng ban',render:(_,r) => r.departments||'Chưa gắn tổ' }, { title:'Buổi đã lên lịch',dataIndex:'periods' }, { title:'Tổng phút',dataIndex:'scheduledMinutes' },
      { title:'Tiết quy đổi',render:(_,r) => r.equivalentPeriods??'Chưa cấu hình' }, { title:'Định mức / tuần',render:(_,r) => r.targetPeriods===null?'Chưa cấu hình':`${r.targetPeriods} tiết × ${r.minutesPerPeriod} phút` },
      { title:'Chênh lệch tiết',render:(_,r) => r.difference===null?'—':`${r.difference>0?'+':''}${r.difference}` }, { title:'So với định mức',render:(_,r) => <Tag color={r.workloadStatus==='UNCONFIGURED'?'default':r.workloadStatus==='ON_TARGET'?'green':'orange'}>{statuses[r.workloadStatus]}</Tag> },
      { title:'Cấu hình',render:(_,r) => <Space direction="vertical"><Button disabled={!r.academicYearId||clear.isPending||save.isPending} onClick={() => { setEditing(r); save.reset(); form.resetFields(); form.setFieldsValue({ targetPeriods:r.targetPeriods??undefined,minutesPerPeriod:r.minutesPerPeriod??undefined }); }}>Đặt định mức</Button>{r.targetPeriods!==null && <Popconfirm title="Bỏ định mức của giáo viên trong năm học này?" onConfirm={() => clear.mutate(r)}><Button danger disabled={clear.isPending||save.isPending}>Bỏ định mức</Button></Popconfirm>}</Space> },
    ]} /></AsyncStateView>
    <Modal title={`Định mức lịch dạy — ${editing?.fullName||''}`} open={!!editing} onCancel={() => { if(!save.isPending) setEditing(undefined); }} footer={null} destroyOnClose>
      <p>Cấu hình cho năm học đã chọn. Không dùng làm kết luận về định mức pháp định.</p>
      {save.error && <Alert type="error" message={save.error.message} />}
      <Form form={form} layout="vertical" disabled={save.isPending} onFinish={v => { if(!save.isPending) save.mutate(v); }}>
        <Form.Item name="targetPeriods" label="Số tiết mục tiêu mỗi tuần" rules={[{ required:true }]}><InputNumber min={0} max={200} step={0.1} precision={1} /></Form.Item>
        <Form.Item name="minutesPerPeriod" label="Số phút quy đổi một tiết" rules={[{ required:true }]}><InputNumber min={1} max={240} precision={0} /></Form.Item>
        <Button type="primary" htmlType="submit" loading={save.isPending}>Lưu định mức</Button>
      </Form>
    </Modal>
  </Card>;
}
