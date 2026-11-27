import { useEffect } from 'react';

/**
 * Chuyển hẳn sang trang chính / thư viện của phan-van-hon-local (tải lại trang để máy chủ chuyển tiếp đúng nơi).
 * Dùng cho các trang React công khai cũ đã được thay bằng giao diện HTML của trang chính.
 */
export function SchoolSiteRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to + window.location.search);
  }, [to]);
  return <p role="status" style={{ padding: 24 }}>Đang chuyển sang cổng thông tin…</p>;
}
