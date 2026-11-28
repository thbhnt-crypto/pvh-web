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
import { AlertTriangle, Edit3, Eye, Stethoscope } from 'lucide-react';
import type { SchoolClass } from '@/types/academic';
import type { SchoolHealthAccess } from './access';
import { schoolHealthApi } from './api';
import { HealthRecordDetailModal } from './HealthRecordDetailModal';
import {
  BMI_CATEGORY_LABELS,
  VISION_CATEGORY_LABELS,
  formatSchoolHealthError,
  getBhytStatusColor,
  getBhytStatusLabel,
  getBmiCategoryColor,
  getBmiCategoryLabel,
  getVisionCategoryColor,
  getVisionCategoryLabel,
} from './labels';
import type { StudentHealthRecordDto } from './types';

export interface HealthRecordsPanelProps {
  access: SchoolHealthAccess;
  academicYearId?: number;
  classes: SchoolClass[];
  selectedStudentId?: number;
  personalProfile?: StudentHealthRecordDto | null;
  personalLoading?: boolean;
  personalError?: unknown;
  onQuickRecordVisit?: (student: StudentHealthRecordDto) => void;
}

export const HealthRecordsPanel: React.FC<HealthRecordsPanelProps> = ({
  access,
  academicYearId,
  classes,
  selectedStudentId,
  personalProfile,
  personalLoading = false,
  personalError = null,
  onQuickRecordVisit,
}) => {
  const [gradeFilter, setGradeFilter] = useState<number | undefined>(undefined);
  const [classFilter, setClassFilter] = useState<number | undefined>(undefined);
  const [bmiFilter, setBmiFilter] = useState<string | undefined>(undefined);
  const [visionFilter, setVisionFilter] = useState<string | undefined>(undefined);
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);

  const [detailStudentId, setDetailStudentId] = useState<number | null>(null);
  const [detailSummary, setDetailSummary] = useState<StudentHealthRecordDto | null>(null);
  const [openInEdit, setOpenInEdit] = useState(false);

  const isHomeroom = access.roleMode === 'HOMEROOM';
  const scopedClasses =
    isHomeroom && access.homeroomClassIds.length > 0
      ? classes.filter((c) => access.homeroomClassIds.includes(c.id))
      : classes;

  const effectiveClassFilter =
    classFilter ??
    (isHomeroom ? (scopedClasses[0]?.id ?? access.homeroomClassIds[0]) : undefined);

  const recordsQuery = useQuery({
    queryKey: [
      'school-health',
      'records',
      access.roleMode,
      academicYearId,
      gradeFilter,
      effectiveClassFilter,
      bmiFilter,
      visionFilter,
      searchText,
      page,
    ],
    queryFn: () =>
      schoolHealthApi.listRecords(
        {
          academicYearId,
          gradeLevel: gradeFilter,
          classId: effectiveClassFilter,
          bmiCategory: bmiFilter,
          visionCategory: visionFilter,
          q: searchText || undefined,
          page,
          size: 20,
        },
        access
      ),
    enabled: !isHomeroom && !access.isPersonalOrChildScope,
    retry: false,
  });

  const classAlertsQuery = useQuery({
    queryKey: ['school-health', 'class-alerts', effectiveClassFilter],
    queryFn: () => schoolHealthApi.getClassAlerts(effectiveClassFilter!),
    enabled: isHomeroom && effectiveClassFilter != null,
    retry: false,
  });

  const rawItems = access.isPersonalOrChildScope
    ? personalProfile
      ? [personalProfile]
      : []
    : isHomeroom
      ? (classAlertsQuery.data?.items ?? [])
      : (recordsQuery.data?.items ?? []);

  const searchFilteredItems =
    isHomeroom && searchText.trim()
      ? rawItems.filter((item) => {
          const q = searchText.trim().toLowerCase();
          return (
            item.fullName.toLowerCase().includes(q) ||
            item.studentCode.toLowerCase().includes(q) ||
            (item.allergyWarnings ?? '').toLowerCase().includes(q) ||
            (item.exerciseNotes ?? '').toLowerCase().includes(q)
          );
        })
      : rawItems;

  const displayedItems =
    selectedStudentId != null && !isHomeroom
      ? searchFilteredItems.filter((item) => item.studentId === selectedStudentId)
      : searchFilteredItems;

  const activeLoading = access.isPersonalOrChildScope
    ? personalLoading
    : isHomeroom
      ? classAlertsQuery.isLoading
      : recordsQuery.isLoading;

  const activeError = access.isPersonalOrChildScope
    ? personalError
    : isHomeroom
      ? classAlertsQuery.error
      : recordsQuery.error;

  const openDetailModal = (rec: StudentHealthRecordDto, opts?: { edit?: boolean }) => {
    setDetailStudentId(rec.studentId);
    setDetailSummary(rec);
    setOpenInEdit(Boolean(opts?.edit));
  };

  const columns: ColumnsType<StudentHealthRecordDto> = [
    {
      title: 'Mã HS',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 115,
      render: (code: string) => <code style={{ fontWeight: 600 }}>{code}</code>,
    },
    {
      title: 'Học sinh',
      dataIndex: 'fullName',
      key: 'fullName',
      width: 190,
      render: (name: string, rec) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>{name}</div>
          {rec.className && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Lớp {rec.className}
            </Typography.Text>
          )}
        </div>
      ),
    },
    ...(isHomeroom
      ? [
          {
            title: 'Liên hệ khẩn cấp',
            key: 'emergencyContact',
            width: 210,
            render: (_: unknown, rec: StudentHealthRecordDto) =>
              rec.emergencyContactName || rec.emergencyContactPhone ? (
                <span>
                  {[rec.emergencyContactName, rec.emergencyContactPhone].filter(Boolean).join(' — ')}
                </span>
              ) : (
                <Typography.Text type="secondary">Chưa cập nhật</Typography.Text>
              ),
          },
        ]
      : [
          {
            title: 'Chiều cao / Cân nặng / BMI',
            key: 'bmi',
            width: 215,
            render: (_: unknown, rec: StudentHealthRecordDto) => (
              <Space direction="vertical" size={2}>
                <span>
                  {rec.heightCm != null ? `${rec.heightCm} cm` : '—'} ·{' '}
                  {rec.weightKg != null ? `${rec.weightKg} kg` : '—'}
                  {rec.bmi != null ? ` (BMI ${rec.bmi.toFixed(1)})` : ''}
                </span>
                <Tag color={getBmiCategoryColor(rec.bmiCategory)}>
                  {getBmiCategoryLabel(rec.bmiCategory)}
                </Tag>
              </Space>
            ),
          },
          {
            title: 'Thị lực',
            key: 'vision',
            width: 175,
            render: (_: unknown, rec: StudentHealthRecordDto) => (
              <Space direction="vertical" size={2}>
                <span>
                  T: {rec.visionLeft || '—'} · P: {rec.visionRight || '—'}
                </span>
                <Tag color={getVisionCategoryColor(rec.visionCategory)}>
                  {getVisionCategoryLabel(rec.visionCategory)}
                </Tag>
              </Space>
            ),
          },
        ]),
    {
      title: isHomeroom ? 'Cảnh báo dị ứng & Lưu ý chăm sóc đặc biệt' : 'Cảnh báo dị ứng & Vận động',
      key: 'allergyWarnings',
      width: 260,
      render: (_, rec) => {
        if (!rec.allergyWarnings && !rec.exerciseNotes) {
          return <Typography.Text type="secondary">Không có lưu ý đặc biệt</Typography.Text>;
        }
        return (
          <Space direction="vertical" size={2}>
            {rec.allergyWarnings && (
              <Tag color="warning" style={{ whiteSpace: 'normal', marginInlineEnd: 0 }}>
                <AlertTriangle size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                {rec.allergyWarnings}
              </Tag>
            )}
            {rec.exerciseNotes && (
              <Typography.Text style={{ fontSize: 12 }}>{rec.exerciseNotes}</Typography.Text>
            )}
          </Space>
        );
      },
    },
    ...(access.canViewSensitiveMedical
      ? [
          {
            title: 'Bệnh mãn tính (Nhạy cảm)',
            key: 'sensitiveMedical',
            width: 195,
            render: (_: unknown, rec: StudentHealthRecordDto) =>
              rec.sensitiveMedical?.chronicDiseases ? (
                <Tag color="volcano" style={{ whiteSpace: 'normal' }}>
                  {rec.sensitiveMedical.chronicDiseases}
                </Tag>
              ) : (
                <Typography.Text type="secondary">Không ghi nhận</Typography.Text>
              ),
          },
        ]
      : []),
    ...(!isHomeroom
      ? [
          {
            title: 'Thẻ BHYT',
            key: 'bhyt',
            width: 165,
            render: (_: unknown, rec: StudentHealthRecordDto) => (
              <Space direction="vertical" size={2}>
                {rec.bhytCardNumber ? (
                  <code style={{ fontSize: 12 }}>{rec.bhytCardNumber}</code>
                ) : (
                  <Typography.Text type="secondary">Chưa có mã thẻ</Typography.Text>
                )}
                <Tag color={getBhytStatusColor(rec.bhytStatus)}>
                  {getBhytStatusLabel(rec.bhytStatus)}
                </Tag>
              </Space>
            ),
          },
        ]
      : []),
    {
      title: 'Thao tác',
      key: 'actions',
      width: access.canRecordClinicVisits ? 210 : 120,
      render: (_, rec) => (
        <Space wrap size={6}>
          <Button
            size="small"
            icon={<Eye size={14} />}
            onClick={() => openDetailModal(rec)}
            aria-label={`Xem hồ sơ sức khỏe ${rec.fullName}`}
          >
            Chi tiết
          </Button>
          {access.canEditHealthRecords && (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<Edit3 size={14} />}
              onClick={() => openDetailModal(rec, { edit: true })}
              aria-label={`Cập nhật sức khỏe ${rec.fullName}`}
            >
              Sửa
            </Button>
          )}
          {access.canRecordClinicVisits && onQuickRecordVisit && (
            <Button
              size="small"
              icon={<Stethoscope size={14} />}
              onClick={() => onQuickRecordVisit(rec)}
              aria-label={`Ghi lượt khám cho ${rec.fullName}`}
            >
              Ghi khám
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      {!access.isPersonalOrChildScope && (
        <Card size="small" style={{ borderRadius: 8 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              alignItems: 'center',
              width: '100%',
              minWidth: 0,
            }}
          >
            <Input.Search
              allowClear
              aria-label="Tìm kiếm hồ sơ sức khỏe học sinh"
              placeholder="Tìm tên, mã học sinh, dị ứng..."
              style={{ width: 250, maxWidth: '100%' }}
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
            />

            {access.roleMode !== 'HOMEROOM' && (
              <Select
                allowClear
                aria-label="Lọc khối sức khỏe"
                placeholder="Tất cả khối"
                style={{ width: 140, maxWidth: '100%' }}
                value={gradeFilter}
                onChange={(val) => {
                  setGradeFilter(val);
                  setClassFilter(undefined);
                  setPage(1);
                }}
                options={[
                  { value: 10, label: 'Khối 10' },
                  { value: 11, label: 'Khối 11' },
                  { value: 12, label: 'Khối 12' },
                ]}
              />
            )}

            <Select
              allowClear={scopedClasses.length > 1}
              aria-label="Lọc lớp sức khỏe"
              placeholder="Lọc theo lớp"
              style={{ width: 155, maxWidth: '100%' }}
              value={effectiveClassFilter}
              onChange={(val) => {
                setClassFilter(val);
                setPage(1);
              }}
              options={scopedClasses
                .filter((c) => !gradeFilter || c.gradeLevel === gradeFilter)
                .map((c) => ({ value: c.id, label: `Lớp ${c.name}` }))}
            />

            <Select
              allowClear
              aria-label="Lọc phân loại BMI"
              placeholder="Thể trạng BMI"
              style={{ width: 165, maxWidth: '100%' }}
              value={bmiFilter}
              onChange={(val) => {
                setBmiFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'UNDERWEIGHT', label: BMI_CATEGORY_LABELS.UNDERWEIGHT },
                { value: 'NORMAL', label: BMI_CATEGORY_LABELS.NORMAL },
                { value: 'OVERWEIGHT', label: BMI_CATEGORY_LABELS.OVERWEIGHT },
                { value: 'OBESE', label: BMI_CATEGORY_LABELS.OBESE },
              ]}
            />

            <Select
              allowClear
              aria-label="Lọc phân loại thị lực"
              placeholder="Phân loại thị lực"
              style={{ width: 185, maxWidth: '100%' }}
              value={visionFilter}
              onChange={(val) => {
                setVisionFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'NORMAL', label: VISION_CATEGORY_LABELS.NORMAL },
                { value: 'MILD_MYOPIA', label: VISION_CATEGORY_LABELS.MILD_MYOPIA },
                { value: 'MODERATE_MYOPIA', label: VISION_CATEGORY_LABELS.MODERATE_MYOPIA },
                { value: 'SEVERE_MYOPIA', label: VISION_CATEGORY_LABELS.SEVERE_MYOPIA },
                { value: 'ASTIGMATISM', label: VISION_CATEGORY_LABELS.ASTIGMATISM },
              ]}
            />
          </div>
        </Card>
      )}

      {Boolean(activeError) && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách hồ sơ sức khỏe"
          description={formatSchoolHealthError(activeError)}
          action={
            <Button
              size="small"
              onClick={() =>
                void (isHomeroom ? classAlertsQuery.refetch() : recordsQuery.refetch())
              }
            >
              Thử lại
            </Button>
          }
        />
      )}

      <Card style={{ borderRadius: 8 }} styles={{ body: { padding: 12, overflowX: 'hidden' } }}>
        {!activeLoading && displayedItems.length === 0 ? (
          <Empty description="Chưa có hồ sơ sức khỏe học sinh phù hợp với bộ lọc hiện tại." />
        ) : (
          <Table<StudentHealthRecordDto>
            rowKey="studentId"
            size="small"
            loading={activeLoading}
            scroll={{ x: isHomeroom ? 760 : 960 }}
            dataSource={displayedItems}
            columns={columns}
            pagination={
              access.isPersonalOrChildScope || isHomeroom
                ? false
                : {
                    current: page,
                    pageSize: 20,
                    total: recordsQuery.data?.totalElements ?? displayedItems.length,
                    showSizeChanger: false,
                    onChange: (nextPage) => setPage(nextPage),
                  }
            }
          />
        )}
      </Card>

      <HealthRecordDetailModal
        key={`${detailStudentId ?? 'closed'}-${openInEdit ? 'edit' : 'view'}`}
        open={detailStudentId !== null}
        studentId={detailStudentId}
        summaryRecord={detailSummary}
        access={access}
        initialEditMode={openInEdit}
        onClose={() => {
          setDetailStudentId(null);
          setDetailSummary(null);
          setOpenInEdit(false);
        }}
      />
    </Space>
  );
};
