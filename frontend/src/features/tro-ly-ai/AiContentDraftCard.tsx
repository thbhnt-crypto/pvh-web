import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Input, Select, Space, Switch, Tag, Typography } from 'antd';
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileEdit,
  Image as ImageIcon,
  Save,
  Send,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { RichText } from '@/components/common/RichText';
import type { AiContentDraftDto, AiDraftActionRequest } from './types';

export interface AiContentDraftCardProps {
  draft: AiContentDraftDto;
  compact?: boolean;
  busy?: boolean;
  onAction: (req: AiDraftActionRequest) => Promise<void> | void;
}

const CHANNEL_LABELS: Record<string, string> = {
  ARTICLE: 'Tin tức',
  ANNOUNCEMENT: 'Thông báo',
  DEPARTMENT_FEED: 'Tin từ Sở',
  CULTURE: 'Không gian văn hóa',
};

const URGENCY_META: Record<string, { label: string; color: string }> = {
  NORMAL: { label: 'Bình thường', color: 'default' },
  URGENT: { label: 'Khẩn', color: 'volcano' },
  CRITICAL: { label: 'Quan trọng', color: 'red' },
};

function statusBadge(draft: AiContentDraftDto): { text: string; color: string } {
  switch (draft.draftState) {
    case 'PUBLISHED':
      return { text: draft.linkedPostId ? `Đã xuất bản #${draft.linkedPostId}` : 'Đã xuất bản', color: 'green' };
    case 'SCHEDULED':
      return { text: draft.linkedPostId ? `Đã lên lịch #${draft.linkedPostId}` : 'Đã lên lịch', color: 'cyan' };
    case 'SUBMITTED':
      return { text: draft.linkedPostId ? `Chờ BGH duyệt #${draft.linkedPostId}` : 'Chờ BGH duyệt', color: 'orange' };
    case 'SAVED_DRAFT':
      return { text: draft.linkedPostId ? `Nháp #${draft.linkedPostId}` : 'Đã lưu nháp', color: 'gold' };
    default:
      return { text: draft.linkedPostId ? `Đang sửa #${draft.linkedPostId}` : 'Đang soạn', color: 'blue' };
  }
}

function toLocalDateTimeInputValue(iso: string | null | undefined): string {
  const base = iso ? new Date(iso) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const target = Number.isNaN(base.getTime()) ? new Date(Date.now() + 24 * 60 * 60 * 1000) : base;
  if (!iso) {
    target.setHours(8, 0, 0, 0);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

export const AiContentDraftCard: React.FC<AiContentDraftCardProps> = ({
  draft,
  compact = false,
  busy = false,
  onAction,
}) => {
  const draftResetKey = `${draft.id ?? 'active'}:${draft.draftState}`;
  const [prevResetKey, setPrevResetKey] = useState(draftResetKey);
  const [expanded, setExpanded] = useState(!compact && (draft.content?.length ?? 0) <= 600);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  const [scheduleValue, setScheduleValue] = useState<string>(() => toLocalDateTimeInputValue(draft.scheduledAt));
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [showMetaControls, setShowMetaControls] = useState(false);

  if (prevResetKey !== draftResetKey) {
    setPrevResetKey(draftResetKey);
    setExpanded(!compact && (draft.content?.length ?? 0) <= 600);
    setShowSchedulePicker(false);
    setScheduleValue(toLocalDateTimeInputValue(draft.scheduledAt));
    setScheduleError(null);
    setShowMetaControls(false);
  }

  const badge = statusBadge(draft);
  const urgencyMeta = URGENCY_META[draft.urgency] ?? URGENCY_META.NORMAL;
  const isFinalized = draft.draftState === 'PUBLISHED' || draft.draftState === 'SCHEDULED' || draft.draftState === 'SUBMITTED';
  const canEditDraft = !isFinalized;

  const isLongContent = useMemo(() => (draft.content?.length ?? 0) > (compact ? 220 : 520), [draft.content, compact]);

  const handleConfirmSchedule = () => {
    setScheduleError(null);
    if (!scheduleValue) {
      setScheduleError('Vui lòng chọn ngày và giờ hẹn đăng.');
      return;
    }
    const parsed = new Date(scheduleValue);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      setScheduleError('Thời điểm hẹn đăng phải nằm ở tương lai.');
      return;
    }
    setShowSchedulePicker(false);
    void onAction({ action: 'SCHEDULE_PUBLISH', scheduledAt: parsed.toISOString() });
  };

  return (
    <div
      data-testid="ai-content-draft-card"
      style={{
        marginTop: 10,
        border: '1px solid #CBD5E1',
        borderRadius: 10,
        background: '#F8FAFC',
        overflow: 'hidden',
        fontSize: compact ? 12.5 : 13.5,
      }}
    >
      {/* Header trạng thái & metadata */}
      <div
        style={{
          padding: compact ? '8px 10px' : '10px 14px',
          background: '#EFF6FF',
          borderBottom: '1px solid #DBEAFE',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <Space wrap size={4}>
            <Tag color={badge.color} style={{ margin: 0, fontWeight: 600 }}>
              {badge.text}
            </Tag>
            <Tag color="geekblue" style={{ margin: 0 }}>
              {draft.categoryLabel || draft.categoryId}
            </Tag>
            <Tag style={{ margin: 0 }}>{CHANNEL_LABELS[draft.channel] || draft.channel}</Tag>
            {draft.urgency && draft.urgency !== 'NORMAL' && (
              <Tag color={urgencyMeta.color} style={{ margin: 0 }}>
                {urgencyMeta.label}
              </Tag>
            )}
            {draft.isFeatured && (
              <Tag color="gold" icon={<Star size={11} style={{ marginRight: 3 }} />} style={{ margin: 0 }}>
                Nổi bật
              </Tag>
            )}
          </Space>

          {canEditDraft && (
            <Button
              size="small"
              type="text"
              disabled={busy}
              icon={<SlidersHorizontal size={12} />}
              onClick={() => setShowMetaControls((v) => !v)}
              style={{ fontSize: 12, paddingInline: 6 }}
            >
              Tùy chỉnh
            </Button>
          )}
        </div>

        {draft.scheduledAtDisplay && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#0E7490', fontWeight: 500 }}>
            <CalendarClock size={13} />
            <span>Hẹn đăng: {draft.scheduledAtDisplay}</span>
          </div>
        )}

        {showMetaControls && canEditDraft && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              alignItems: 'center',
              paddingTop: 6,
              borderTop: '1px dashed #BFDBFE',
            }}
          >
            {draft.categories.length > 0 && (
              <Select
                aria-label="Chọn danh mục bài viết"
                size="small"
                disabled={busy}
                value={draft.categoryId}
                style={{ minWidth: 140 }}
                options={draft.categories.map((c) => ({ value: c.id, label: c.name }))}
                onChange={(categoryId) => void onAction({ action: 'UPDATE_META', categoryId })}
              />
            )}
            <Select
              aria-label="Chọn kênh xuất bản"
              size="small"
              disabled={busy}
              value={draft.channel}
              style={{ minWidth: 130 }}
              options={Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }))}
              onChange={(channel) => void onAction({ action: 'UPDATE_META', channel })}
            />
            <Select
              aria-label="Chọn mức độ bài viết"
              size="small"
              disabled={busy}
              value={draft.urgency}
              style={{ minWidth: 115 }}
              options={Object.entries(URGENCY_META).map(([value, m]) => ({ value, label: m.label }))}
              onChange={(urgency) => void onAction({ action: 'UPDATE_META', urgency })}
            />
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
              <span>Nổi bật:</span>
              <Switch
                size="small"
                disabled={busy}
                checked={draft.isFeatured}
                onChange={(isFeatured) => void onAction({ action: 'UPDATE_META', isFeatured })}
              />
            </span>
          </div>
        )}
      </div>

      {/* Thân thẻ xem trước */}
      <div style={{ padding: compact ? '10px' : '12px 14px', background: '#FFFFFF' }}>
        {/* Ảnh bìa */}
        {draft.coverImageUrl && draft.imageFileId && (
          <div style={{ position: 'relative', marginBottom: 10 }}>
            <img
              src={draft.coverImageUrl}
              alt={draft.title}
              style={{
                width: '100%',
                maxHeight: compact ? 150 : 220,
                objectFit: 'cover',
                borderRadius: 8,
                border: '1px solid #E2E8F0',
                display: 'block',
              }}
            />
            <span
              style={{
                position: 'absolute',
                left: 8,
                top: 8,
                background: 'rgba(15, 23, 42, 0.78)',
                color: '#FFFFFF',
                fontSize: 11,
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: 999,
              }}
            >
              Ảnh bìa
            </span>
            {canEditDraft && (
              <Button
                size="small"
                danger
                disabled={busy}
                aria-label="Gỡ ảnh bìa"
                icon={<X size={12} />}
                onClick={() => void onAction({ action: 'REMOVE_IMAGE', fileId: draft.imageFileId })}
                style={{ position: 'absolute', right: 8, top: 8 }}
              >
                Gỡ ảnh bìa
              </Button>
            )}
          </div>
        )}

        {/* Tiêu đề & tóm tắt */}
        <Typography.Title
          level={5}
          style={{
            margin: '0 0 6px',
            fontSize: compact ? 14 : 16,
            color: '#0F172A',
            lineHeight: 1.35,
          }}
        >
          {draft.title}
        </Typography.Title>
        <Typography.Paragraph
          style={{
            margin: '0 0 8px',
            fontSize: compact ? 12.5 : 13.5,
            color: '#475569',
            fontStyle: 'italic',
          }}
        >
          {draft.summary}
        </Typography.Paragraph>

        {/* Nội dung Markdown xem trước */}
        <div
          style={{
            borderTop: '1px solid #F1F5F9',
            paddingTop: 8,
            maxHeight: expanded ? 'none' : compact ? 120 : 200,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <RichText text={draft.content} />
        </div>

        {isLongContent && (
          <Button
            size="small"
            type="link"
            icon={expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            onClick={() => setExpanded((v) => !v)}
            style={{ padding: '2px 0', marginTop: 4 }}
          >
            {expanded ? 'Thu gọn nội dung' : 'Xem toàn bộ nội dung'}
          </Button>
        )}

        {/* Dải ảnh minh họa (Gallery) */}
        {draft.gallery && draft.gallery.length > 0 && (
          <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed #E2E8F0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
              <ImageIcon size={13} />
              <span>Ảnh minh họa đính kèm ({draft.gallery.length})</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: compact ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
              {draft.gallery.map((img) => (
                <div
                  key={img.fileId}
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: 6,
                    overflow: 'hidden',
                    background: '#F8FAFC',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <img
                    src={img.imageUrl}
                    alt={img.caption}
                    style={{ width: '100%', height: compact ? 74 : 92, objectFit: 'cover', display: 'block' }}
                  />
                  <div style={{ padding: '4px 6px', fontSize: 11.5, color: '#334155', flex: 1 }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={img.caption}>
                      {img.caption}
                    </div>
                    {canEditDraft && (
                      <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                        <Button
                          size="small"
                          type="link"
                          disabled={busy}
                          style={{ padding: 0, height: 'auto', fontSize: 11 }}
                          onClick={() => void onAction({ action: 'SET_COVER', fileId: img.fileId })}
                        >
                          Làm ảnh bìa
                        </Button>
                        <Button
                          size="small"
                          type="link"
                          danger
                          disabled={busy}
                          style={{ padding: 0, height: 'auto', fontSize: 11 }}
                          onClick={() => void onAction({ action: 'REMOVE_IMAGE', fileId: img.fileId })}
                        >
                          Gỡ
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bộ chọn ngày giờ hẹn đăng (khi bấm Hẹn giờ đăng) */}
        {showSchedulePicker && canEditDraft && draft.canPublishDirectly && (
          <div
            style={{
              marginTop: 10,
              padding: 10,
              borderRadius: 8,
              background: '#ECFEFF',
              border: '1px solid #A5F3FC',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <Typography.Text strong style={{ fontSize: 12.5, color: '#155E75' }}>
              Chọn thời điểm tự động đăng lên trang chủ (giờ Việt Nam):
            </Typography.Text>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <Input
                type="datetime-local"
                aria-label="Chọn thời điểm hẹn đăng"
                size="small"
                value={scheduleValue}
                onChange={(e) => {
                  setScheduleValue(e.target.value);
                  setScheduleError(null);
                }}
                style={{ width: 205, maxWidth: '100%' }}
              />
              <Button size="small" type="primary" loading={busy} onClick={handleConfirmSchedule}>
                Xác nhận hẹn giờ
              </Button>
              <Button size="small" disabled={busy} onClick={() => setShowSchedulePicker(false)}>
                Đóng
              </Button>
            </div>
            {scheduleError && (
              <Typography.Text type="danger" style={{ fontSize: 12 }}>
                {scheduleError}
              </Typography.Text>
            )}
          </div>
        )}
      </div>

      {/* Thanh hành động 1 chạm & liên kết bài đã xuất bản */}
      <div
        style={{
          padding: compact ? '8px 10px' : '10px 14px',
          background: '#F8FAFC',
          borderTop: '1px solid #E2E8F0',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Space wrap size={6}>
          {canEditDraft && draft.canPublishDirectly && (
            <>
              <Button
                size="small"
                type="primary"
                loading={busy}
                icon={<Send size={13} />}
                onClick={() => void onAction({ action: 'PUBLISH_NOW' })}
              >
                {draft.linkedPostId ? 'Cập nhật & Đăng ngay' : 'Đăng ngay'}
              </Button>
              <Button
                size="small"
                disabled={busy}
                icon={<CalendarClock size={13} />}
                onClick={() => {
                  setScheduleValue(toLocalDateTimeInputValue(draft.scheduledAt));
                  setScheduleError(null);
                  setShowSchedulePicker((v) => !v);
                }}
              >
                Hẹn giờ đăng
              </Button>
            </>
          )}

          {canEditDraft && !draft.canPublishDirectly && (
            <Button
              size="small"
              type="primary"
              loading={busy}
              icon={<Send size={13} />}
              onClick={() => void onAction({ action: 'SUBMIT_REVIEW' })}
            >
              Gửi BGH duyệt
            </Button>
          )}

          {canEditDraft && (
            <Button
              size="small"
              disabled={busy}
              icon={<Save size={13} />}
              onClick={() => void onAction({ action: 'SAVE_DRAFT' })}
            >
              Lưu nháp
            </Button>
          )}

          {canEditDraft ? (
            <Button
              size="small"
              danger
              type="text"
              disabled={busy}
              icon={<Trash2 size={13} />}
              onClick={() => void onAction({ action: 'DISCARD' })}
            >
              Hủy nháp
            </Button>
          ) : (
            <Button
              size="small"
              type="text"
              disabled={busy}
              icon={<X size={13} />}
              onClick={() => void onAction({ action: 'DISCARD' })}
              style={{ color: '#64748B' }}
            >
              Đóng thẻ xem trước
            </Button>
          )}
        </Space>

        {(draft.publicUrl || draft.adminUrl) && (
          <Space wrap size={8}>
            {draft.publicUrl && (
              <a
                href={draft.publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#15803D',
                  textDecoration: 'none',
                }}
              >
                <ExternalLink size={13} />
                <span>Xem bài trên trang chủ</span>
              </a>
            )}
            {draft.adminUrl && (
              <Link
                to={draft.adminUrl}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12.5,
                  fontWeight: 500,
                  color: '#0B57D0',
                  textDecoration: 'none',
                }}
              >
                <FileEdit size={13} />
                <span>Mở Quản trị bài viết</span>
              </Link>
            )}
          </Space>
        )}
      </div>
    </div>
  );
};
