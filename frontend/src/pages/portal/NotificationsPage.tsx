import { useState } from 'react';
import { App, Badge, Button, Card, Empty, List, Pagination, Popover, Select, Space, Tag } from 'antd';
import { Bell } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { reportingApi as api, noticeDestination, type Notice } from '../../api/reporting';
import { AsyncStateView } from '../../components/common/AsyncStateView';

function NoticeList({ notices, refresh }: { notices: Notice[]; refresh: () => void }) {
  const { message } = App.useApp(); const navigate = useNavigate();
  const open = async (n: Notice) => { try { await api.read(n.id); refresh(); const target = noticeDestination(n.targetPath); if (target) navigate(target); } catch (e) { void message.error((e as Error).message); } };
  return <List locale={{ emptyText: <Empty description="Chưa có thông báo" /> }} dataSource={notices} renderItem={n => <List.Item actions={[<Button key="read" onClick={() => void open(n)}>{n.readAt ? 'Mở' : 'Đánh dấu đã đọc / Mở'}</Button>]}><List.Item.Meta title={<>{!n.readAt && <Tag color="blue">Mới</Tag>}{n.title}</>} description={<><p>{n.body}</p><time>{new Date(n.createdAt).toLocaleString('vi-VN')}</time></>} /></List.Item>} />;
}
export function NotificationBell() {
  const [open, setOpen] = useState(false); const qc = useQueryClient();
  const count = useQuery({ queryKey: ['notifications', 'count'], queryFn: api.unread, refetchInterval: 30000 });
  const recent = useQuery({ queryKey: ['notifications', 'recent'], queryFn: () => api.inbox(1, undefined, 5), enabled: open });
  return <Popover open={open} onOpenChange={setOpen} trigger="click" title="Thông báo" content={<div style={{ width: 'min(440px, 80vw)' }}><AsyncStateView loading={recent.isLoading} error={recent.error}><NoticeList notices={recent.data?.data || []} refresh={() => void qc.invalidateQueries({ queryKey: ['notifications'] })} /></AsyncStateView><Link to="/portal/thong-bao" onClick={() => setOpen(false)}>Xem toàn bộ thông báo</Link></div>}><Badge count={count.data?.count} overflowCount={99}><Button aria-label={count.error ? 'Thông báo: chưa tải được số chưa đọc' : 'Mở thông báo'} icon={<Bell size={19} />} style={{ minWidth: 40, minHeight: 40 }} /></Badge></Popover>;
}
export function NotificationsPage() {
  const [page, setPage] = useState(1); const [unread, setUnread] = useState<boolean>(); const [busy, setBusy] = useState(false); const qc = useQueryClient(); const { message } = App.useApp();
  const q = useQuery({ queryKey: ['notifications', 'inbox', page, unread], queryFn: () => api.inbox(page, unread), refetchInterval: 30000 });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['notifications'] });
  return <Card title="Hộp thông báo cá nhân"><Space wrap><Select aria-label="Lọc thông báo" value={unread === undefined ? 'all' : String(unread)} options={[{ value: 'all', label: 'Tất cả' }, { value: 'true', label: 'Chưa đọc' }, { value: 'false', label: 'Đã đọc' }]} onChange={v => { setUnread(v === 'all' ? undefined : v === 'true'); setPage(1); }} /><Button loading={busy} onClick={async () => { if (busy) return; setBusy(true); try { await api.readAll(); refresh(); } catch (e) { void message.error((e as Error).message); } finally { setBusy(false); } }}>Đánh dấu tất cả đã đọc</Button></Space><AsyncStateView loading={q.isLoading} error={q.error}><NoticeList notices={q.data?.data || []} refresh={refresh} /><Pagination current={page} pageSize={20} total={q.data?.meta.totalElements} onChange={setPage} showSizeChanger={false} /></AsyncStateView></Card>;
}
