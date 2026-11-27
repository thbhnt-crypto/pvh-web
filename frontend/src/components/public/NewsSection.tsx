import { useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Input, Modal, Pagination, Select, Tag } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { publicApi } from '../../api/public';
import { contentApi } from '../../api/content';
import { AsyncStateView } from '../common/AsyncStateView';
import { RichText } from '../common/RichText';

function Highlight({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return text;
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return <>{text.split(new RegExp(`(${escaped})`, 'gi')).map((part, i) => i % 2 ? <mark key={i}>{part}</mark> : part)}</>;
}

export function NewsSection({ channel, title = 'Tin tức & Hoạt động Nhà trường' }: { channel?: string; title?: string }) {
  const [params, setParams] = useSearchParams();
  const prefix = channel ? `${channel.toLowerCase()}_` : '';
  const category = params.get(`${prefix}category`) || undefined;
  const search = params.get(`${prefix}q`) || '';
  const requestedPage = Number(params.get(`${prefix}page`) || 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const rawId = params.get('article');
  const validId = !!rawId && /^[1-9]\d*$/.test(rawId) && Number.isSafeInteger(Number(rawId));
  // The main news section owns the modal, including clicks from the other homepage sections.
  const selected = !channel && validId ? Number(rawId) : undefined;
  function filter(values: Record<string, string | undefined>) {
    const next = new URLSearchParams(params);
    Object.entries(values).forEach(([key, value]) => { if (value) next.set(prefix + key, value); else next.delete(prefix + key); });
    setParams(next);
  }
  function selectArticle(id?: number) {
    const next = new URLSearchParams(params); if (id) next.set('article', String(id)); else next.delete('article'); setParams(next);
  }
  const categories = useQuery({ queryKey: ['public-categories'], queryFn: () => contentApi.categories() });
  const posts = useQuery({ queryKey: ['public-articles', channel, category, search, page], queryFn: () => publicApi.getArticlesPaginated({ category, channel, q: search, page, size: 9 }) });
  const article = useQuery({ queryKey: ['public-article', selected], queryFn: () => publicApi.getArticleById(selected!), enabled: !!selected, staleTime: 0 });
  const media = useQuery({ queryKey: ['public-post-gallery', selected], queryFn: () => contentApi.gallery(selected), enabled: !!selected });
  return <section style={{ marginBottom: 32 }}>
    <h2>{title}</h2>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
      <Select aria-label={channel ? `Danh mục tin: ${title}` : 'Danh mục tin'} allowClear placeholder="Tất cả danh mục" style={{ width: 220, maxWidth: '100%' }} options={categories.data?.map(c => ({ value: c.id, label: c.name }))} value={category} onChange={v => filter({ category: v, page: undefined })} />
      <Input.Search key={search} aria-label={channel ? `Tìm bài viết: ${title}` : 'Tìm bài viết'} placeholder="Tìm theo tiêu đề, tóm tắt" defaultValue={search} allowClear maxLength={200} onSearch={v => filter({ q: v.trim(), page: undefined })} style={{ width: 300, maxWidth: '100%', minWidth: 0 }} />
    </div>
    {!channel && rawId && !validId && <Alert type="error" message="Liên kết bài viết không hợp lệ." />}
    <AsyncStateView loading={posts.isLoading} error={posts.error} empty={!posts.data?.data.length} emptyMessage="Chưa có bài viết đã xuất bản.">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,260px),1fr))', gap: 20 }}>
        {posts.data?.data.map(p => <Card key={p.id} cover={p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" style={{ height: 170, objectFit: 'cover' }} /> : undefined}>
          <Tag color="blue">{p.categoryLabel || p.category}</Tag>
          <h3><Button type="link" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', height: 'auto', padding: 0, textAlign: 'left' }} onClick={() => selectArticle(p.id)}><Highlight text={p.title} query={search} /></Button></h3>
          <p style={{ overflowWrap: 'anywhere' }}><Highlight text={p.summary} query={search} /></p><small>{new Date(p.publishedAt).toLocaleDateString('vi-VN')} · {p.author}</small>
        </Card>)}
      </div>
      <Pagination current={page} pageSize={9} total={posts.data?.meta.totalElements} onChange={v => filter({ page: v === 1 ? undefined : String(v) })} showSizeChanger={false} style={{ marginTop: 20 }} />
    </AsyncStateView>
    <Modal title={article.data?.title || 'Chi tiết bài viết'} open={!!selected} onCancel={() => selectArticle()} footer={null} width={900} destroyOnClose>
      <AsyncStateView loading={article.isLoading} error={article.error} empty={!article.data}>
        {article.data && <article>
          <p>{new Date(article.data.publishedAt).toLocaleString('vi-VN')} · {article.data.author}</p>
          {article.data.imageUrl && <img src={article.data.imageUrl} alt="" style={{ maxWidth: '100%' }} />}
          <p><strong>{article.data.summary}</strong></p><RichText text={article.data.content || ''} />
          {article.data.sourceUrl && <a href={article.data.sourceUrl} target="_blank" rel="noopener noreferrer">Xem nguồn gốc</a>}
          {media.data?.map(g => <figure key={g.id}>{g.imageUrl && <img src={g.imageUrl} alt={g.caption} loading="lazy" style={{ maxWidth: '100%' }} />}{g.videoUrl && <a href={g.videoUrl} target="_blank" rel="noopener noreferrer">Xem video: {g.caption}</a>}<figcaption>{g.caption}</figcaption></figure>)}
        </article>}
      </AsyncStateView>
    </Modal>
  </section>;
}
