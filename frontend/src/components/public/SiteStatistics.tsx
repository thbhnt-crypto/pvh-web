import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportingApi } from '../../api/reporting';
import { authApi } from '../../api/auth';
export function SiteStatistics() {
  const q = useQuery({ queryKey: ['public-site-stats'], queryFn: reportingApi.stats, refetchInterval: 60000 });
  const { refetch } = q;
  useEffect(() => { let active = true; void authApi.getCsrf().then(() => active ? reportingApi.hit() : undefined).then(() => { if (active) void refetch(); }).catch(() => { /* Read statistics independently when counting is unavailable. */ }); return () => { active = false; }; }, [refetch]); // Daily deduplication is enforced on the server.
  if (q.error) return <p role="status">Thống kê truy cập tạm thời chưa tải được.</p>;
  if (!q.data) return <p>Đang tải thống kê truy cập…</p>;
  return <p>Lượt truy cập: {q.data.totalVisits.toLocaleString('vi-VN')} · Hôm nay: {q.data.todayVisits.toLocaleString('vi-VN')} · Đang trực tuyến (ước tính): {q.data.onlineCounterAvailable ? q.data.activeVisitors : 'chưa khả dụng'}</p>;
}
