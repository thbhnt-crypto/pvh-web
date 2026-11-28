import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Select, Space, Statistic, Table } from 'antd';
import { Link } from 'react-router-dom';
import { academicApi } from '../../api/academic';
import { reportingApi } from '../../api/reporting';
import { AsyncStateView } from '../../components/common/AsyncStateView';

const bands: Record<string, string> = { TOT: 'Tốt', KHA: 'Khá', DAT: 'Đạt', CAN_CO_GANG: 'Cần cố gắng', CHUA_CO_DIEM: 'Chưa có điểm công bố' };
export function PrincipalOverview() {
  const [selectedYear, setYear] = useState<number>();
  const [selectedTerm, setTerm] = useState<number>();
  const years = useQuery({ queryKey: ['academic-years'], queryFn: academicApi.years });
  const year = selectedYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const terms = useQuery({ queryKey: ['terms', year], queryFn: () => academicApi.terms(year!), enabled: !!year });
  const term = selectedTerm ?? terms.data?.find(t => t.isCurrent)?.id ?? terms.data?.[0]?.id;
  const overview = useQuery({ queryKey: ['principal-summary', term], queryFn: () => reportingApi.schoolSummary(term!), enabled: !!term });
  return <Card title="Bàn làm việc Ban giám hiệu" extra={<Button disabled={!term} loading={overview.isFetching} onClick={() => void overview.refetch()}>Tải lại</Button>}>
    <Space wrap style={{ marginBottom: 16, maxWidth: '100%' }}>
      <Select aria-label="Năm học tổng quan BGH" placeholder="Năm học" style={{ width: 210, maxWidth: '100%' }} value={year} loading={years.isLoading} options={years.data?.map(y => ({ value: y.id, label: y.name }))} onChange={v => { setYear(v); setTerm(undefined); }} />
      <Select aria-label="Học kỳ tổng quan BGH" placeholder="Học kỳ" style={{ width: 160, maxWidth: '100%' }} value={term} loading={terms.isFetching} options={terms.data?.map(t => ({ value: t.id, label: t.name }))} onChange={setTerm} />
      <Link to="/portal/bao-cao">Xem báo cáo chi tiết</Link>
    </Space>
    {years.error && <Alert type="error" message={years.error.message} />}
    {terms.error && <Alert type="error" message={terms.error.message} />}
    {!term && !years.isLoading && !terms.isFetching && <Alert type="info" message="Chưa có học kỳ để tổng hợp chuyên cần và kết quả học tập." />}
    {!!term && <AsyncStateView loading={overview.isLoading} error={overview.error} onRetry={() => void overview.refetch()}>
      {overview.data && <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <section aria-label="Tổng quan chuyên cần BGH">
          <h3>Chuyên cần — {overview.data.termName}, {overview.data.academicYearName}</h3>
          <Space wrap size="large">
            <Statistic title="Tỷ lệ có mặt" value={overview.data.attendance.presentRate ?? 'Chưa có lượt ghi nhận'} suffix={overview.data.attendance.presentRate === null ? undefined : '%'} />
            <Statistic title="Lượt đã ghi nhận" value={overview.data.attendance.recorded} />
            <Statistic title="Vắng không phép" value={overview.data.attendance.counts.UNEXCUSED_ABSENCE ?? 0} />
            <Statistic title="Chưa ghi nhận" value={overview.data.attendance.counts.UNRECORDED ?? 0} />
          </Space>
          <p>Tỷ lệ có mặt tính lượt đi học và đi trễ trên các lượt đã ghi nhận trong học kỳ; không coi ô chưa ghi nhận là vắng.</p>
        </section>
        <section aria-label="Tổng quan nhóm điểm BGH">
          <h3>Nhóm điểm học sinh — mô phỏng ({overview.data.studentCount} học sinh đang học)</h3>
          <p>Trung bình các môn có điểm đã công bố trong học kỳ; chưa có điểm được tách riêng. Công thức phục vụ đồ án, không thay xếp loại học bạ chính thức.</p>
          <Table size="small" rowKey="band" scroll={{ x: 320 }} pagination={false} dataSource={Object.entries(overview.data.quality).map(([band, count]) => ({ band, count }))} columns={[
            { title: 'Nhóm', render: (_, r) => bands[r.band] ?? r.band }, { title: 'Số học sinh', dataIndex: 'count' },
            { title: 'Tỷ lệ', render: (_, r) => overview.data!.studentCount ? `${Math.round(r.count / overview.data!.studentCount * 1000) / 10}%` : '—' },
          ]} />
        </section>
        <section aria-label="Nội dung chờ BGH duyệt">
          <h3>Nội dung chờ BGH duyệt ({overview.data.pendingArticleCount})</h3>
          <p>Toàn bộ bài viết và thông báo đang chờ duyệt, ưu tiên bản gửi trước; danh sách này không giới hạn theo học kỳ.</p>
          <Table size="small" rowKey="id" scroll={{ x: 650 }} pagination={false} dataSource={overview.data.pendingArticles} locale={{ emptyText: 'Không có nội dung chờ duyệt.' }} columns={[
            { title: 'Tiêu đề', dataIndex: 'title' }, { title: 'Loại', render: (_, r) => r.channel === 'ANNOUNCEMENT' ? 'Thông báo' : 'Bài viết' },
            { title: 'Tác giả', dataIndex: 'author' }, { title: 'Cập nhật', render: (_, r) => new Date(r.updatedAt).toLocaleString('vi-VN') },
            { title: 'Xử lý', render: (_, r) => <Link to={`/portal/noi-dung?article=${r.id}&status=IN_REVIEW`}>Mở duyệt</Link> },
          ]} />
          <Link to="/portal/noi-dung?status=IN_REVIEW">Xem tất cả nội dung chờ duyệt</Link>
          {overview.data.pendingArticleCount > 10 && <p>Đang hiển thị 10 nội dung đầu; mở danh sách đầy đủ để xem các nội dung còn lại.</p>}
        </section>
      </Space>}
    </AsyncStateView>}
  </Card>;
}
