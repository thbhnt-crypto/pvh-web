import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { FileSpreadsheet } from 'lucide-react';
import { academicApi } from '../../api/academic';
import { gradingApi as legacyGradingApi } from '../../api/grading';
import { attendanceApi } from '../../api/attendance';
import { useAuth } from '../../context/useAuth';
import { ApiError } from '../../types/api';
import type { SchoolSchedule, ScheduleInput } from '../../types/grading';
import type { SchoolClass, Subject } from '../../types/academic';
import { ScheduleWeek } from './ScheduleWeek';
import {
  FIXTURE_GRADING_CLASSES,
  FIXTURE_GRADING_SUBJECTS,
  FIXTURE_GRADING_TERMS,
  FIXTURE_GRADING_YEARS,
} from '../../features/diem/fixtures';
import { Tt22GradebookPanel } from '../../features/diem/Tt22GradebookPanel';
import { ClassConductSummaryPanel } from '../../features/diem/ClassConductSummaryPanel';
import { ScoreChangeApprovalsPanel } from '../../features/diem/ScoreChangeApprovalsPanel';
import { MyPublishedGradesPanel } from '../../features/diem/MyPublishedGradesPanel';

const required = [{ required: true, message: 'Vui lòng nhập thông tin' }];

function ErrorView({ error, reload }: { error: Error | null; reload?: () => void }) {
  return error ? (
    <Alert
      style={{ marginBottom: 16 }}
      showIcon
      type="error"
      message={error.message}
      action={
        error instanceof ApiError && error.status === 409 && reload ? (
          <Button onClick={reload}>Tải lại</Button>
        ) : undefined
      }
    />
  ) : null;
}

type ScheduleForm = Omit<ScheduleInput, 'startAt' | 'endAt'> & { startAt: string; endAt: string };

const localTime = (iso: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(new Date(iso))
    .replace(' ', 'T');

function Schedules({
  kind,
  classes,
  subjects,
  manager,
  teacher,
  initialDate,
}: {
  kind: string;
  classes: SchoolClass[];
  subjects: Subject[];
  manager: boolean;
  teacher: boolean;
  initialDate?: string;
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Partial<SchoolSchedule> | null>(null);
  const [view, setView] = useState<'week' | 'list'>('week');
  const [form] = Form.useForm<ScheduleForm>();
  const data = useQuery({
    queryKey: ['grading', 'schedules', kind, page],
    queryFn: () => legacyGradingApi.schedules(kind, page),
    enabled: view === 'list',
  });
  const teachers = useQuery({
    queryKey: ['academic', 'teachers'],
    queryFn: academicApi.teachers,
    enabled: manager,
  });
  const save = useMutation({
    mutationFn: (v: ScheduleForm) =>
      legacyGradingApi.saveSchedule(
        kind,
        {
          ...v,
          startAt: `${v.startAt}:00+07:00`,
          endAt: `${v.endAt}:00+07:00`,
          version: editing?.version ?? 0,
        },
        editing?.id
      ),
    onSuccess: () => {
      setEditing(null);
      form.resetFields();
      void client.invalidateQueries({ queryKey: ['grading'] });
      void message.success('Đã lưu lịch');
    },
  });
  const upload = useMutation({
    mutationFn: attendanceApi.upload,
    onSuccess: (file) => form.setFieldValue('fileId', file.id),
  });
  const writable = manager || (teacher && ['teaching', 'lesson-plans'].includes(kind));
  const edit = (value: Partial<SchoolSchedule>) => {
    setEditing(value);
    form.resetFields();
    form.setFieldsValue({
      ...value,
      startAt: value.startAt ? localTime(value.startAt) : undefined,
      endAt: value.endAt ? localTime(value.endAt) : undefined,
    });
  };
  return (
    <Card
      title="Lịch chuyên môn"
      extra={writable && <Button onClick={() => edit({ teacherId: user?.id, version: 0 })}>Thêm lịch</Button>}
    >
      <Segmented
        aria-label="Chế độ xem lịch"
        style={{ marginBottom: 16 }}
        value={view}
        onChange={(value) => setView(value as 'week' | 'list')}
        options={[
          { value: 'week', label: 'Lịch tuần / lớp' },
          { value: 'list', label: 'Danh sách' },
        ]}
      />
      <ErrorView error={teachers.error} />
      {view === 'week' ? (
        <ScheduleWeek
          kind={kind}
          canEdit={(r) => manager || (writable && r.teacherId === user?.id)}
          onEdit={edit}
          initialDate={initialDate}
        />
      ) : (
        <>
          <ErrorView error={data.error} />
          <Table
            rowKey="id"
            dataSource={data.data?.items}
            loading={data.isPending}
            scroll={{ x: 900 }}
            pagination={{
              current: page,
              pageSize: 20,
              total: data.data?.meta.totalElements,
              showSizeChanger: false,
              onChange: setPage,
            }}
            columns={[
              { title: 'Nội dung', dataIndex: 'title' },
              { title: 'Lớp', dataIndex: 'className' },
              { title: 'Môn', dataIndex: 'subjectName' },
              { title: 'Người phụ trách', dataIndex: 'teacherName' },
              { title: 'Bắt đầu (VN)', render: (_, r) => localTime(r.startAt).replace('T', ' ') },
              { title: 'Kết thúc', render: (_, r) => localTime(r.endAt).replace('T', ' ') },
              { title: 'Địa điểm', dataIndex: 'location' },
              {
                title: 'Tài liệu',
                render: (_, r) =>
                  r.fileId ? (
                    <a href={`/api/v1/files/${r.fileId}`} target="_blank" rel="noreferrer">
                      Tải tệp
                    </a>
                  ) : (
                    '—'
                  ),
              },
              {
                title: '',
                render: (_, r) =>
                  (manager || (writable && r.teacherId === user?.id)) && (
                    <Button size="small" onClick={() => edit(r)}>
                      Sửa
                    </Button>
                  ),
              },
            ]}
          />
        </>
      )}
      <Modal
        open={!!editing}
        title="Thông tin lịch / giáo án"
        onCancel={() => {
          if (!upload.isPending && !save.isPending) setEditing(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <ErrorView
          error={save.error}
          reload={() => {
            setEditing(null);
            void client.invalidateQueries({ queryKey: ['grading', 'schedules', kind] });
          }}
        />
        <ErrorView error={upload.error} />
        <Form
          form={form}
          layout="vertical"
          disabled={save.isPending}
          onFinish={(v) => {
            if (!upload.isPending && !save.isPending) save.mutate(v);
          }}
        >
          <Form.Item name="title" label="Nội dung" rules={required}>
            <Input maxLength={128} />
          </Form.Item>
          <Form.Item name="classId" label="Lớp" rules={kind === 'executive' ? [] : required}>
            <Select allowClear options={classes.map((c) => ({ value: c.id, label: c.name }))} />
          </Form.Item>
          <Form.Item name="subjectId" label="Môn" rules={kind === 'executive' ? [] : required}>
            <Select allowClear options={subjects.map((s) => ({ value: s.id, label: s.name }))} />
          </Form.Item>
          {manager ? (
            <Form.Item name="teacherId" label="Người phụ trách" rules={kind === 'executive' ? [] : required}>
              <Select allowClear options={teachers.data?.map((t) => ({ value: t.id, label: t.fullName }))} />
            </Form.Item>
          ) : (
            <Form.Item name="teacherId" hidden>
              <InputNumber />
            </Form.Item>
          )}
          <Space>
            <Form.Item name="startAt" label="Bắt đầu (giờ Việt Nam)" rules={required}>
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item name="endAt" label="Kết thúc" rules={required}>
              <Input type="datetime-local" />
            </Form.Item>
          </Space>
          <Form.Item name="periodNumber" label="Tiết">
            <InputNumber min={1} max={15} />
          </Form.Item>
          <Form.Item name="location" label="Địa điểm">
            <Input maxLength={128} />
          </Form.Item>
          <Form.Item name="notes" label="Ghi chú">
            <Input.TextArea maxLength={4000} />
          </Form.Item>
          <Form.Item name="fileId" hidden>
            <Input />
          </Form.Item>
          <Form.Item label="Tệp giáo án / tài liệu (PDF, PNG, JPEG)">
            <Input
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              disabled={upload.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) upload.mutate(file);
                e.target.value = '';
              }}
            />
            {upload.isSuccess && <Tag color="green">Đã tải tệp</Tag>}
            {upload.isPending && <span>Đang tải…</span>}
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={save.isPending} disabled={upload.isPending}>
            Lưu lịch
          </Button>
        </Form>
      </Modal>
    </Card>
  );
}

export function GradesPage() {
  const { user, hasAnyRole, hasRole } = useAuth();
  const manager = !!user?.grants.some(
    (g) =>
      ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu'].includes(g.roleId) &&
      g.scopeType === 'GLOBAL' &&
      g.scopeId === '*'
  );
  const teacher = hasAnyRole(['teacher', 'gv_bomon', 'to_truong', 'to_pho']);
  const homeroom = hasRole('gv_chunhiem');
  const staff = manager || teacher || homeroom;
  const proctor = hasRole('giam_thi');
  const personal = hasAnyRole(['student', 'guardian']);

  const scheduleTabs = [
    ...(staff
      ? [
          { key: 'teaching', label: 'Báo giảng' },
          { key: 'lesson-plans', label: 'Giáo án' },
        ]
      : []),
    ...(staff || proctor
      ? [
          { key: 'proctoring', label: 'Coi thi' },
          { key: 'executive', label: 'Công tác' },
        ]
      : []),
  ];

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tabKeys = [
    ...(staff ? ['book', 'conduct', 'changes'] : []),
    ...(personal ? ['mine'] : []),
    ...scheduleTabs.map((t) => t.key),
  ];
  const activeTab = requestedTab && tabKeys.includes(requestedTab) ? requestedTab : tabKeys[0];

  const day = searchParams.get('date');
  const parsedDay = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T12:00:00Z`) : NaN;
  const scheduleDate =
    day && Number.isFinite(parsedDay) && new Date(parsedDay).toISOString().slice(0, 10) === day
      ? day
      : undefined;

  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: academicApi.years, retry: false });
  const yearOptions =
    years.data && years.data.length > 0
      ? years.data.map((y) => ({ value: y.id, label: y.name, isCurrent: y.isCurrent }))
      : FIXTURE_GRADING_YEARS.map((y) => ({ value: y.id, label: y.name, isCurrent: y.isCurrent }));

  const [selectedYear, setYear] = useState<number>();
  const year =
    selectedYear ??
    yearOptions.find((y) => y.isCurrent)?.value ??
    yearOptions[0]?.value;

  const terms = useQuery({
    queryKey: ['academic', 'terms', year],
    queryFn: () => academicApi.terms(year!),
    enabled: !!year,
    retry: false,
  });
  const termOptions =
    terms.data && terms.data.length > 0
      ? terms.data.map((t) => ({ value: t.id, label: t.name, isCurrent: t.isCurrent }))
      : FIXTURE_GRADING_TERMS.filter((t) => !year || t.academicYearId === year).map((t) => ({
          value: t.id,
          label: t.name,
          isCurrent: t.isCurrent,
        }));

  const [selectedTerm, setTerm] = useState<number>();
  const termId = termOptions.some((t) => t.value === selectedTerm)
    ? selectedTerm
    : (termOptions.find((t) => t.isCurrent)?.value ?? termOptions[0]?.value ?? 5);

  const classes = useQuery({
    queryKey: ['academic', 'classes', year],
    queryFn: () => academicApi.classes({ academicYearId: year, size: 100 }),
    enabled: !!year && (staff || proctor),
    retry: false,
  });
  const classOptions =
    classes.data?.items && classes.data.items.length > 0
      ? classes.data.items.map((c) => ({ value: c.id, label: c.name }))
      : FIXTURE_GRADING_CLASSES.map((c) => ({ value: c.id, label: c.name }));

  const [selectedClassId, setClass] = useState<number>();
  const classId =
    selectedClassId && classOptions.some((c) => c.value === selectedClassId)
      ? selectedClassId
      : classOptions[0]?.value;

  const subjects = useQuery({
    queryKey: ['academic', 'subjects'],
    queryFn: academicApi.subjects,
    enabled: staff || proctor,
    retry: false,
  });

  // Đảm bảo có đủ môn điểm (TOAN...) lẫn môn nhận xét (GDTC, HDTN) để kiểm thử TT22
  const mergedSubjectOptions = (() => {
    const map = new Map<string, string>();
    for (const s of subjects.data ?? []) {
      map.set(s.id, s.name);
    }
    for (const fs of FIXTURE_GRADING_SUBJECTS) {
      if (!map.has(fs.id)) {
        map.set(fs.id, fs.name);
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  })();

  const [selectedSubjectId, setSubject] = useState<string>();
  const subjectId =
    selectedSubjectId && mergedSubjectOptions.some((s) => s.value === selectedSubjectId)
      ? selectedSubjectId
      : (mergedSubjectOptions.find((s) => s.value === 'TOAN')?.value ?? mergedSubjectOptions[0]?.value);

  return (
    <Space direction="vertical" style={{ width: '100%', minWidth: 0 }} size="large">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Typography.Title level={2} style={{ margin: 0, color: '#173B5B' }}>
          Sổ điểm Thông tư 22 & Kế hoạch giảng dạy
        </Typography.Title>
        {(manager || homeroom || personal) && (
          <Link to="/portal/hoc-ba">
            <Button icon={<FileSpreadsheet size={16} />}>Mở Học bạ 3 năm & Ký duyệt</Button>
          </Link>
        )}
      </div>

      <Space wrap>
        <Select
          aria-label="Năm học sổ điểm"
          style={{ width: 175 }}
          placeholder="Năm học"
          value={year}
          onChange={(v) => {
            setYear(v);
            setClass(undefined);
          }}
          options={yearOptions.map((y) => ({ value: y.value, label: y.label }))}
        />
        <Select
          aria-label="Học kỳ sổ điểm"
          style={{ width: 175 }}
          placeholder="Học kỳ"
          value={termId}
          onChange={setTerm}
          options={termOptions.map((t) => ({ value: t.value, label: t.label }))}
        />
        {staff && (
          <>
            <Select
              aria-label="Lớp sổ điểm"
              style={{ width: 145 }}
              placeholder="Lớp"
              value={classId}
              onChange={setClass}
              options={classOptions}
            />
            {activeTab === 'book' && (
              <Select
                aria-label="Môn sổ điểm"
                style={{ width: 220 }}
                placeholder="Môn học"
                showSearch
                optionFilterProp="label"
                value={subjectId}
                onChange={setSubject}
                options={mergedSubjectOptions}
              />
            )}
          </>
        )}
      </Space>

      <Tabs
        activeKey={activeTab}
        onChange={(key) => {
          const next = new URLSearchParams(searchParams);
          next.set('tab', key);
          next.delete('date');
          setSearchParams(next, { replace: true });
        }}
        destroyOnHidden
        items={[
          ...(staff
            ? [
                {
                  key: 'book',
                  label: 'Bảng điểm lớp (TT22)',
                  children:
                    classId && termId && subjectId ? (
                      <Tt22GradebookPanel
                        key={`${classId}-${termId}-${subjectId}`}
                        classId={classId}
                        classNameLabel={classOptions.find((c) => c.value === classId)?.label}
                        termId={termId}
                        subjectId={subjectId}
                      />
                    ) : (
                      <Alert type="info" message="Chọn lớp, học kỳ và môn học để mở sổ điểm Thông tư 22." />
                    ),
                },
                {
                  key: 'conduct',
                  label: 'Tổng kết lớp & Rèn luyện',
                  children:
                    classId && termId ? (
                      <ClassConductSummaryPanel
                        key={`conduct-${classId}-${termId}`}
                        classId={classId}
                        termId={termId}
                      />
                    ) : (
                      <Alert type="info" message="Chọn lớp và học kỳ để xem bảng tổng kết & rèn luyện." />
                    ),
                },
                {
                  key: 'changes',
                  label: 'Phê duyệt sửa điểm',
                  children: <ScoreChangeApprovalsPanel canResolve={manager} />,
                },
              ]
            : []),
          ...(personal
            ? [
                {
                  key: 'mine',
                  label: 'Điểm của bạn / con',
                  children: <MyPublishedGradesPanel academicYearId={year} />,
                },
              ]
            : []),
          ...scheduleTabs.map((tab) => ({
            ...tab,
            children: (
              <Schedules
                key={`${tab.key}-${scheduleDate || ''}`}
                kind={tab.key}
                classes={classes.data?.items ?? []}
                subjects={subjects.data ?? []}
                manager={manager}
                teacher={teacher}
                initialDate={scheduleDate}
              />
            ),
          })),
        ]}
      />
    </Space>
  );
}
