import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Result, Space, Tabs, Typography } from 'antd';
import { ClipboardList } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { ExamManagementPanel } from './ExamManagementPanel';
import { NHD_06_NOTICE_DESCRIPTION, NHD_06_NOTICE_TITLE } from './labels';
import { QuestionBankPanel } from './QuestionBankPanel';
import { StudentPracticePanel } from './StudentPracticePanel';
import { StudentProgressPanel } from './StudentProgressPanel';

const STAFF_EXAM_ROLES = [
  'principal',
  'hieu_truong',
  'pho_hieu_truong',
  'giao_vu',
  'to_truong',
  'to_pho',
  'gv_chunhiem',
  'gv_bomon',
  'teacher',
];

const REVIEWER_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong', 'to_truong', 'to_pho'];

export const ExamBankPage: React.FC = () => {
  const { user, hasAnyRole } = useAuth();
  const navigate = useNavigate();

  const isStaff = hasAnyRole(STAFF_EXAM_ROLES);
  const canReviewDepartment = hasAnyRole(REVIEWER_ROLES);
  const isStudent = hasAnyRole(['student']) && !isStaff;
  const isGuardian = hasAnyRole(['guardian', 'parent']) && !isStaff && !isStudent;
  const hasAccess = isStaff || isStudent || isGuardian;

  const defaultTab = isStaff ? 'questions' : isStudent ? 'practice' : 'progress';
  const [activeTab, setActiveTab] = useState<string>(defaultTab);

  const subjectsQuery = useQuery({
    queryKey: ['academic', 'subjects-exambank'],
    queryFn: () => academicApi.subjects(),
    enabled: hasAccess,
  });

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years-exambank'],
    queryFn: () => academicApi.years(),
    enabled: isStaff,
  });

  const activeYearId =
    yearsQuery.data?.find((y) => y.isCurrent)?.id ?? yearsQuery.data?.[0]?.id;

  const termsQuery = useQuery({
    queryKey: ['academic', 'terms-exambank', activeYearId],
    queryFn: () => academicApi.terms(activeYearId!),
    enabled: isStaff && Boolean(activeYearId),
  });

  const classesQuery = useQuery({
    queryKey: ['academic', 'classes-exambank', activeYearId],
    queryFn: () =>
      academicApi.classes({
        academicYearId: activeYearId,
        size: 100,
      }),
    enabled: isStaff,
  });

  if (!hasAccess) {
    return (
      <div style={{ padding: '40px 16px' }}>
        <Result
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Ngân hàng đề & Ôn tập chỉ dành cho Giáo viên, Tổ chuyên môn, Giáo vụ, Ban Giám hiệu, Học sinh và Phụ huynh. Tài khoản kỹ thuật hoặc hành chính khác không truy cập dữ liệu bài làm học sinh."
          extra={
            <Space wrap>
              <Button onClick={() => window.history.back()}>Quay lại trang trước</Button>
              <Button type="primary" onClick={() => navigate('/portal')}>
                Về Bàn làm việc
              </Button>
            </Space>
          }
        />
      </div>
    );
  }

  const subjects = subjectsQuery.data ?? [];
  const terms = termsQuery.data ?? [];
  const classes = classesQuery.data?.items ?? [];

  const tabItems = isStaff
    ? [
        {
          key: 'questions',
          label: 'Ngân hàng câu hỏi (VNHSGE & Giáo viên)',
          children: (
            <QuestionBankPanel
              subjects={subjects}
              user={user}
              canReviewDepartment={canReviewDepartment}
            />
          ),
        },
        {
          key: 'exams',
          label: 'Đề ôn tập, Ma trận & Chấm bài',
          children: (
            <ExamManagementPanel
              subjects={subjects}
              terms={terms}
              classes={classes}
              user={user}
              canReviewDepartment={canReviewDepartment}
            />
          ),
        },
        {
          key: 'progress',
          label: 'Tiến độ ôn tập học sinh',
          children: <StudentProgressPanel mode="staff" subjects={subjects} user={user} />,
        },
      ]
    : isStudent
      ? [
          {
            key: 'practice',
            label: 'Đề ôn tập được giao',
            children: <StudentPracticePanel subjects={subjects} />,
          },
          {
            key: 'progress',
            label: 'Tiến độ ôn tập cá nhân',
            children: <StudentProgressPanel mode="self" subjects={subjects} user={user} />,
          },
        ]
      : [
          {
            key: 'progress',
            label: 'Tiến độ ôn tập của con',
            children: <StudentProgressPanel mode="guardian" subjects={subjects} user={user} />,
          },
        ];

  return (
    <Space
      className="pvh-exambank-page"
      direction="vertical"
      size="middle"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <style>{`
        .pvh-exambank-page .ant-card-head-wrapper {
          flex-wrap: wrap;
          gap: 8px;
        }
        .pvh-exambank-page .ant-card-head-title,
        .pvh-exambank-page .ant-card-extra {
          white-space: normal;
          min-width: 0;
          max-width: 100%;
        }
        .pvh-exambank-page .ant-segmented {
          max-width: 100%;
          overflow-x: auto;
        }
      `}</style>

      <div>
        <Typography.Title
          level={2}
          style={{ margin: 0, color: '#173B5B', display: 'flex', alignItems: 'center', gap: 10 }}
        >
          <ClipboardList size={24} />
          Ngân hàng đề & Ôn tập trực tuyến
        </Typography.Title>
        <Typography.Text type="secondary">
          Kho câu hỏi học thuật VNHSGE & Tổ chuyên môn, sinh đề theo ma trận, làm bài có đồng hồ đếm ngược và thống kê kết quả học tập.
        </Typography.Text>
      </div>

      <Alert
        type="warning"
        showIcon
        message={NHD_06_NOTICE_TITLE}
        description={NHD_06_NOTICE_DESCRIPTION}
      />

      <Tabs
        activeKey={tabItems.some((t) => t.key === activeTab) ? activeTab : tabItems[0]?.key}
        onChange={setActiveTab}
        destroyOnHidden
        items={tabItems}
      />
    </Space>
  );
};
