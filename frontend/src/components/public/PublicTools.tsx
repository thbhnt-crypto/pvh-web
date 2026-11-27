import { useState } from 'react';
import { Button, Modal, Space, Tree } from 'antd';
import { Link } from 'react-router-dom';
const pages = [['/', 'Trang chủ'], ['/gioi-thieu', 'Giới thiệu'], ['/tin-tuc', 'Tin tức & Thông báo'], ['/tuyen-sinh', 'Tuyển sinh 10'], ['/thu-vien', 'Thư viện'], ['/dich-vu-cong', 'Dịch vụ công'], ['/lien-he', 'Liên hệ'], ['/login', 'Cổng nội bộ']];
export function PublicTools() {
  const [open, setOpen] = useState(false);
  const [large, setLarge] = useState(false);
  const [contrast, setContrast] = useState(false);
  return <div style={{ maxWidth: 1200, width: '100%', margin: '12px auto 0', padding: '0 16px' }}>
    <Space wrap><Button onClick={() => setOpen(true)}>Sơ đồ website</Button><Link to="/tin-tuc">Tìm kiếm nội dung</Link><Button aria-pressed={large} onClick={() => setLarge(!large)}>Cỡ chữ lớn</Button><Button aria-pressed={contrast} onClick={() => setContrast(!contrast)}>Tương phản cao</Button></Space>
    <Modal title="Sơ đồ website" open={open} footer={null} onCancel={() => setOpen(false)}><Tree defaultExpandAll treeData={pages.map(([key, label]) => ({ key, title: <Link to={key} onClick={() => setOpen(false)}>{label}</Link> }))} /></Modal>
    <style>{`${large ? 'main { font-size: 120%; } main p, main button, main input, main a { font-size: inherit !important; }' : ''}${contrast ? 'main { background: #fff !important; color: #000 !important; } main p, main span, main h1, main h2, main h3 { color: #000 !important; } main a { color: #003b99 !important; text-decoration: underline; }' : ''}`}</style>
  </div>;
}
