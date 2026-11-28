import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { BookCopy, Download, Edit3, FileUp, Plus, Trash2 } from 'lucide-react';
import { ExcelImportModal } from '@/features/diem/ExcelImportModal';
import {
  confirmLibraryBooksImportExcel,
  downloadLibraryBooksTemplateExcel,
  previewLibraryBooksImportExcel,
} from '@/features/diem/excelTransfer';
import {
  COPY_CONDITION_LABELS,
  COPY_STATUS_COLORS,
  COPY_STATUS_LABELS,
  formatLibraryBusinessError,
  schoolLibraryApi,
  type BookCopyCondition,
  type BookCopyDto,
  type BookCopyStatus,
  type BookTitleDto,
  type SaveBookTitlePayload,
} from '../physicalApi';

const BOOK_CATEGORY_LABELS: Record<string, string> = {
  SGK: 'Sách giáo khoa',
  THAM_KHAO: 'Sách tham khảo',
  VAN_HOC: 'Văn học & Kỹ năng',
  KHOA_HOC: 'Khoa học & Công nghệ',
  SCHOOL_POLICY: 'Quy định nhà trường',
  PROCEDURE: 'Thủ tục hành chính',
  PUBLIC_NOTICE: 'Thông báo nhà trường',
};

export const LibrarianBooksPanel: React.FC = () => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useState(1);

  const [titleModal, setTitleModal] = useState<{
    open: boolean;
    editing: BookTitleDto | null;
  }>({ open: false, editing: null });

  const [copiesTitleId, setCopiesTitleId] = useState<number | null>(null);
  const [newCopyBarcode, setNewCopyBarcode] = useState('');
  const [newCopyCondition, setNewCopyCondition] = useState<BookCopyCondition>('NEW');
  const [actionError, setActionError] = useState<string | null>(null);
  const [importBooksOpen, setImportBooksOpen] = useState(false);
  const [downloadingBookTpl, setDownloadingBookTpl] = useState(false);

  const [titleForm] = Form.useForm<SaveBookTitlePayload>();

  const titlesQuery = useQuery({
    queryKey: ['library-admin', 'physical-titles', search, includeDeleted, page],
    queryFn: () =>
      schoolLibraryApi.listPhysicalTitles({
        q: search || undefined,
        includeDeleted,
        page,
        size: 15,
      }),
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ['library-admin', 'physical-title-detail', copiesTitleId],
    queryFn: () => schoolLibraryApi.getPhysicalTitleDetail(copiesTitleId!),
    enabled: copiesTitleId !== null,
    retry: false,
  });

  const invalidateBooks = () => {
    void queryClient.invalidateQueries({ queryKey: ['library-admin', 'physical-titles'] });
    void queryClient.invalidateQueries({ queryKey: ['library-admin', 'physical-title-detail'] });
    void queryClient.invalidateQueries({ queryKey: ['library-admin', 'dashboard'] });
    void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'physical-titles'] });
  };

  const saveTitleMutation = useMutation({
    mutationFn: async (values: SaveBookTitlePayload) => {
      if (titleModal.editing) {
        return schoolLibraryApi.updatePhysicalTitle(titleModal.editing.id, values);
      }
      const created = await schoolLibraryApi.createPhysicalTitle(values);
      if (values.initialCopies && values.initialCopies > 0 && (created.totalCopies ?? 0) === 0) {
        await schoolLibraryApi.addPhysicalCopies(created.id, {
          count: Math.trunc(values.initialCopies),
          condition: 'GOOD',
        });
      }
      return created;
    },
    onSuccess: () => {
      setActionError(null);
      setTitleModal({ open: false, editing: null });
      titleForm.resetFields();
      invalidateBooks();
      void message.success('Đã lưu thông tin đầu sách giấy.');
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  const deleteTitleMutation = useMutation({
    mutationFn: (titleId: number) => schoolLibraryApi.deletePhysicalTitle(titleId),
    onSuccess: () => {
      setActionError(null);
      invalidateBooks();
      void message.success('Đã xóa mềm đầu sách.');
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  const addCopyMutation = useMutation({
    mutationFn: () =>
      schoolLibraryApi.addPhysicalCopies(copiesTitleId!, {
        barcode: newCopyBarcode.trim(),
        barcodes: [newCopyBarcode.trim()],
        count: 1,
        condition: newCopyCondition,
      }),
    onSuccess: () => {
      setNewCopyBarcode('');
      invalidateBooks();
      void message.success('Đã bổ sung bản sách vật lý mới.');
    },
    onError: (err) => void message.error(formatLibraryBusinessError(err)),
  });

  const updateCopyMutation = useMutation({
    mutationFn: (params: {
      copyId: number;
      condition?: BookCopyCondition;
      status?: BookCopyStatus;
    }) =>
      schoolLibraryApi.updatePhysicalCopy(params.copyId, {
        condition: params.condition,
        status: params.status,
      }),
    onSuccess: () => {
      invalidateBooks();
      void message.success('Đã cập nhật tình trạng bản sách.');
    },
    onError: (err) => void message.error(formatLibraryBusinessError(err)),
  });

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Space wrap>
          <Input.Search
            aria-label="Tìm kiếm đầu sách giấy"
            allowClear
            placeholder="Tìm theo nhan đề, tác giả, ISBN..."
            style={{ width: 280 }}
            onSearch={(val) => {
              setSearch(val);
              setPage(1);
            }}
          />
          <Checkbox
            checked={includeDeleted}
            onChange={(e) => {
              setIncludeDeleted(e.target.checked);
              setPage(1);
            }}
          >
            Hiển thị đầu sách đã xóa mềm
          </Checkbox>
        </Space>

        <Space wrap>
          <Button
            icon={<Download size={15} />}
            loading={downloadingBookTpl}
            onClick={async () => {
              if (downloadingBookTpl) return;
              setDownloadingBookTpl(true);
              try {
                const { filename } = await downloadLibraryBooksTemplateExcel();
                void message.success(`Đã tải tệp mẫu nhập sách: ${filename}`);
              } catch (err) {
                setActionError(
                  err instanceof Error ? err.message : 'Không thể tải tệp mẫu nhập sách.'
                );
              } finally {
                setDownloadingBookTpl(false);
              }
            }}
          >
            Tải file mẫu
          </Button>
          <Button
            icon={<FileUp size={15} />}
            onClick={() => {
              setActionError(null);
              setImportBooksOpen(true);
            }}
          >
            Nhập danh mục sách từ Excel
          </Button>
          <Button
            type="primary"
            icon={<Plus size={15} />}
            onClick={() => {
              setActionError(null);
              titleForm.resetFields();
              titleForm.setFieldsValue({
                category: 'THAM_KHAO',
                publishYear: 2025,
                initialCopies: 2,
              });
              setTitleModal({ open: true, editing: null });
            }}
          >
            Thêm đầu sách giấy mới
          </Button>
        </Space>
      </div>

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }} styles={{ body: { padding: 12 } }}>
        <Table<BookTitleDto>
          rowKey="id"
          size="small"
          loading={titlesQuery.isLoading}
          scroll={{ x: 920 }}
          dataSource={titlesQuery.data?.items ?? []}
          pagination={{
            current: page,
            pageSize: 15,
            total: titlesQuery.data?.meta.totalElements ?? 0,
            showSizeChanger: false,
            onChange: setPage,
          }}
          columns={[
            {
              title: 'Nhan đề & Tác giả',
              key: 'title',
              render: (_, r) => (
                <div>
                  <Space wrap size={4}>
                    <strong>{r.title}</strong>
                    {r.deletedAt && <Tag color="error">Đã xóa mềm</Tag>}
                  </Space>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    {r.authors || '—'} · {r.publisher || '—'} ({r.publishYear ?? '—'})
                  </div>
                </div>
              ),
            },
            {
              title: 'Danh mục / Kệ',
              key: 'cat',
              width: 155,
              render: (_, r) => (
                <div style={{ fontSize: 12 }}>
                  <Tag color="geekblue">
                    {(r.category && BOOK_CATEGORY_LABELS[r.category]) || r.category || 'Sách in'}
                  </Tag>
                  <div>{r.shelfLocation || '—'}</div>
                </div>
              ),
            },
            {
              title: 'Bản rảnh / Tổng',
              key: 'copies',
              width: 145,
              align: 'center',
              render: (_, r) => (
                <Tag color={r.availableCopies > 0 ? 'success' : 'warning'}>
                  Còn {r.availableCopies} / {r.totalCopies} bản
                </Tag>
              ),
            },
            {
              title: 'Đang mượn / Mất',
              key: 'stats',
              width: 145,
              align: 'center',
              render: (_, r) => (
                <span style={{ fontSize: 12 }}>
                  {r.borrowedCopies} mượn · {r.lostOrRetiredCopies} mất/TL
                </span>
              ),
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 265,
              render: (_, r) => (
                <Space size={6} wrap>
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    icon={<BookCopy size={13} />}
                    onClick={() => setCopiesTitleId(r.id)}
                  >
                    Bản sách ({r.totalCopies})
                  </Button>
                  {!r.deletedAt && (
                    <>
                      <Button
                        size="small"
                        icon={<Edit3 size={13} />}
                        onClick={() => {
                          setActionError(null);
                          titleForm.setFieldsValue({
                            isbn: r.isbn,
                            title: r.title,
                            authors: r.authors,
                            publisher: r.publisher,
                            publishYear: r.publishYear,
                            category: r.category,
                            subjectId: r.subjectId,
                            grade: r.grade,
                            shelfLocation: r.shelfLocation,
                            description: r.description,
                          });
                          setTitleModal({ open: true, editing: r });
                        }}
                      >
                        Sửa
                      </Button>
                      <Popconfirm
                        title="Xóa mềm đầu sách này? (Không thể xóa nếu còn bản đang cho mượn)"
                        onConfirm={() => deleteTitleMutation.mutate(r.id)}
                      >
                        <Button size="small" danger icon={<Trash2 size={13} />}>
                          Xóa mềm
                        </Button>
                      </Popconfirm>
                    </>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>

      {/* Modal Thêm / Sửa Đầu sách */}
      <Modal
        open={titleModal.open}
        title={titleModal.editing ? 'Cập nhật đầu sách giấy' : 'Thêm đầu sách giấy mới'}
        width={680}
        onCancel={() => setTitleModal({ open: false, editing: null })}
        onOk={() => titleForm.submit()}
        confirmLoading={saveTitleMutation.isPending}
        okText="Lưu đầu sách"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={titleForm}
          layout="vertical"
          onFinish={(values) => {
            if (saveTitleMutation.isPending) return;
            saveTitleMutation.mutate(values);
          }}
        >
          <Form.Item
            name="title"
            label="Nhan đề sách"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nhan đề sách' }]}
          >
            <Input maxLength={240} />
          </Form.Item>
          <Space wrap style={{ width: '100%' }}>
            <Form.Item name="authors" label="Tác giả" style={{ minWidth: 240, flex: 1 }}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="publisher" label="Nhà xuất bản" style={{ minWidth: 220, flex: 1 }}>
              <Input maxLength={160} />
            </Form.Item>
          </Space>
          <Space wrap style={{ width: '100%' }}>
            <Form.Item name="isbn" label="Mã ISBN" style={{ width: 170 }}>
              <Input maxLength={32} />
            </Form.Item>
            <Form.Item name="publishYear" label="Năm XB" style={{ width: 120 }}>
              <InputNumber min={1950} max={2035} precision={0} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="category" label="Phân loại" style={{ width: 180 }}>
              <Select
                options={[
                  { value: 'SGK', label: 'Sách giáo khoa' },
                  { value: 'THAM_KHAO', label: 'Sách tham khảo' },
                  { value: 'VAN_HOC', label: 'Văn học & Kỹ năng' },
                  { value: 'KHOA_HOC', label: 'Khoa học & Công nghệ' },
                ]}
              />
            </Form.Item>
            <Form.Item name="shelfLocation" label="Vị trí kệ" style={{ width: 150 }}>
              <Input maxLength={64} placeholder="Kệ A1-T2" />
            </Form.Item>
          </Space>
          {!titleModal.editing && (
            <Form.Item
              name="initialCopies"
              label="Số bản sách vật lý khởi tạo tự động"
              initialValue={2}
            >
              <InputNumber min={0} max={50} precision={0} />
            </Form.Item>
          )}
          <Form.Item name="description" label="Giới thiệu tóm tắt">
            <Input.TextArea rows={3} maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal Quản lý Bản sách vật lý (Mã vạch, Tình trạng, Báo mất / Thanh lý) */}
      <Modal
        open={copiesTitleId !== null}
        title={`Quản lý bản sách vật lý — ${detailQuery.data?.title ?? ''}`}
        width={820}
        onCancel={() => setCopiesTitleId(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setCopiesTitleId(null)}>
            Đóng
          </Button>,
        ]}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Card size="small" style={{ background: '#F8FAFC' }}>
            <Space wrap>
              <Typography.Text strong>Thêm bản sách mới:</Typography.Text>
              <Input
                aria-label="Mã vạch bản sách mới"
                placeholder="Nhập mã vạch (VD: BC-9001)"
                style={{ width: 210 }}
                value={newCopyBarcode}
                onChange={(e) => setNewCopyBarcode(e.target.value)}
              />
              <Select<BookCopyCondition>
                style={{ width: 150 }}
                value={newCopyCondition}
                onChange={setNewCopyCondition}
                options={Object.entries(COPY_CONDITION_LABELS).map(([value, label]) => ({
                  value: value as BookCopyCondition,
                  label,
                }))}
              />
              <Button
                type="primary"
                disabled={!newCopyBarcode.trim()}
                loading={addCopyMutation.isPending}
                onClick={() => addCopyMutation.mutate()}
              >
                Thêm bản sách
              </Button>
            </Space>
          </Card>

          <Table<BookCopyDto>
            rowKey="id"
            size="small"
            loading={detailQuery.isLoading}
            pagination={false}
            scroll={{ x: 720 }}
            dataSource={detailQuery.data?.copies ?? []}
            columns={[
              {
                title: 'Mã vạch (Barcode)',
                dataIndex: 'barcode',
                width: 170,
                render: (bc: string) => <code>{bc}</code>,
              },
              {
                title: 'Trạng thái lưu thông',
                dataIndex: 'status',
                width: 160,
                render: (st: string) => (
                  <Tag color={COPY_STATUS_COLORS[st] ?? 'default'}>
                    {COPY_STATUS_LABELS[st] ?? st}
                  </Tag>
                ),
              },
              {
                title: 'Tình trạng vật lý',
                key: 'condition',
                width: 180,
                render: (_, copy) => (
                  <Select<BookCopyCondition>
                    size="small"
                    style={{ width: 160 }}
                    value={copy.condition as BookCopyCondition}
                    onChange={(cond) =>
                      updateCopyMutation.mutate({ copyId: copy.id, condition: cond })
                    }
                    options={Object.entries(COPY_CONDITION_LABELS).map(([value, label]) => ({
                      value: value as BookCopyCondition,
                      label,
                    }))}
                  />
                ),
              },
              {
                title: 'Chuyển trạng thái kho',
                key: 'statusActions',
                render: (_, copy) =>
                  copy.status === 'BORROWED' ? (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Đang có bạn đọc mượn
                    </Typography.Text>
                  ) : (
                    <Space size={6} wrap>
                      {copy.status !== 'AVAILABLE' && (
                        <Button
                          size="small"
                          onClick={() =>
                            updateCopyMutation.mutate({ copyId: copy.id, status: 'AVAILABLE' })
                          }
                        >
                          Mở lưu thông
                        </Button>
                      )}
                      {copy.status !== 'LOST' && (
                        <Button
                          size="small"
                          danger
                          onClick={() =>
                            updateCopyMutation.mutate({ copyId: copy.id, status: 'LOST' })
                          }
                        >
                          Đánh dấu mất
                        </Button>
                      )}
                      {copy.status !== 'RETIRED' && (
                        <Button
                          size="small"
                          onClick={() =>
                            updateCopyMutation.mutate({ copyId: copy.id, status: 'RETIRED' })
                          }
                        >
                          Thanh lý
                        </Button>
                      )}
                    </Space>
                  ),
              },
            ]}
          />
        </Space>
      </Modal>

      <ExcelImportModal
        open={importBooksOpen}
        title="Nhập danh mục sách giấy từ Excel"
        subtitle="Chọn tệp .xlsx theo mẫu thư viện. Đầu sách trùng ISBN hoặc trùng Tên sách + Tác giả sẽ được cộng thêm bản sách vật lý với mã vạch tự sinh không trùng."
        identifierColumnTitle="ISBN / Môn"
        labelColumnTitle="Nhan đề sách"
        summaryColumnTitle="Tác giả · Thể loại · Số bản · Kệ"
        onDownloadTemplate={async () => {
          await downloadLibraryBooksTemplateExcel();
        }}
        onPreview={previewLibraryBooksImportExcel}
        onConfirm={confirmLibraryBooksImportExcel}
        onClose={() => setImportBooksOpen(false)}
        onSuccessReload={invalidateBooks}
      />
    </Space>
  );
};
