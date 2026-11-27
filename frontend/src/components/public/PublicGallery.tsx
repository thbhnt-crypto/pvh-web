import { useQuery } from '@tanstack/react-query';
import { Card, Image } from 'antd';
import { contentApi } from '../../api/content';
import { AsyncStateView } from '../common/AsyncStateView';
export function PublicGallery() {
  const q = useQuery({ queryKey: ['public-gallery'], queryFn: () => contentApi.gallery() });
  return <section><h2>Thư viện ảnh & Video</h2><AsyncStateView loading={q.isLoading} error={q.error} empty={!q.data?.length} emptyMessage="Chưa có ảnh hoặc video đã được duyệt.">
    <Image.PreviewGroup><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%, 240px),1fr))', gap: 16 }}>{q.data?.map(g => <Card key={g.id}>
      {g.imageUrl && <Image src={g.imageUrl} alt={g.caption} loading="lazy" />}{g.videoUrl && <a href={g.videoUrl} target="_blank" rel="noopener noreferrer">Xem video</a>}<p>{g.caption}</p>
    </Card>)}</div></Image.PreviewGroup>
  </AsyncStateView></section>;
}
