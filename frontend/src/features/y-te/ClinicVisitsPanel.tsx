import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { PlusCircle } from 'lucide-react';
import type { SchoolClass } from '@/types/academic';
import type { SchoolHealthAccess } from './access';
import { schoolHealthApi } from './api';
import { ClinicVisitFormModal } from './ClinicVisitFormModal';
import {
  CLINIC_DISPOSITION_LABELS,
  formatHealthDateTime,
  formatSchoolHealthError,
  getClinicDispositionColor,
  getClinicDispositionLabel,
  getGuardianNotifyColor,
  getGuardianNotifyLabel,
} from './labels';
import type { ClinicVisitDto, StudentHealthRecordDto } from './types';

export interface ClinicVisitsPanelProps {
  access: SchoolHealthAccess;
  academicYearId?: number;
  classes: SchoolClass[];
  studentOptions: StudentHealthRecordDto[];
  selectedStudentId?: number;
  personalVisits?: ClinicVisitDto[];
  personalLoading?: boolean;
  personalError?: unknown;
  quickVisitStudent?: StudentHealthRecordDto | null;
  onClearQuickVisitStudent?: () => void;
}

function buildCurrentLocalIsoMinute(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export const ClinicVisitsPanel: React.FC<ClinicVisitsPanelProps> = ({
  access,
  academicYearId,
  classes,
  studentOptions,
  selectedStudentId,
  personalVisits,
  personalLoading = false,
  personalError = null,
  quickVisitStudent,
  onClearQuickVisitStudent,
}) => {
  const [classFilter, setClassFilter] = useState<number | undefined>(undefined);
  const [dispositionFilter, setDispositionFilter] = useState<string | undefined>(undefined);
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [defaultVisitedAt, setDefaultVisitedAt] = useState('2026-11-28T08:30');

  const scopedClasses =
    access.roleMode === 'HOMEROOM' && access.homeroomClassIds.length > 0
      ? classes.filter((c) => access.homeroomClassIds.includes(c.id))
      : classes;

  const effectiveClassFilter =
    classFilter ??
    (access.roleMode === 'HOMEROOM' && scopedClasses.length === 1 ? scopedClasses[0].id : undefined);

  const visitsQuery = useQuery({
    queryKey: [
      'school-health',
      'clinic-visits',
      access.roleMode,
      academicYearId,
      effectiveClassFilter,
      selectedStudentId,
      dispositionFilter,
      searchText,
      page,
    ],
    queryFn: () =>
      schoolHealthApi.listClinicVisits({
        academicYearId,
        classId: effectiveClassFilter,
        studentId: selectedStudentId,
        disposition: dispositionFilter,
        q: searchText || undefined,
        page,
        size: 20,
      }),
    enabled: !access.isPersonalOrChildScope,
    retry: false,
  });

  const isQuickModalOpen = Boolean(quickVisitStudent) && access.canRecordClinicVisits;
  const effectiveModalOpen = modalOpen || isQuickModalOpen;

  const handleOpenCreate = () => {
    setDefaultVisitedAt(buildCurrentLocalIsoMinute());
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    if (onClearQuickVisitStudent) {
      onClearQuickVisitStudent();
    }
  };

  const columns: ColumnsType<ClinicVisitDto> = [
    {
      title: 'Thời gian đến',
      dataIndex: 'visitedAt',
      key: 'visitedAt',
      width: 155,
      render: (val: string) => (
        <span style={{ fontWeight: 500 }}>{formatHealthDateTime(val)}</span>
      ),
    },
    {
      title: 'Học sinh / Lớp',
      key: 'student',
      width: 185,
      render: (_, v) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>{v.studentName}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <code>{v.studentCode}</code> · Lớp {v.className}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Triệu chứng & Chỉ số sinh hiệu',
      key: 'symptoms',
      width: 230,
      render: (_, v) => (
        <Space direction="vertical" size={2}>
          <span>{v.symptoms}</span>
          {(v.temperatureC != null || v.bloodPressure) && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {v.temperatureC != null ? `Nhiệt độ: ${v.temperatureC}°C` : ''}
              {v.temperatureC != null && v.bloodPressure ? ' · ' : ''}
              {v.bloodPressure ? `HA: ${v.bloodPressure}` : ''}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Xử trí ban đầu & Thuốc / Vật tư',
      key: 'treatment',
      width: 245,
      render: (_, v) => (
        <Space direction="vertical" size={2}>
          <span>{v.initialTreatment}</span>
          {v.medicinesUsed && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Thuốc/VT: {v.medicinesUsed}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Thông báo phụ huynh',
      key: 'guardianNotified',
      width: 185,
      render: (_, v) => (
        <Space direction="vertical" size={2}>
          <Tag color={getGuardianNotifyColor(v.guardianNotifyStatus, v.guardianNotified)}>
            {getGuardianNotifyLabel(v.guardianNotifyStatus, v.guardianNotified)}
          </Tag>
          {v.guardianContactNotes && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {v.guardianContactNotes}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Quyết định',
      dataIndex: 'disposition',
      key: 'disposition',
      width: 175,
      render: (disp: string) => (
        <Tag color={getClinicDispositionColor(disp)}>{getClinicDispositionLabel(disp)}</Tag>
      ),
    },
  ];

  const rawItems = access.isPersonalOrChildScope
    ? (personalVisits ?? [])
    : (visitsQuery.data?.items ?? []);
  const items =
    access.isPersonalOrChildScope && dispositionFilter
      ? rawItems.filter((v) => v.disposition === dispositionFilter)
      : rawItems;
  const activeLoading = access.isPersonalOrChildScope ? personalLoading : visitsQuery.isLoading;
  const activeError = access.isPersonalOrChildScope ? personalError : visitsQuery.error;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Card size="small" style={{ borderRadius: 8 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            alignItems: 'center',
            width: '100%',
            minWidth: 0,
          }}
        >
          <Space wrap style={{ maxWidth: '100%' }}>
            {!access.isPersonalOrChildScope && (
              <>
                <Input.Search
                  allowClear
                  aria-label="Tìm kiếm lượt đến phòng y tế"
                  placeholder="Tìm học sinh, triệu chứng..."
                  style={{ width: 230, maxWidth: '100%' }}
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setPage(1);
                  }}
                />
                <Select
                  allowClear={scopedClasses.length > 1}
                  aria-label="Lọc lớp phòng y tế"
                  placeholder="Tất cả lớp"
                  style={{ width: 145, maxWidth: '100%' }}
                  value={effectiveClassFilter}
                  onChange={(val) => {
                    setClassFilter(val);
                    setPage(1);
                  }}
                  options={scopedClasses.map((c) => ({ value: c.id, label: `Lớp ${c.name}` }))}
                />
              </>
            )}

            <Select
              allowClear
              aria-label="Lọc quyết định phòng y tế"
              placeholder="Quyết định xử trí"
              style={{ width: 205, maxWidth: '100%' }}
              value={dispositionFilter}
              onChange={(val) => {
                setDispositionFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'TREATED', label: CLINIC_DISPOSITION_LABELS.TREATED },
                { value: 'MONITORING', label: CLINIC_DISPOSITION_LABELS.MONITORING },
                { value: 'SENT_HOME', label: CLINIC_DISPOSITION_LABELS.SENT_HOME },
                { value: 'REFERRED', label: CLINIC_DISPOSITION_LABELS.REFERRED },
              ]}
            />
          </Space>

          {access.canRecordClinicVisits && (
            <Button
              type="primary"
              icon={<PlusCircle size={16} />}
              onClick={handleOpenCreate}
            >
              Ghi lượt đến phòng y tế
            </Button>
          )}
        </div>
      </Card>

      {activeError ? (
        <Alert
          type="error"
          showIcon
          message="Không thể tải sổ theo dõi lượt đến phòng y tế"
          description={formatSchoolHealthError(activeError)}
          action={
            !access.isPersonalOrChildScope ? (
              <Button size="small" onClick={() => void visitsQuery.refetch()}>
                Thử lại
              </Button>
            ) : undefined
          }
        />
      ) : null}

      <Card style={{ borderRadius: 8 }} styles={{ body: { padding: 12, overflowX: 'hidden' } }}>
        {!activeLoading && items.length === 0 ? (
          <Empty description="Chưa ghi nhận lượt đến phòng y tế nào trong phạm vi đang chọn." />
        ) : (
          <Table<ClinicVisitDto>
            rowKey="id"
            size="small"
            loading={activeLoading}
            scroll={{ x: 980 }}
            dataSource={items}
            columns={columns}
            pagination={
              access.isPersonalOrChildScope
                ? false
                : {
                    current: page,
                    pageSize: 20,
                    total: visitsQuery.data?.totalElements ?? items.length,
                    showSizeChanger: false,
                    onChange: (next) => setPage(next),
                  }
            }
          />
        )}
      </Card>

      <ClinicVisitFormModal
        open={effectiveModalOpen}
        editingVisit={null}
        preselectedStudent={quickVisitStudent}
        defaultVisitedAt={defaultVisitedAt}
        studentOptions={studentOptions}
        onClose={handleCloseModal}
      />
    </Space>
  );
};
