import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Award, CheckCircle2, Edit3, Printer, Search, Stamp, XCircle } from 'lucide-react';
import type { GraduationAccess } from './access';
import { totNghiepApi } from './api';
import {
  formatDateVn,
  formatScore2,
  getCandidateStatusColor,
  getCandidateStatusLabel,
  getGraduationSubjectLabel,
  previewGraduationScore,
  sanitizeGraduationError,
} from './labels';
import { ProvisionalCertificatePrintModal } from './ProvisionalCertificatePrintModal';
import type { GraduationCandidateDto, GraduationExamDto } from './types';

export interface GraduationRecognitionPanelProps {
  exam: GraduationExamDto;
  candidates: GraduationCandidateDto[];
  loading: boolean;
  access: GraduationAccess;
  onRefresh: () => void;
}

export const GraduationRecognitionPanel: React.FC<GraduationRecognitionPanelProps> = ({
  exam,
  candidates,
  loading,
  access,
  onRefresh,
}) => {
  const [searchText, setSearchText] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('ALL');
  const [actionError, setActionError] = useState<string | null>(null);

  // Modal nhập điểm thi mô phỏng (PUT /result)
  const [scoreTarget, setScoreTarget] = useState<GraduationCandidateDto | null>(null);
  const [examNumber, setExamNumber] = useState('');
  const [scoreMap, setScoreMap] = useState<Record<string, number | null>>({});
  const [absent, setAbsent] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  // Modal ghi nhận quyết định công nhận (POST /decisions — BGH)
  const [decisionModalOpen, setDecisionModalOpen] = useState(false);
  const [decisionRef, setDecisionRef] = useState('QĐ-TN-2026/SGDĐT-TPHCM');
  const [decisionDate, setDecisionDate] = useState('2026-07-18');

  // Modal in Giấy chứng nhận tạm thời (GET /certificate.html)
  const [certHtml, setCertHtml] = useState<string | null>(null);
  const [certStudentName, setCertStudentName] = useState<string>('');

  const saveResultMutation = useMutation({
    mutationFn: () => {
      if (!scoreTarget) throw new Error('Chưa chọn thí sinh.');
      const subjectIds = [
        ...(scoreTarget.requiredSubjects.length > 0 ? scoreTarget.requiredSubjects : ['TOAN', 'VAN']),
        ...scoreTarget.electiveSubjects,
      ];
      const scores =
        absent || cancelled
          ? []
          : subjectIds.map((subjectId) => {
              const val = scoreMap[subjectId];
              if (val === null || val === undefined || !Number.isFinite(val)) {
                throw new Error(`Vui lòng nhập đầy đủ điểm môn ${getGraduationSubjectLabel(subjectId)}.`);
              }
              return { subjectId, score: Math.round(val * 100) / 100 };
            });

      return totNghiepApi.recordResult(exam.id, scoreTarget.studentId, {
        version: scoreTarget.version,
        examNumber: examNumber.trim(),
        scores,
        absent,
        cancelled,
      });
    },
    onSuccess: (updated) => {
      setActionError(null);
      setScoreTarget(null);
      void message.success(
        `Đã lưu điểm thi & cập nhật ĐXTN (${formatScore2(updated.result?.graduationScore)}) cho ${updated.fullName}.`
      );
      onRefresh();
    },
    onError: (err) => {
      setActionError(sanitizeGraduationError(err, 'Không thể lưu điểm thi tốt nghiệp.'));
    },
  });

  const recordableForDecision = useMemo(
    () =>
      candidates.filter(
        (c) =>
          c.status === 'RESULT_RECORDED' &&
          c.result !== null &&
          c.result.recommendedGraduated !== null &&
          c.eligibility.eligible
      ),
    [candidates]
  );

  const decideMutation = useMutation({
    mutationFn: () => {
      if (recordableForDecision.length === 0) {
        throw new Error('Không có hồ sơ đã nhập điểm chờ ghi nhận quyết định.');
      }
      return totNghiepApi.recordDecisions(exam.id, {
        decisionReference: decisionRef.trim(),
        decisionDate: decisionDate.trim(),
        candidates: recordableForDecision.map((c) => ({
          studentId: c.studentId,
          version: c.version,
          graduated: Boolean(c.result?.recommendedGraduated),
        })),
      });
    },
    onSuccess: (res) => {
      setActionError(null);
      setDecisionModalOpen(false);
      void message.success(
        `Đã ghi nhận quyết định công nhận tốt nghiệp cho ${res.recorded} học sinh (đồng bộ M10 Kết chuyển).`
      );
      onRefresh();
    },
    onError: (err) => {
      setActionError(sanitizeGraduationError(err, 'Không thể ghi nhận quyết định tốt nghiệp.'));
    },
  });

  const loadCertMutation = useMutation({
    mutationFn: (row: GraduationCandidateDto) =>
      totNghiepApi.getCertificateHtml(exam.id, row.studentId),
    onSuccess: (html, row) => {
      setActionError(null);
      setCertStudentName(row.fullName);
      setCertHtml(html);
    },
    onError: (err) => {
      setActionError(
        sanitizeGraduationError(err, 'Không thể tải Giấy chứng nhận tốt nghiệp THPT tạm thời.')
      );
    },
  });

  const stats = useMemo(() => {
    const graduated = candidates.filter((c) => c.decision?.graduated === true).length;
    const notGraduated = candidates.filter(
      (c) => c.decision?.graduated === false || c.result?.recommendedGraduated === false
    ).length;
    const decidedTotal = candidates.filter((c) => c.decision !== null).length;
    const passRate = decidedTotal > 0 ? Math.round((graduated / decidedTotal) * 10000) / 100 : 0;
    return { total: candidates.length, graduated, notGraduated, passRate };
  }, [candidates]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return candidates.filter((r) => {
      if (outcomeFilter === 'GRADUATED' && r.decision?.graduated !== true) return false;
      if (
        outcomeFilter === 'NOT_GRADUATED' &&
        r.decision?.graduated !== false &&
        r.result?.recommendedGraduated !== false
      ) {
        return false;
      }
      if (outcomeFilter === 'PENDING' && r.decision !== null) return false;
      if (!q) return true;
      return (
        r.studentCode.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q) ||
        (r.result?.examNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [candidates, searchText, outcomeFilter]);

  const openScoreModal = (row: GraduationCandidateDto) => {
    setScoreTarget(row);
    setExamNumber(row.result?.examNumber ?? `02${String(row.studentId).padStart(6, '0')}`);
    const nextMap: Record<string, number | null> = {};
    const subjIds = [
      ...(row.requiredSubjects.length > 0 ? row.requiredSubjects : ['TOAN', 'VAN']),
      ...row.electiveSubjects,
    ];
    for (const sid of subjIds) {
      const existing = row.result?.scores.find((s) => s.subjectId === sid);
      nextMap[sid] = existing ? existing.score : 7.0;
    }
    setScoreMap(nextMap);
    setAbsent(Boolean(row.result?.absent));
    setCancelled(Boolean(row.result?.cancelled));
    setActionError(null);
  };

  const liveScorePreview = useMemo(() => {
    if (!scoreTarget) return null;
    const subjIds = [
      ...(scoreTarget.requiredSubjects.length > 0 ? scoreTarget.requiredSubjects : ['TOAN', 'VAN']),
      ...scoreTarget.electiveSubjects,
    ];
    const scores = subjIds.map((id) => scoreMap[id] ?? NaN);
    const ya = scoreTarget.eligibility.yearAverages;
    const schoolAvg =
      scoreTarget.result?.schoolAverage ??
      (ya.length === 3 && ya.every((y) => y.average !== null)
        ? Math.round(
            (ya.reduce((acc, y) => acc + (y.average ?? 0) * (y.gradeLevel - 9), 0) / 6 +
              Number.EPSILON) *
              100
          ) / 100
        : null);
    return previewGraduationScore({
      scores,
      schoolAverage: schoolAvg,
      priorityPoints: scoreTarget.priorityPoints ?? 0,
      incentivePoints: scoreTarget.incentivePoints ?? 0,
      absent,
      cancelled,
    });
  }, [scoreTarget, scoreMap, absent, cancelled]);

  const columns: ColumnsType<GraduationCandidateDto> = [
    {
      title: 'SBD & Mã HS',
      key: 'codes',
      width: 135,
      render: (_, r) => (
        <div>
          {r.result?.examNumber ? (
            <div>
              <strong>{r.result.examNumber}</strong>
            </div>
          ) : null}
          <code style={{ fontSize: 12 }}>{r.studentCode}</code>
        </div>
      ),
    },
    {
      title: 'Học sinh & Lớp',
      key: 'student',
      width: 185,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>{r.fullName}</div>
          <Tag color="geekblue" style={{ marginTop: 2 }}>
            {r.className}
          </Tag>
        </div>
      ),
    },
    {
      title: 'Điểm 04 môn thi (Mô phỏng)',
      key: 'scores',
      width: 280,
      render: (_, r) => {
        if (!r.result) return <Typography.Text type="secondary">Chưa có điểm thi</Typography.Text>;
        if (r.result.absent) return <Tag color="error">Vắng thi</Tag>;
        if (r.result.cancelled) return <Tag color="error">Hủy kết quả thi</Tag>;
        return (
          <Space size={[4, 4]} wrap>
            {r.result.scores.map((s) => (
              <Tag key={s.subjectId} color={s.score <= 1 ? 'error' : 'default'} style={{ margin: 0 }}>
                {getGraduationSubjectLabel(s.subjectId)}: <strong>{formatScore2(s.score)}</strong>
              </Tag>
            ))}
          </Space>
        );
      },
    },
    {
      title: 'ĐTB Học bạ (1:2:3) & Cộng',
      key: 'schoolAvg',
      width: 160,
      align: 'center',
      render: (_, r) => (
        <div>
          <strong>{formatScore2(r.result?.schoolAverage)}</strong>
          {(r.priorityPoints > 0 || r.incentivePoints > 0) && (
            <div style={{ fontSize: 11, color: '#64748B' }}>
              ƯT: +{r.priorityPoints} · KK: +{r.incentivePoints}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'ĐXTN',
      key: 'dxtn',
      width: 100,
      align: 'center',
      render: (_, r) => {
        const sc = r.result?.graduationScore ?? null;
        return (
          <Tag
            color={sc === null ? 'default' : r.result?.recommendedGraduated ? 'success' : 'error'}
            style={{ fontWeight: 700, fontSize: 13, margin: 0 }}
          >
            {formatScore2(sc)}
          </Tag>
        );
      },
    },
    {
      title: 'Quyết định công nhận tốt nghiệp',
      key: 'decision',
      width: 230,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          {r.decision ? (
            <>
              <Tag color={r.decision.graduated ? 'success' : 'error'} style={{ margin: 0 }}>
                {r.decision.graduated ? 'Đã công nhận tốt nghiệp' : 'Không công nhận tốt nghiệp'}
              </Tag>
              <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
                Số {r.decision.decisionReference} ({formatDateVn(r.decision.decisionDate)})
              </Typography.Text>
            </>
          ) : (
            <Tag color={getCandidateStatusColor(r.status)} style={{ margin: 0 }}>
              {getCandidateStatusLabel(r.status, r.statusLabel)}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 225,
      align: 'center',
      render: (_, r) => (
        <Space size={6} wrap>
          {access.canRecordResult &&
            (r.status === 'VERIFIED' || r.status === 'RESULT_RECORDED') &&
            r.eligibility.eligible &&
            exam.status === 'RESULTS' && (
              <Button size="small" icon={<Edit3 size={13} />} onClick={() => openScoreModal(r)}>
                Nhập điểm thi
              </Button>
            )}
          {access.canPrintCertificate && r.decision?.graduated === true && (
            <Button
              type="primary"
              size="small"
              icon={<Printer size={13} />}
              aria-label={`In giấy chứng nhận ${r.studentCode}`}
              loading={loadCertMutation.isPending}
              onClick={() => loadCertMutation.mutate(r)}
            >
              In giấy chứng nhận
            </Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Alert
        data-testid="graduation-simulation-banner"
        type="warning"
        showIcon
        message="Ghi chú mô phỏng kết quả thi & Xét công nhận tốt nghiệp THPT (Điều 44, 45, 47)"
        description="Điểm thi và quyết định hiển thị là dữ liệu mô phỏng nội bộ (ĐXTN = 50% điểm thi 04 môn + 50% ĐTB học bạ lớp 10:11:12 trọng số 1:2:3 + điểm ưu tiên/khuyến khích). Xét kết quả và Ghi nhận quyết định (đồng bộ M10 Kết chuyển) là hai bước riêng biệt; Giấy chứng nhận tạm thời có nhãn bản mô phỏng theo khoản 2 Điều 11 Thông tư 10/2026/TT-BGDĐT."
      />

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Tổng thí sinh" value={stats.total} suffix="HS" />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đã công nhận tốt nghiệp"
              value={stats.graduated}
              valueStyle={{ color: '#15803D' }}
              prefix={<CheckCircle2 size={16} />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Chưa đạt tốt nghiệp"
              value={stats.notGraduated}
              valueStyle={{ color: '#DC2626' }}
              prefix={<XCircle size={16} />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Tỷ lệ công nhận (mô phỏng)"
              value={stats.passRate}
              precision={2}
              suffix="%"
              valueStyle={{ color: '#1D4ED8' }}
              prefix={<Award size={16} />}
            />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <Space wrap style={{ maxWidth: '100%' }}>
            <Input
              aria-label="Tìm học sinh xét công nhận tốt nghiệp"
              placeholder="Tìm SBD, mã HS, họ tên, lớp..."
              prefix={<Search size={15} />}
              allowClear
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 250, maxWidth: '100%' }}
            />
            <Select
              aria-label="Lọc kết quả xét tốt nghiệp"
              value={outcomeFilter}
              onChange={setOutcomeFilter}
              style={{ width: 235, maxWidth: '100%' }}
              options={[
                { value: 'ALL', label: 'Tất cả kết quả xét tốt nghiệp' },
                { value: 'GRADUATED', label: 'Đã công nhận tốt nghiệp' },
                { value: 'NOT_GRADUATED', label: 'Chưa đạt tốt nghiệp' },
                { value: 'PENDING', label: 'Chưa có quyết định' },
              ]}
            />
          </Space>

          {access.canRecordDecision && recordableForDecision.length > 0 && (
            <Button
              type="primary"
              icon={<Stamp size={15} />}
              onClick={() => setDecisionModalOpen(true)}
            >
              Ghi nhận quyết định ({recordableForDecision.length} HS)
            </Button>
          )}
        </div>

        <Table<GraduationCandidateDto>
          rowKey="studentId"
          size="small"
          bordered
          loading={loading}
          scroll={{ x: 1120 }}
          pagination={{ pageSize: 15, showSizeChanger: false }}
          columns={columns}
          dataSource={filteredRows}
          locale={{ emptyText: 'Chưa có dữ liệu xét công nhận tốt nghiệp cho kỳ thi này.' }}
        />
      </Card>

      <Modal
        open={Boolean(scoreTarget)}
        title={
          scoreTarget
            ? `Nhập điểm thi mô phỏng — ${scoreTarget.fullName} (${scoreTarget.studentCode})`
            : 'Nhập điểm thi mô phỏng'
        }
        okText="Lưu điểm & Tính ĐXTN"
        cancelText="Hủy"
        confirmLoading={saveResultMutation.isPending}
        onCancel={() => setScoreTarget(null)}
        onOk={() => saveResultMutation.mutate()}
        destroyOnHidden
      >
        {scoreTarget && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <div>
              <Typography.Text strong>Số báo danh</Typography.Text>
              <Input
                aria-label="Số báo danh thí sinh"
                style={{ marginTop: 4 }}
                value={examNumber}
                onChange={(e) => setExamNumber(e.target.value)}
                maxLength={32}
              />
            </div>
            <Space wrap>
              <Checkbox
                checked={absent}
                onChange={(e) => {
                  setAbsent(e.target.checked);
                  if (e.target.checked) setCancelled(false);
                }}
              >
                Vắng thi
              </Checkbox>
              <Checkbox
                checked={cancelled}
                onChange={(e) => {
                  setCancelled(e.target.checked);
                  if (e.target.checked) setAbsent(false);
                }}
              >
                Hủy kết quả thi
              </Checkbox>
            </Space>

            {!absent && !cancelled && (
              <Row gutter={[12, 12]}>
                {[
                  ...(scoreTarget.requiredSubjects.length > 0
                    ? scoreTarget.requiredSubjects
                    : ['TOAN', 'VAN']),
                  ...scoreTarget.electiveSubjects,
                ].map((sid) => (
                  <Col xs={12} key={sid}>
                    <Typography.Text strong>{getGraduationSubjectLabel(sid)}</Typography.Text>
                    <InputNumber
                      aria-label={`Điểm môn ${getGraduationSubjectLabel(sid)}`}
                      min={0}
                      max={10}
                      step={0.25}
                      style={{ width: '100%', marginTop: 4 }}
                      value={scoreMap[sid] ?? null}
                      onChange={(val) =>
                        setScoreMap((prev) => ({
                          ...prev,
                          [sid]: typeof val === 'number' ? val : null,
                        }))
                      }
                    />
                  </Col>
                ))}
              </Row>
            )}

            {liveScorePreview && (
              <Card size="small" style={{ background: '#F8FAFC' }}>
                <div>
                  ĐXTN dự kiến: <strong>{formatScore2(liveScorePreview.graduationScore)}</strong>{' '}
                  {liveScorePreview.recommendedGraduated !== null && (
                    <Tag color={liveScorePreview.recommendedGraduated ? 'success' : 'error'}>
                      {liveScorePreview.recommendedGraduated ? 'Đề xuất Đỗ tốt nghiệp' : 'Đề xuất Chưa đạt'}
                    </Tag>
                  )}
                </div>
              </Card>
            )}
          </Space>
        )}
      </Modal>

      <Modal
        open={decisionModalOpen}
        title="Ghi nhận quyết định công nhận tốt nghiệp (Ban Giám hiệu)"
        okText="Xác nhận ghi nhận quyết định"
        cancelText="Hủy"
        confirmLoading={decideMutation.isPending}
        onCancel={() => setDecisionModalOpen(false)}
        onOk={() => decideMutation.mutate()}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Alert
            type="info"
            showIcon
            message={`Sẽ ghi nhận quyết định cho ${recordableForDecision.length} hồ sơ đã có kết quả thi hợp lệ và đồng bộ trực tiếp sang bảng kết chuyển M10.`}
          />
          <div>
            <Typography.Text strong>Số quyết định công nhận</Typography.Text>
            <Input
              aria-label="Số quyết định công nhận tốt nghiệp"
              style={{ marginTop: 4 }}
              value={decisionRef}
              onChange={(e) => setDecisionRef(e.target.value)}
            />
          </div>
          <div>
            <Typography.Text strong>Ngày quyết định (YYYY-MM-DD)</Typography.Text>
            <Input
              aria-label="Ngày quyết định công nhận tốt nghiệp"
              style={{ marginTop: 4 }}
              value={decisionDate}
              onChange={(e) => setDecisionDate(e.target.value)}
            />
          </div>
        </Space>
      </Modal>

      <ProvisionalCertificatePrintModal
        open={Boolean(certHtml)}
        studentName={certStudentName}
        certificateHtml={certHtml}
        onClose={() => setCertHtml(null)}
      />
    </Space>
  );
};
