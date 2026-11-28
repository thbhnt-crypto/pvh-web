import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Row,
  Select,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { GraduationCap, Printer, Save } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { computeGraduationAccess } from './access';
import { totNghiepApi } from './api';
import { EligibilityCheckPanel } from './EligibilityCheckPanel';
import { ExamSubjectRegistrationPanel } from './ExamSubjectRegistrationPanel';
import { GraduationRecognitionPanel } from './GraduationRecognitionPanel';
import {
  formatDateVn,
  formatScore2,
  getCandidateStatusColor,
  getCandidateStatusLabel,
  getExamStatusColor,
  getExamStatusLabel,
  getGraduationSubjectLabel,
  sanitizeGraduationError,
  validateElectiveSelection,
} from './labels';
import { ProvisionalCertificatePrintModal } from './ProvisionalCertificatePrintModal';
import type {
  GraduationCandidateDto,
  GraduationExamDto,
  MyGraduationRegistrationDto,
} from './types';

const EMPTY_EXAMS: GraduationExamDto[] = [];
const EMPTY_CANDIDATES: GraduationCandidateDto[] = [];

const StudentPersonalGraduationView: React.FC<{
  registrations: MyGraduationRegistrationDto[];
  loading: boolean;
  onRefresh: () => void;
}> = ({ registrations, loading, onRefresh }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const current = registrations[selectedIndex] ?? registrations[0] ?? null;

  const [elective1, setElective1] = useState<string | undefined>(undefined);
  const [elective2, setElective2] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [certHtml, setCertHtml] = useState<string | null>(null);

  const effectiveE1 = elective1 ?? current?.candidate.electiveSubjects[0] ?? undefined;
  const effectiveE2 = elective2 ?? current?.candidate.electiveSubjects[1] ?? undefined;

  const saveMyRegMutation = useMutation({
    mutationFn: () => {
      if (!current) throw new Error('Chưa có hồ sơ kỳ thi.');
      const err = validateElectiveSelection(
        effectiveE1,
        effectiveE2,
        current.candidate.selectableSubjects
      );
      if (err) throw new Error(err);
      return totNghiepApi.registerElectives(current.exam.id, current.candidate.studentId, {
        version: current.candidate.version,
        electiveSubjects: [effectiveE1!, effectiveE2!],
      });
    },
    onSuccess: () => {
      setSubmitError(null);
      setElective1(undefined);
      setElective2(undefined);
      void message.success('Đã lưu phiếu đăng ký 02 môn thi tự chọn Tốt nghiệp THPT.');
      onRefresh();
    },
    onError: (err) => {
      setSubmitError(sanitizeGraduationError(err, 'Không thể lưu phiếu đăng ký môn thi.'));
    },
  });

  const certMutation = useMutation({
    mutationFn: () =>
      totNghiepApi.getCertificateHtml(current!.exam.id, current!.candidate.studentId),
    onSuccess: (html) => {
      setSubmitError(null);
      setCertHtml(html);
    },
    onError: (err) => {
      setSubmitError(
        sanitizeGraduationError(err, 'Không thể tải Giấy chứng nhận tốt nghiệp tạm thời.')
      );
    },
  });

  if (loading) {
    return (
      <Card>
        <div style={{ textAlign: 'center', padding: 24 }}>
          <Spin />
        </div>
      </Card>
    );
  }

  if (!current) {
    return (
      <Alert
        data-testid="graduation-student-not-grade12"
        type="info"
        showIcon
        message="Chưa có hồ sơ dự thi Tốt nghiệp THPT"
        description="Học sinh chỉ có hồ sơ đăng ký dự thi Tốt nghiệp THPT khi thuộc khối lớp 12 trong kỳ thi được nhà trường mở."
      />
    );
  }

  const { exam, candidate } = current;
  const canEditElectives =
    exam.status === 'REGISTRATION' &&
    (candidate.status === 'NOT_REGISTERED' || candidate.status === 'REGISTERED');

  const liveError =
    canEditElectives && (effectiveE1 || effectiveE2)
      ? validateElectiveSelection(effectiveE1, effectiveE2, candidate.selectableSubjects)
      : null;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {registrations.length > 1 && (
        <Select
          aria-label="Chọn kỳ thi tốt nghiệp của em"
          style={{ width: 320, maxWidth: '100%' }}
          value={selectedIndex}
          onChange={(idx) => {
            setSelectedIndex(idx);
            setElective1(undefined);
            setElective2(undefined);
          }}
          options={registrations.map((r, i) => ({
            value: i,
            label: `${r.exam.name} (${getExamStatusLabel(r.exam.status, r.exam.statusLabel)})`,
          }))}
        />
      )}

      {submitError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setSubmitError(null)}
          message={submitError}
        />
      )}

      <Card
        title={
          <Space wrap>
            <strong style={{ color: '#173B5B' }}>{exam.name}</strong>
            <Tag color={getExamStatusColor(exam.status)}>
              {getExamStatusLabel(exam.status, exam.statusLabel)}
            </Tag>
            <Tag color={getCandidateStatusColor(candidate.status)}>
              {getCandidateStatusLabel(candidate.status, candidate.statusLabel)}
            </Tag>
          </Space>
        }
        extra={
          candidate.decision?.graduated === true ? (
            <Button
              type="primary"
              size="small"
              icon={<Printer size={14} />}
              loading={certMutation.isPending}
              onClick={() => certMutation.mutate()}
            >
              In giấy chứng nhận tạm thời
            </Button>
          ) : null
        }
      >
        <Descriptions
          bordered
          size="small"
          column={{ xs: 1, sm: 2, md: 3 }}
          style={{ marginBottom: 16 }}
          items={[
            { key: 'name', label: 'Học sinh', children: <strong>{candidate.fullName}</strong> },
            { key: 'code', label: 'Mã HS', children: <code>{candidate.studentCode}</code> },
            { key: 'class', label: 'Lớp 12', children: <Tag color="geekblue">{candidate.className}</Tag> },
            {
              key: 'window',
              label: 'Thời hạn đăng ký',
              children: `${formatDateVn(exam.registrationOpens)} – ${formatDateVn(exam.registrationCloses)}`,
            },
            { key: 'examDate', label: 'Ngày thi', children: formatDateVn(exam.examDate) },
            {
              key: 'elig',
              label: 'Điều kiện học vụ',
              children: candidate.eligibility.eligible ? (
                <Tag color="success">Đủ điều kiện học vụ</Tag>
              ) : candidate.eligibility.pending ? (
                <Tag color="processing">Chờ khóa tổng kết lớp 12</Tag>
              ) : (
                <Tag color="error">Chưa đủ điều kiện</Tag>
              ),
            },
            {
              key: 'required',
              label: '02 Môn bắt buộc',
              children: (
                <Space size={4}>
                  <Tag color="blue">Toán</Tag>
                  <Tag color="blue">Ngữ văn</Tag>
                </Space>
              ),
            },
            {
              key: 'averages',
              label: 'ĐTB 3 năm THPT',
              span: 2,
              children: (
                <Space size={6} wrap>
                  {candidate.eligibility.yearAverages.map((ya) => (
                    <Tag key={ya.gradeLevel} color={ya.signed ? 'green' : 'gold'}>
                      Lớp {ya.gradeLevel}: {formatScore2(ya.average)} ({ya.sourceLabel})
                    </Tag>
                  ))}
                </Space>
              ),
            },
          ]}
        />

        {liveError && (
          <Alert
            role="alert"
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Lựa chọn 02 môn tự chọn chưa hợp lệ"
            description={liveError}
          />
        )}

        <Row gutter={[16, 12]}>
          <Col xs={24} md={12}>
            <Typography.Text strong>Môn tự chọn 1</Typography.Text>
            <Select
              aria-label="Môn tự chọn 1"
              style={{ width: '100%', marginTop: 6 }}
              disabled={!canEditElectives}
              placeholder="Chọn môn tự chọn thứ nhất"
              value={effectiveE1}
              onChange={(val) => setElective1(val)}
              options={candidate.selectableSubjects.map((s) => ({
                value: s.code,
                label: s.label,
              }))}
            />
          </Col>
          <Col xs={24} md={12}>
            <Typography.Text strong>Môn tự chọn 2</Typography.Text>
            <Select
              aria-label="Môn tự chọn 2"
              style={{ width: '100%', marginTop: 6 }}
              disabled={!canEditElectives}
              placeholder="Chọn môn tự chọn thứ hai"
              value={effectiveE2}
              onChange={(val) => setElective2(val)}
              options={candidate.selectableSubjects.map((s) => ({
                value: s.code,
                label: s.label,
              }))}
            />
          </Col>
        </Row>

        {canEditElectives && (
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              type="primary"
              icon={<Save size={15} />}
              disabled={Boolean(liveError)}
              loading={saveMyRegMutation.isPending}
              onClick={() => saveMyRegMutation.mutate()}
            >
              Lưu phiếu đăng ký môn thi
            </Button>
          </div>
        )}

        {candidate.result && (
          <Card size="small" style={{ marginTop: 16, background: '#F8FAFC' }} title="Kết quả thi & Điểm xét tốt nghiệp (Mô phỏng)">
            <Space wrap size={[8, 8]}>
              <Tag color="geekblue">SBD: {candidate.result.examNumber}</Tag>
              {candidate.result.scores.map((s) => (
                <Tag key={s.subjectId}>
                  {getGraduationSubjectLabel(s.subjectId)}: <strong>{formatScore2(s.score)}</strong>
                </Tag>
              ))}
              <Tag color="purple">ĐXTN: {formatScore2(candidate.result.graduationScore)}</Tag>
              {candidate.decision && (
                <Tag color={candidate.decision.graduated ? 'success' : 'error'}>
                  {candidate.decision.graduated ? 'Đã công nhận tốt nghiệp' : 'Không công nhận tốt nghiệp'} ({candidate.decision.decisionReference})
                </Tag>
              )}
            </Space>
          </Card>
        )}
      </Card>

      <ProvisionalCertificatePrintModal
        open={Boolean(certHtml)}
        studentName={candidate.fullName}
        certificateHtml={certHtml}
        onClose={() => setCertHtml(null)}
      />
    </Space>
  );
};

export const GraduationPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const access = useMemo(() => computeGraduationAccess(user), [user]);

  const requestedTab = searchParams.get('tab') || 'eligibility';
  const [activeTab, setActiveTab] = useState<string>(requestedTab);
  const [selectedExamId, setSelectedExamId] = useState<number | undefined>(undefined);
  const [selectedClassId, setSelectedClassId] = useState<number | undefined>(undefined);

  const examsQuery = useQuery({
    queryKey: ['tot-nghiep', 'exams', user?.id],
    queryFn: () => totNghiepApi.listExams(),
    enabled: access.isSchoolManager,
    retry: false,
  });

  const exams = examsQuery.data ?? EMPTY_EXAMS;
  const activeExam = useMemo(() => {
    if (selectedExamId) {
      const found = exams.find((e) => e.id === selectedExamId);
      if (found) return found;
    }
    return exams[0] ?? null;
  }, [exams, selectedExamId]);

  const candidatesQuery = useQuery({
    queryKey: ['tot-nghiep', 'candidates', activeExam?.id, selectedClassId],
    queryFn: () =>
      totNghiepApi.listCandidates(activeExam!.id, {
        classId: selectedClassId,
      }),
    enabled: access.isSchoolManager && Boolean(activeExam?.id),
    retry: false,
  });

  const myRegsQuery = useQuery({
    queryKey: ['tot-nghiep', 'my-registrations', user?.id],
    queryFn: () => totNghiepApi.getMyRegistrations(),
    enabled: access.isStudent,
    retry: false,
  });

  const allCandidates = candidatesQuery.data ?? EMPTY_CANDIDATES;
  const classOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of allCandidates) {
      map.set(c.classId, c.className);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1].localeCompare(b[1], 'vi'))
      .map(([value, name]) => ({ value, label: `Lớp ${name}` }));
  }, [allCandidates]);

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['tot-nghiep'] });
  };

  const handleTabChange = (nextKey: string) => {
    setActiveTab(nextKey);
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextKey);
    setSearchParams(next, { replace: true });
  };

  return (
    <Space
      className="pvh-graduation-page"
      direction="vertical"
      size="middle"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <style>{`
        .pvh-graduation-page .ant-card-head-wrapper { flex-wrap: wrap; gap: 8px; }
        .pvh-graduation-page .ant-card-head-title,
        .pvh-graduation-page .ant-card-extra { white-space: normal; min-width: 0; max-width: 100%; }
        .pvh-graduation-page .ant-descriptions-view,
        .pvh-graduation-page .ant-tabs-nav-wrap { overflow-x: auto; }
        .pvh-graduation-page code { word-break: break-all; }
      `}</style>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <Typography.Title
            level={2}
            style={{
              margin: 0,
              color: '#173B5B',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <GraduationCap size={26} />
            Xét tốt nghiệp & Đăng ký dự thi Tốt nghiệp THPT
          </Typography.Title>
          <Typography.Text type="secondary">
            Theo Quy chế thi Tốt nghiệp THPT (Thông tư 24/2024, Thông tư 13/2026 & 02/VBHN-BGDĐT): 02 môn bắt buộc Toán, Ngữ văn + 02 môn tự chọn.
          </Typography.Text>
        </div>

        {access.isSchoolManager && exams.length > 0 && (
          <Space wrap style={{ maxWidth: '100%' }}>
            <Select
              aria-label="Chọn kỳ thi tốt nghiệp"
              style={{ width: 310, maxWidth: '100%' }}
              value={activeExam?.id}
              onChange={(id) => {
                setSelectedExamId(id);
                setSelectedClassId(undefined);
              }}
              options={exams.map((e) => ({
                value: e.id,
                label: `${e.name} (${getExamStatusLabel(e.status, e.statusLabel)})`,
              }))}
            />
            {classOptions.length > 0 && (
              <Select
                aria-label="Lọc lớp 12"
                allowClear
                placeholder="Toàn khối 12"
                style={{ width: 165, maxWidth: '100%' }}
                value={selectedClassId}
                onChange={(val) => setSelectedClassId(val)}
                options={classOptions}
              />
            )}
          </Space>
        )}
      </div>

      {!access.canAccessModule && (
        <Alert
          data-testid="graduation-access-denied"
          type="info"
          showIcon
          message="Phạm vi truy cập phân hệ Xét tốt nghiệp & Đăng ký thi TN THPT"
          description="Phân hệ này dành cho Ban Giám hiệu, Giáo vụ và Học sinh lớp 12. Vui lòng quay lại Bàn làm việc tổng quan để mở các phân hệ thuộc phạm vi công tác của bạn."
          action={
            <Button type="primary" size="small" onClick={() => navigate('/portal')}>
              Về Bảng điều khiển
            </Button>
          }
        />
      )}

      {access.isStudent && (
        <>
          {myRegsQuery.error && (
            <Alert
              type="error"
              showIcon
              message="Không thể tải phiếu đăng ký dự thi của học sinh"
              description={sanitizeGraduationError(myRegsQuery.error, 'Lỗi kết nối máy chủ.')}
            />
          )}
          <StudentPersonalGraduationView
            registrations={myRegsQuery.data ?? []}
            loading={myRegsQuery.isLoading}
            onRefresh={refreshAll}
          />
        </>
      )}

      {access.isSchoolManager && (
        <>
          {(examsQuery.error || candidatesQuery.error) && (
            <Alert
              type="error"
              showIcon
              message="Không thể tải dữ liệu kỳ thi tốt nghiệp THPT"
              description={sanitizeGraduationError(
                examsQuery.error ?? candidatesQuery.error,
                'Lỗi kết nối máy chủ.'
              )}
              action={
                <Button size="small" onClick={refreshAll}>
                  Thử lại
                </Button>
              }
            />
          )}

          {activeExam && (
            <>
              <Card
                size="small"
                style={{
                  borderRadius: 8,
                  border: '1px solid #BFDBFE',
                  background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
                }}
              >
                <Space wrap size={[12, 8]}>
                  <Typography.Text strong style={{ color: '#173B5B' }}>
                    {activeExam.name}
                  </Typography.Text>
                  <Tag color={getExamStatusColor(activeExam.status)}>
                    {getExamStatusLabel(activeExam.status, activeExam.statusLabel)}
                  </Tag>
                  {activeExam.demo && <Tag color="gold">Dữ liệu thi mô phỏng</Tag>}
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    Đăng ký: <strong>{formatDateVn(activeExam.registrationOpens)} – {formatDateVn(activeExam.registrationCloses)}</strong>
                  </Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    Ngày thi: <strong>{formatDateVn(activeExam.examDate)}</strong>
                  </Typography.Text>
                </Space>
              </Card>

              <Tabs
                activeKey={activeTab}
                onChange={handleTabChange}
                destroyOnHidden
                items={[
                  {
                    key: 'eligibility',
                    label: '1. Rà soát điều kiện học vụ',
                    children: (
                      <EligibilityCheckPanel
                        exam={activeExam}
                        candidates={allCandidates}
                        loading={candidatesQuery.isLoading}
                        access={access}
                        onRefresh={refreshAll}
                      />
                    ),
                  },
                  {
                    key: 'registration',
                    label: '2. Đăng ký môn thi & Xuất nộp Sở',
                    children: (
                      <ExamSubjectRegistrationPanel
                        exam={activeExam}
                        candidates={allCandidates}
                        loading={candidatesQuery.isLoading}
                        access={access}
                        onRefresh={refreshAll}
                      />
                    ),
                  },
                  {
                    key: 'recognition',
                    label: '3. Điểm thi, Quyết định & GCN tạm thời',
                    children: (
                      <GraduationRecognitionPanel
                        exam={activeExam}
                        candidates={allCandidates}
                        loading={candidatesQuery.isLoading}
                        access={access}
                        onRefresh={refreshAll}
                      />
                    ),
                  },
                ]}
              />
            </>
          )}
        </>
      )}
    </Space>
  );
};
