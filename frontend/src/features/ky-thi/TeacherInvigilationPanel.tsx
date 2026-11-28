import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CalendarCheck2, Clock, RefreshCw, Users } from 'lucide-react';
import { examSessionApi } from './api';
import {
  formatExamDate,
  formatFriendlyExamError,
  getExamShiftColor,
  getExamShiftLabel,
  getProctorRoleLabel,
  getSubjectVietnameseName,
  sanitizeVietnameseExamTitle,
} from './labels';
import type { ExamShift, MyInvigilationDutyDto } from './types';

export interface TeacherInvigilationPanelProps {
  academicYearId?: number;
  termId?: number;
  examId?: number;
}

export const TeacherInvigilationPanel: React.FC<TeacherInvigilationPanelProps> = ({
  academicYearId,
  termId,
  examId,
}) => {
  const dutiesQuery = useQuery({
    queryKey: ['ky-thi', 'my-invigilations', academicYearId, termId, examId],
    queryFn: () =>
      examSessionApi.getMyInvigilations({
        academicYearId,
        termId,
        examId,
      }),
  });

  if (dutiesQuery.isPending) {
    return <Card loading title="Đang tải lịch coi thi cá nhân của giáo viên..." />;
  }

  if (dutiesQuery.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải lịch coi thi của tôi"
        description={formatFriendlyExamError(dutiesQuery.error)}
        action={
          <Button
            size="small"
            type="primary"
            icon={<RefreshCw size={13} />}
            onClick={() => void dutiesQuery.refetch()}
          >
            Thử tải lại
          </Button>
        }
      />
    );
  }

  const duties = [...(dutiesQuery.data ?? [])].sort(
    (a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime)
  );

  const columns: ColumnsType<MyInvigilationDutyDto> = [
    {
      title: 'Ngày thi',
      dataIndex: 'examDate',
      key: 'examDate',
      width: 120,
      render: (d: string) => <strong>{formatExamDate(d)}</strong>,
    },
    {
      title: 'Ca thi',
      dataIndex: 'shift',
      key: 'shift',
      width: 130,
      render: (s: ExamShift) => <Tag color={getExamShiftColor(s)}>{getExamShiftLabel(s)}</Tag>,
    },
    {
      title: 'Khung giờ',
      key: 'timeRange',
      width: 145,
      render: (_, r) => (
        <Space size={4}>
          <Clock size={13} color="#475569" />
          <span>
            {r.startTime} – {r.endTime}
          </span>
        </Space>
      ),
    },
    {
      title: 'Phòng coi thi',
      dataIndex: 'roomName',
      key: 'roomName',
      width: 125,
      render: (rm: string) => (
        <Tag color="blue" style={{ fontWeight: 700 }}>
          Phòng {rm}
        </Tag>
      ),
    },
    {
      title: 'Môn thi & Khối',
      key: 'subjectGrade',
      width: 195,
      render: (_, r) => (
        <Space size={6}>
          <strong>{getSubjectVietnameseName(r.subjectId, r.subjectName)}</strong>
          <Tag color="geekblue">Khối {r.gradeLevel}</Tag>
        </Space>
      ),
    },
    {
      title: 'Nhiệm vụ',
      dataIndex: 'roleInRoom',
      key: 'roleInRoom',
      width: 125,
      render: (role: string) => <Tag color="cyan">{getProctorRoleLabel(role)}</Tag>,
    },
    {
      title: 'Giám thị cùng phòng',
      dataIndex: 'coProctorName',
      key: 'coProctorName',
      render: (partner: string | null) =>
        partner ? (
          <Space size={5}>
            <Users size={13} color="#15803D" />
            <span>{partner}</span>
          </Space>
        ) : (
          <Typography.Text type="secondary">Đang cập nhật</Typography.Text>
        ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <style>{`
        .kythi-duty-desktop { display: block; }
        .kythi-duty-mobile { display: none; }
        @media (max-width: 680px) {
          .kythi-duty-desktop { display: none; }
          .kythi-duty-mobile { display: flex; flex-direction: column; gap: 10px; }
        }
      `}</style>

      <Card
        size="small"
        style={{ borderRadius: 8, background: '#F0FDF4', border: '1px solid #BBF7D0' }}
      >
        <Space wrap>
          <CalendarCheck2 size={18} color="#15803D" />
          <Typography.Text style={{ color: '#14532D' }}>
            Bạn có <strong>{duties.length}</strong> ca coi thi tập trung được phân công. Vui lòng có
            mặt tại phòng Hội đồng trước giờ tính giờ làm bài 15 phút để nhận túi đề thi.
          </Typography.Text>
        </Space>
      </Card>

      {duties.length === 0 ? (
        <Card>
          <Alert
            type="info"
            showIcon
            message="Chưa có ca coi thi nào được phân công cho bạn trong kỳ thi đang chọn"
            description="Bạn có thể chuyển sang kỳ thi khác trên thanh lọc phía trên hoặc kiểm tra lại sau khi Giáo vụ công bố bảng phân công coi thi."
          />
        </Card>
      ) : (
        <>
          <div className="kythi-duty-desktop" style={{ width: '100%', minWidth: 0, overflowX: 'auto' }}>
            <Table<MyInvigilationDutyDto>
              rowKey="id"
              size="small"
              bordered
              columns={columns}
              dataSource={duties}
              scroll={{ x: 780 }}
              pagination={false}
            />
          </div>

          <div className="kythi-duty-mobile">
            {duties.map((d) => (
              <Card
                key={d.id}
                size="small"
                style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}
                title={
                  <Space wrap size={6}>
                    <Tag color="blue" style={{ margin: 0, fontWeight: 700 }}>
                      Phòng {d.roomName}
                    </Tag>
                    <span>{formatExamDate(d.examDate)}</span>
                    <Tag color={getExamShiftColor(d.shift)} style={{ margin: 0 }}>
                      {getExamShiftLabel(d.shift)}
                    </Tag>
                  </Space>
                }
              >
                <Space direction="vertical" size={4} style={{ width: '100%' }}>
                  <div>
                    <strong>
                      Môn {getSubjectVietnameseName(d.subjectId, d.subjectName)} · Khối{' '}
                      {d.gradeLevel}
                    </strong>
                  </div>
                  <div style={{ fontSize: 13, color: '#334155' }}>
                    Giờ làm bài: {d.startTime} – {d.endTime} ({d.durationMinutes} phút)
                  </div>
                  <div style={{ fontSize: 13 }}>
                    Nhiệm vụ: <Tag color="cyan">{getProctorRoleLabel(d.roleInRoom)}</Tag>
                    {d.coProctorName ? `Cùng coi: ${d.coProctorName}` : ''}
                  </div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {sanitizeVietnameseExamTitle(d.examName)}
                  </Typography.Text>
                </Space>
              </Card>
            ))}
          </div>
        </>
      )}
    </Space>
  );
};
