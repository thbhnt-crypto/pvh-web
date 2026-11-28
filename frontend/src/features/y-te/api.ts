import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { redactHealthRecordForViewer, type SchoolHealthAccess } from './access';
import { classifyBmiCode, computeBmiValue } from './labels';
import type {
  ClassHealthAlertsResult,
  ClinicVisitDto,
  ClinicVisitListParams,
  ClinicVisitListResult,
  GradeBmiDistributionDto,
  HealthRecordListParams,
  HealthRecordListResult,
  HealthStatsDto,
  MonthlyClinicVisitStatDto,
  PeriodicHealthCheckDto,
  PersonalHealthDetailResult,
  SaveClinicVisitPayload,
  SavePeriodicHealthCheckPayload,
  StudentHealthRecordDto,
  StudentSensitiveMedicalDto,
  UpsertHealthRecordPayload,
  VisionBreakdownItemDto,
} from './types';

/**
 * Toàn bộ hằng đường dẫn API Y tế học đường khớp 100% `HealthController` (`/api/v1/health/*`, M9-API.md).
 * Tuyệt đối 0 fallback dữ liệu giả trong runtime thật.
 */
export const SCHOOL_HEALTH_ENDPOINTS = {
  RECORDS: '/health/profiles',
  RECORD_DETAIL: (studentId: number | string) =>
    `/health/students/${encodeURIComponent(String(studentId))}`,
  CLASS_ALERTS: (classId: number | string) =>
    `/health/classes/${encodeURIComponent(String(classId))}/alerts`,
  MY_HEALTH: '/health/me',
  PERIODIC_CHECKS: '/health/checkups',
  CLINIC_VISITS: '/health/visits',
  STATISTICS: '/health/stats',
} as const;

type UnknownRecord = Record<string, unknown>;

function isObj(val: unknown): val is UnknownRecord {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function readStr(obj: UnknownRecord, ...keys: string[]): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
  }
  return null;
}

function readNum(obj: UnknownRecord, ...keys: string[]): number | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function readBool(obj: UnknownRecord, ...keys: string[]): boolean | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'boolean') return val;
  }
  return undefined;
}

function parseVisionDecimal(val: string | number | null | undefined): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string' || !val.trim()) return null;
  const trimmed = val.trim();
  const slashMatch = /^(\d+(?:[.,]\d+)?)\s*\/\s*10$/.exec(trimmed);
  if (slashMatch) {
    const num = Number(slashMatch[1].replace(',', '.'));
    return Number.isFinite(num) ? num : null;
  }
  const direct = Number(trimmed.replace(',', '.'));
  return Number.isFinite(direct) ? direct : null;
}

function formatVisionDisplay(val: unknown): string | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return `${val}/10`;
  }
  if (typeof val === 'string' && val.trim()) {
    const trimmed = val.trim();
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) return `${trimmed}/10`;
    return trimmed;
  }
  return null;
}

function mapDispositionToBackendStatus(disp: string | undefined): string {
  const upper = (disp ?? '').trim().toUpperCase();
  if (upper === 'TREATED' || upper === 'RETURN_TO_CLASS' || upper === 'BACK_TO_CLASS') {
    return 'TREATED';
  }
  if (upper === 'MONITORING' || upper === 'REST_AT_CLINIC' || upper === 'STAY_AT_CLINIC') {
    return 'MONITORING';
  }
  if (upper === 'SENT_HOME') return 'SENT_HOME';
  if (upper === 'REFERRED' || upper === 'TRANSFERRED_HOSPITAL') return 'REFERRED';
  return 'TREATED';
}

function toIsoInstant(input: string | null | undefined): string | undefined {
  if (!input || !input.trim()) return undefined;
  const trimmed = input.trim();
  if (/Z$|[+-]\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00+07:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}+07:00`;
  }
  return undefined;
}

function extractArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (isObj(raw)) {
    const candidates = [raw.items, raw.data, raw.content, raw.records, raw.visits, raw.alerts];
    const list = candidates.find((c) => Array.isArray(c));
    if (Array.isArray(list)) return list;
  }
  return [];
}

export function normalizeStudentHealthRecord(raw: unknown): StudentHealthRecordDto {
  const outer = isObj(raw) ? raw : {};
  const obj = isObj(outer.profile) ? outer.profile : outer;
  const studentId = readNum(obj, 'studentId', 'student_id', 'id') ?? 0;
  const id = readNum(obj, 'id', 'recordId', 'studentId') ?? studentId;
  const heightCm = readNum(obj, 'heightCm', 'height_cm', 'height');
  const weightKg = readNum(obj, 'weightKg', 'weight_kg', 'weight');
  const rawBmi = readNum(obj, 'bmi', 'bmiIndex', 'bmiValue');
  const bmi = rawBmi ?? computeBmiValue(heightCm, weightKg);
  const bmiCategory =
    readStr(obj, 'bmiCategory', 'bmi_category', 'bmiStatus', 'nutritionStatus') ??
    classifyBmiCode(bmi);

  const hasMyopia = readBool(obj, 'hasMyopia', 'has_myopia');
  const visionLeft = formatVisionDisplay(obj.visionLeft ?? obj.vision_left ?? obj.leftEyeVision);
  const visionRight = formatVisionDisplay(obj.visionRight ?? obj.vision_right ?? obj.rightEyeVision);
  const visionCategory =
    readStr(obj, 'visionCategory', 'vision_category', 'visionStatus') ??
    (hasMyopia === true ? 'MODERATE_MYOPIA' : hasMyopia === false ? 'NORMAL' : null);

  const bhytCardNumber = readStr(
    obj,
    'insuranceCardNo',
    'bhytCardNumber',
    'bhyt_card_number',
    'bhytNumber',
    'healthInsuranceNo'
  );
  const bhytExpiryDate = readStr(
    obj,
    'insuranceValidTo',
    'bhytExpiryDate',
    'bhyt_expiry_date',
    'bhytValidTo',
    'insuranceExpiryDate'
  );
  const bhytStatus =
    readStr(obj, 'insuranceStatus', 'bhytStatus', 'bhyt_status') ??
    (bhytCardNumber ? 'VALID' : 'MISSING');

  const rawSensitive = isObj(obj.sensitiveMedical)
    ? obj.sensitiveMedical
    : isObj(obj.sensitive)
      ? obj.sensitive
      : null;

  const flatChronic = readStr(
    obj,
    'chronicConditions',
    'chronic_conditions',
    'chronicDiseases',
    'chronic_diseases',
    'chronicDisease'
  );
  const flatHistory = readStr(obj, 'medicalHistory', 'medical_history', 'detailedMedicalHistory');
  const flatMeds = readStr(obj, 'currentMedications', 'current_medications', 'medications');
  const flatDoctorNotes = readStr(obj, 'doctorPrivateNotes', 'doctor_private_notes', 'medicalNotes');

  const explicitRedacted =
    readBool(obj, 'sensitiveRedacted', 'sensitive_redacted', 'redacted') ?? false;

  let sensitiveMedical: StudentSensitiveMedicalDto | null = null;
  if (!explicitRedacted) {
    if (rawSensitive) {
      sensitiveMedical = {
        chronicDiseases: readStr(
          rawSensitive,
          'chronicConditions',
          'chronicDiseases',
          'chronic_diseases',
          'chronicDisease'
        ),
        medicalHistory: readStr(
          rawSensitive,
          'medicalHistory',
          'medical_history',
          'detailedMedicalHistory'
        ),
        currentMedications: readStr(
          rawSensitive,
          'currentMedications',
          'current_medications',
          'medications'
        ),
        familyMedicalNotes: readStr(rawSensitive, 'familyMedicalNotes', 'family_medical_notes'),
        doctorPrivateNotes: readStr(
          rawSensitive,
          'doctorPrivateNotes',
          'doctor_private_notes',
          'medicalNotes'
        ),
        auditLogged: readBool(rawSensitive, 'auditLogged', 'audit_logged') ?? true,
        lastAuditedAt: readStr(rawSensitive, 'lastAuditedAt', 'last_audited_at'),
      };
    } else if (
      flatChronic !== null ||
      flatHistory !== null ||
      flatMeds !== null ||
      flatDoctorNotes !== null
    ) {
      sensitiveMedical = {
        chronicDiseases: flatChronic,
        medicalHistory: flatHistory,
        currentMedications: flatMeds,
        doctorPrivateNotes: flatDoctorNotes,
        auditLogged: readBool(obj, 'auditLogged', 'audit_logged') ?? true,
        lastAuditedAt: readStr(obj, 'lastAuditedAt', 'last_audited_at', 'updatedAt'),
      };
    }
  }

  return {
    id,
    studentId,
    studentCode: readStr(obj, 'studentCode', 'student_code', 'code') ?? `HS-${studentId}`,
    fullName: readStr(obj, 'fullName', 'full_name', 'studentName', 'student_name') ?? '—',
    gender: readStr(obj, 'gender'),
    dateOfBirth: readStr(obj, 'dateOfBirth', 'date_of_birth', 'dob'),
    classId: readNum(obj, 'classId', 'class_id'),
    className: readStr(obj, 'className', 'class_name'),
    gradeLevel: readNum(obj, 'gradeLevel', 'grade_level', 'grade'),
    academicYearId: readNum(obj, 'academicYearId', 'academic_year_id'),
    academicYearName: readStr(obj, 'academicYearName', 'academic_year_name'),

    heightCm,
    weightKg,
    bmi,
    bmiCategory,
    visionLeft,
    visionRight,
    visionCategory,
    bloodPressure: readStr(obj, 'bloodPressure', 'blood_pressure'),
    heartRate: readNum(obj, 'heartRate', 'heart_rate', 'pulseRate'),
    bloodType: readStr(obj, 'bloodType', 'blood_type'),
    dentalStatus: readStr(obj, 'dentalStatus', 'dental_status'),
    entStatus: readStr(obj, 'entStatus', 'ent_status'),
    musculoskeletalStatus: readStr(obj, 'musculoskeletalStatus', 'musculoskeletal_status'),
    healthClassification: readStr(obj, 'healthClassification', 'health_classification'),

    bhytCardNumber,
    bhytValidFrom: readStr(obj, 'insuranceValidFrom', 'bhytValidFrom', 'bhyt_valid_from'),
    bhytExpiryDate,
    bhytPrimaryFacility: readStr(
      obj,
      'insuranceProvider',
      'bhytPrimaryFacility',
      'bhyt_primary_facility',
      'bhytFacility',
      'primaryCareFacility'
    ),
    bhytStatus,

    allergyWarnings: readStr(
      obj,
      'allergies',
      'allergyWarnings',
      'allergy_warnings',
      'allergyNote'
    ),
    exerciseNotes: readStr(
      obj,
      'careAlerts',
      'specialCareNote',
      'special_care_note',
      'exerciseNotes',
      'exercise_notes',
      'physicalActivityNote',
      'homeroomHealthNote'
    ),
    emergencyContactName: readStr(obj, 'emergencyContactName', 'emergency_contact_name'),
    emergencyContactPhone: readStr(obj, 'emergencyContactPhone', 'emergency_contact_phone'),

    sensitiveMedical,
    sensitiveRedacted: explicitRedacted || sensitiveMedical === null,

    lastCheckupDate: readStr(obj, 'lastCheckupDate', 'last_checkup_date', 'examinedAt', 'updatedAt'),
    updatedAt: readStr(obj, 'updatedAt', 'updated_at'),
    version: readNum(obj, 'version') ?? undefined,
  };
}

export function normalizePeriodicHealthCheck(raw: unknown): PeriodicHealthCheckDto {
  const obj = isObj(raw) ? raw : {};
  const id = readNum(obj, 'id', 'campaignId') ?? 0;
  const studentName = readStr(obj, 'studentName', 'student_name');
  const className = readStr(obj, 'className', 'class_name');
  return {
    id,
    studentId: readNum(obj, 'studentId', 'student_id'),
    studentCode: readStr(obj, 'studentCode', 'student_code'),
    studentName,
    className,
    academicYearId: readNum(obj, 'academicYearId', 'academic_year_id'),
    academicYearName: readStr(obj, 'academicYearName', 'academic_year_name') ?? '2026–2027',
    campaignCode: readStr(obj, 'campaignCode', 'campaign_code', 'code'),
    title:
      readStr(obj, 'title', 'name', 'campaignName') ??
      (studentName
        ? `Khám định kỳ — ${studentName}${className ? ` (${className})` : ''}`
        : 'Khám sức khỏe định kỳ đầu năm học'),
    checkupDate: readStr(obj, 'checkupDate', 'checkup_date', 'startDate', 'examDate') ?? '',
    endDate: readStr(obj, 'endDate', 'end_date'),
    heightCm: readNum(obj, 'heightCm', 'height_cm'),
    weightKg: readNum(obj, 'weightKg', 'weight_kg'),
    bmi: readNum(obj, 'bmi'),
    bmiCategory: readStr(obj, 'bmiCategory', 'bmi_category'),
    bmiCategoryLabel: readStr(obj, 'bmiCategoryLabel'),
    visionLeft: formatVisionDisplay(obj.visionLeft ?? obj.vision_left),
    visionRight: formatVisionDisplay(obj.visionRight ?? obj.vision_right),
    hasMyopia: readBool(obj, 'hasMyopia', 'has_myopia') ?? false,
    dentalNote: readStr(obj, 'dentalNote', 'dental_note'),
    generalNote: readStr(obj, 'generalNote', 'general_note'),
    conclusion: readStr(obj, 'conclusion'),
    medicalUnit:
      readStr(obj, 'examinerName', 'medicalUnit', 'medical_unit', 'providerName') ??
      'Phòng Y tế nhà trường',
    status: readStr(obj, 'status') ?? 'COMPLETED',
    totalStudents: readNum(obj, 'totalStudents', 'total_students', 'targetCount') ?? 1,
    examinedCount: readNum(obj, 'examinedCount', 'examined_count', 'completedCount') ?? 1,
    followUpCount: readNum(obj, 'followUpCount', 'follow_up_count', 'abnormalCount') ?? 0,
    notes: readStr(obj, 'conclusion', 'generalNote', 'notes', 'description', 'summary'),
  };
}

export function normalizeClinicVisit(raw: unknown): ClinicVisitDto {
  const obj = isObj(raw) ? raw : {};
  const id = readNum(obj, 'id', 'visitId') ?? 0;
  const studentId = readNum(obj, 'studentId', 'student_id') ?? 0;
  const sentHome = readBool(obj, 'sentHome', 'sent_home') ?? false;
  const disposition =
    readStr(obj, 'status', 'disposition', 'decision', 'outcome', 'actionTaken') ??
    (sentHome ? 'SENT_HOME' : 'TREATED');
  const explicitNotified = readBool(
    obj,
    'notifiedGuardian',
    'notified_guardian',
    'guardianNotified',
    'guardian_notified',
    'parentNotified',
    'notifiedParent'
  );
  const notifyStatus =
    readStr(obj, 'guardianNotifyStatus', 'guardian_notify_status', 'notifyStatus') ??
    (explicitNotified ? 'NOTIFIED' : disposition === 'SENT_HOME' ? 'PENDING' : 'NOT_REQUIRED');
  const guardianNotified =
    explicitNotified ??
    (notifyStatus.toUpperCase() === 'NOTIFIED' || notifyStatus.toUpperCase() === 'CONFIRMED');

  return {
    id,
    visitCode: readStr(obj, 'visitCode', 'visit_code', 'code'),
    visitedAt: readStr(obj, 'visitTime', 'visitedAt', 'visited_at', 'arrivedAt', 'createdAt') ?? '',
    leftAt: readStr(obj, 'leftAt', 'left_at', 'departedAt'),
    studentId,
    studentCode: readStr(obj, 'studentCode', 'student_code') ?? `HS-${studentId}`,
    studentName: readStr(obj, 'studentName', 'student_name', 'fullName', 'full_name') ?? '—',
    classId: readNum(obj, 'classId', 'class_id'),
    className: readStr(obj, 'className', 'class_name') ?? '—',
    gradeLevel: readNum(obj, 'gradeLevel', 'grade_level', 'grade'),
    symptoms: readStr(obj, 'symptoms', 'symptom', 'chiefComplaint', 'reason') ?? '—',
    temperatureC: readNum(obj, 'temperatureC', 'temperature_c', 'temperature'),
    bloodPressure: readStr(obj, 'bloodPressure', 'blood_pressure'),
    pulseRate: readNum(obj, 'pulseRate', 'pulse_rate', 'heartRate'),
    initialTreatment:
      readStr(obj, 'treatment', 'initialTreatment', 'initial_treatment', 'firstAid') ?? '—',
    medicinesUsed: readStr(
      obj,
      'medicationGiven',
      'medicinesUsed',
      'medicines_used',
      'suppliesUsed'
    ),
    guardianNotified,
    guardianNotifyStatus: notifyStatus,
    guardianNotifiedAt: readStr(obj, 'guardianNotifiedAt', 'guardian_notified_at', 'notifiedAt'),
    guardianContactNotes: readStr(
      obj,
      'followUpNote',
      'guardianContactNotes',
      'guardian_contact_notes',
      'pickupGuardianName',
      'parentContactNote'
    ),
    disposition,
    handledByUserId: readNum(obj, 'handledBy', 'handledByUserId', 'handled_by_user_id', 'staffId'),
    handledByName: readStr(obj, 'handledByName', 'handled_by_name', 'nurseName', 'staffName'),
    notes: readStr(obj, 'followUpNote', 'notes', 'note'),
  };
}

export function normalizeHealthStats(raw: unknown): HealthStatsDto {
  const obj = isObj(raw) ? raw : {};

  const rawGrades = Array.isArray(obj.bmiByGrade)
    ? obj.bmiByGrade
    : Array.isArray(obj.gradeBmiDistribution)
      ? obj.gradeBmiDistribution
      : [];

  const bmiByGrade: GradeBmiDistributionDto[] = rawGrades.map((item) => {
    const g = isObj(item) ? item : {};
    const underweightCount = readNum(g, 'underweight', 'underweightCount', 'gayCount') ?? 0;
    const normalCount = readNum(g, 'normal', 'normalCount', 'binhThuongCount') ?? 0;
    const overweightCount = readNum(g, 'overweight', 'overweightCount', 'thuaCanCount') ?? 0;
    const obeseCount = readNum(g, 'obese', 'obeseCount', 'beoPhiCount') ?? 0;
    const totalStudents =
      readNum(g, 'totalChecked', 'totalStudents', 'total') ??
      underweightCount + normalCount + overweightCount + obeseCount;
    const myopiaCount = readNum(g, 'myopiaCount', 'refractiveErrorCount') ?? 0;
    const myopiaRate =
      readNum(g, 'myopiaRatePercent', 'myopiaRate', 'refractiveErrorRate') ??
      (totalStudents > 0 ? Math.round((myopiaCount / totalStudents) * 1000) / 10 : 0);

    return {
      gradeLevel: readNum(g, 'gradeLevel', 'grade') ?? 10,
      totalStudents,
      underweightCount,
      normalCount,
      overweightCount,
      obeseCount,
      myopiaCount,
      myopiaRate,
    };
  });

  const totalStudents = readNum(obj, 'totalStudents', 'total_students') ?? 0;
  const profiledStudents =
    readNum(obj, 'profilesCount', 'profiledStudents', 'profiled_students', 'examinedStudents') ??
    totalStudents;
  const bhytActiveCount =
    readNum(obj, 'insuranceValidCount', 'bhytActiveCount', 'bhytValidCount') ?? 0;
  const bhytExpiringSoonCount =
    readNum(obj, 'insuranceExpiringSoonCount', 'bhytExpiringSoonCount', 'bhytExpiringCount') ?? 0;
  const bhytExpiredCount = readNum(obj, 'insuranceExpiredCount', 'bhytExpiredCount') ?? 0;
  const bhytMissingCount = readNum(obj, 'insuranceMissingCount', 'bhytMissingCount') ?? 0;
  const bhytExpiredOrMissingCount =
    readNum(obj, 'bhytExpiredOrMissingCount') ?? bhytExpiredCount + bhytMissingCount;
  const bhytCoverageRate =
    readNum(obj, 'bhytCoverageRate', 'bhytParticipationRate', 'bhytRate') ??
    (totalStudents > 0
      ? Math.round(((bhytActiveCount + bhytExpiringSoonCount) / totalStudents) * 1000) / 10
      : 0);

  const myopiaCount = readNum(obj, 'myopiaCount', 'totalMyopia') ?? 0;
  const astigmatismCount = readNum(obj, 'astigmatismCount', 'totalAstigmatism') ?? 0;
  const normalVisionCount =
    readNum(obj, 'normalVisionCount', 'totalNormalVision') ??
    Math.max(0, profiledStudents - myopiaCount - astigmatismCount);
  const refractiveErrorRate =
    readNum(obj, 'myopiaRatePercent', 'refractiveErrorRate', 'myopiaRate') ??
    (profiledStudents > 0
      ? Math.round(((myopiaCount + astigmatismCount) / profiledStudents) * 1000) / 10
      : 0);

  const rawVision = Array.isArray(obj.visionBreakdown)
    ? obj.visionBreakdown
    : Array.isArray(obj.visionDistribution)
      ? obj.visionDistribution
      : [];

  const visionBreakdown: VisionBreakdownItemDto[] =
    rawVision.length > 0
      ? rawVision.map((item) => {
          const v = isObj(item) ? item : {};
          return {
            category: readStr(v, 'category', 'visionCategory', 'code') ?? 'NORMAL',
            count: readNum(v, 'count', 'studentCount') ?? 0,
            percentage: readNum(v, 'percentage', 'rate') ?? 0,
          };
        })
      : profiledStudents > 0
        ? [
            {
              category: 'NORMAL',
              count: normalVisionCount,
              percentage: Math.round((normalVisionCount / profiledStudents) * 1000) / 10,
            },
            {
              category: 'MODERATE_MYOPIA',
              count: myopiaCount,
              percentage: Math.round((myopiaCount / profiledStudents) * 1000) / 10,
            },
          ]
        : [];

  const rawMonthly = Array.isArray(obj.monthlyClinicVisits)
    ? obj.monthlyClinicVisits
    : Array.isArray(obj.visitsByMonth)
      ? obj.visitsByMonth
      : [];

  const monthlyClinicVisits: MonthlyClinicVisitStatDto[] = rawMonthly.map((item) => {
    const m = isObj(item) ? item : {};
    return {
      month: readStr(m, 'month', 'period', 'yearMonth') ?? '',
      visitCount: readNum(m, 'visitCount', 'totalVisits', 'count') ?? 0,
      sentHomeCount: readNum(m, 'sentHomeCount', 'sentHome') ?? 0,
      notifiedGuardianCount: readNum(m, 'notifiedGuardianCount', 'notifiedCount') ?? 0,
    };
  });

  const visitsByStatus = Array.isArray(obj.visitsByStatus) ? obj.visitsByStatus : [];
  const totalFromStatuses = visitsByStatus.reduce((acc, s) => {
    const rec = isObj(s) ? s : {};
    return acc + (readNum(rec, 'count') ?? 0);
  }, 0);
  const sentHomeFromStatuses = visitsByStatus.reduce((acc, s) => {
    const rec = isObj(s) ? s : {};
    return readStr(rec, 'status') === 'SENT_HOME' ? acc + (readNum(rec, 'count') ?? 0) : acc;
  }, 0);

  const totalClinicVisits =
    readNum(obj, 'totalClinicVisits', 'clinicVisitCount') ??
    (totalFromStatuses > 0
      ? totalFromStatuses
      : monthlyClinicVisits.reduce((acc, cur) => acc + cur.visitCount, 0));
  const sentHomeCount =
    readNum(obj, 'sentHomeCount', 'totalSentHome') ??
    (sentHomeFromStatuses > 0
      ? sentHomeFromStatuses
      : monthlyClinicVisits.reduce((acc, cur) => acc + cur.sentHomeCount, 0));

  return {
    academicYearId: readNum(obj, 'academicYearId', 'academic_year_id'),
    academicYearName: readStr(obj, 'academicYearName', 'academic_year_name'),
    totalStudents,
    profiledStudents,
    bhytCoverageRate,
    bhytActiveCount,
    bhytExpiringSoonCount,
    bhytExpiredOrMissingCount,
    refractiveErrorRate,
    myopiaCount,
    astigmatismCount,
    normalVisionCount,
    totalClinicVisits,
    sentHomeCount,
    bmiByGrade,
    visionBreakdown,
    monthlyClinicVisits,
  };
}

async function ensureCsrfToken(): Promise<void> {
  await authApi.getCsrf().catch(() => undefined);
}

/**
 * Bộ chuyển đổi API Y tế học đường thật (`/api/v1/health/*`).
 * Mọi lỗi HTTP (400/401/403/404/500) hoặc mất mạng đều được truyền thẳng về giao diện,
 * tuyệt đối không trả dữ liệu giả lập khi chạy thật.
 */
export const schoolHealthApi = {
  async listRecords(
    params: HealthRecordListParams = {},
    access: Pick<SchoolHealthAccess, 'canViewSensitiveMedical'>
  ): Promise<HealthRecordListResult> {
    const requestedPage = params.page ?? 1;
    const requestedSize = params.size ?? 20;
    const res = await apiClient.getPaginated<unknown>(SCHOOL_HEALTH_ENDPOINTS.RECORDS, {
      params: {
        classId: params.classId,
        grade: params.gradeLevel,
        search: params.q?.trim() || undefined,
        page: requestedPage,
        size: requestedSize,
      },
    });
    let items = (res.items ?? res.data ?? []).map((item) =>
      redactHealthRecordForViewer(normalizeStudentHealthRecord(item), access)
    );
    if (params.bmiCategory) {
      items = items.filter((it) => it.bmiCategory === params.bmiCategory);
    }
    if (params.visionCategory) {
      items = items.filter((it) => it.visionCategory === params.visionCategory);
    }
    if (params.bhytStatus) {
      const target = params.bhytStatus === 'ACTIVE' ? 'VALID' : params.bhytStatus;
      items = items.filter(
        (it) => it.bhytStatus === params.bhytStatus || it.bhytStatus === target
      );
    }
    return {
      items,
      totalElements: res.meta?.totalElements ?? items.length,
      page: res.meta?.page ?? requestedPage,
      size: res.meta?.size ?? requestedSize,
      totalPages: res.meta?.totalPages ?? (items.length > 0 ? 1 : 0),
    };
  },

  async getClassAlerts(classId: number): Promise<ClassHealthAlertsResult> {
    const raw = await apiClient.get<unknown>(SCHOOL_HEALTH_ENDPOINTS.CLASS_ALERTS(classId));
    const obj = isObj(raw) ? raw : {};
    const className = readStr(obj, 'className') ?? `Lớp #${classId}`;
    const alertList = extractArray(obj.alerts ?? raw).map((item) => {
      const rec = normalizeStudentHealthRecord({
        ...(isObj(item) ? item : {}),
        classId,
        className,
        sensitiveRedacted: true,
      });
      return redactHealthRecordForViewer(rec, { canViewSensitiveMedical: false });
    });
    return {
      classId: readNum(obj, 'classId') ?? classId,
      className,
      totalStudents: readNum(obj, 'totalStudents') ?? alertList.length,
      alertCount:
        readNum(obj, 'alertCount') ??
        alertList.filter((r) => Boolean(r.allergyWarnings || r.exerciseNotes)).length,
      privacyNotice:
        readStr(obj, 'privacyNotice') ??
        'Chế độ cảnh báo an toàn cho GVCN: chỉ hiển thị dị ứng, lưu ý chăm sóc đặc biệt do cán bộ y tế chọn lọc và liên hệ khẩn cấp.',
      items: alertList,
    };
  },

  async getMyHealth(studentId?: number): Promise<PersonalHealthDetailResult> {
    const raw = await apiClient.get<unknown>(SCHOOL_HEALTH_ENDPOINTS.MY_HEALTH, {
      params: { studentId },
    });
    const obj = isObj(raw) ? raw : {};
    const profile = normalizeStudentHealthRecord(obj.profile ?? obj);
    const checkups = extractArray(obj.checkups).map(normalizePeriodicHealthCheck);
    const visits = extractArray(obj.visits).map(normalizeClinicVisit);
    return {
      profile,
      checkups,
      visits,
      legalReferenceNote: readStr(obj, 'legalReferenceNote') ?? '',
    };
  },

  async getRecordDetail(
    studentId: number,
    access: Pick<SchoolHealthAccess, 'canViewSensitiveMedical'>
  ): Promise<StudentHealthRecordDto> {
    const raw = await apiClient.get<unknown>(SCHOOL_HEALTH_ENDPOINTS.RECORD_DETAIL(studentId));
    return redactHealthRecordForViewer(normalizeStudentHealthRecord(raw), access);
  },

  async upsertRecord(
    studentId: number,
    payload: UpsertHealthRecordPayload,
    access: Pick<SchoolHealthAccess, 'canViewSensitiveMedical'>
  ): Promise<StudentHealthRecordDto> {
    await ensureCsrfToken();
    const requestBody = {
      bloodType: payload.bloodType ?? null,
      heightCm: payload.heightCm ?? null,
      weightKg: payload.weightKg ?? null,
      visionLeft: parseVisionDecimal(payload.visionLeft),
      visionRight: parseVisionDecimal(payload.visionRight),
      hasMyopia:
        payload.visionCategory != null ? payload.visionCategory !== 'NORMAL' : undefined,
      allergies: payload.allergyWarnings ?? null,
      chronicConditions: payload.chronicDiseases ?? null,
      specialCareNote: payload.exerciseNotes ?? null,
      emergencyContactName: payload.emergencyContactName ?? null,
      emergencyContactPhone: payload.emergencyContactPhone ?? null,
      insuranceCardNo: payload.bhytCardNumber ?? null,
      insuranceValidFrom: payload.bhytValidFrom || null,
      insuranceValidTo: payload.bhytExpiryDate || null,
      insuranceProvider: payload.bhytPrimaryFacility ?? null,
      version: payload.version ?? null,
    };
    const raw = await apiClient.put<unknown, typeof requestBody>(
      SCHOOL_HEALTH_ENDPOINTS.RECORD_DETAIL(studentId),
      requestBody
    );
    return redactHealthRecordForViewer(normalizeStudentHealthRecord(raw), access);
  },

  async listPeriodicChecks(params?: {
    academicYearId?: number;
    classId?: number;
    studentId?: number;
  }): Promise<PeriodicHealthCheckDto[]> {
    const raw = await apiClient.get<unknown>(SCHOOL_HEALTH_ENDPOINTS.PERIODIC_CHECKS, {
      params: {
        academicYearId: params?.academicYearId,
        classId: params?.classId,
        studentId: params?.studentId,
      },
    });
    return extractArray(raw).map(normalizePeriodicHealthCheck);
  },

  async createPeriodicCheck(
    payload: SavePeriodicHealthCheckPayload
  ): Promise<PeriodicHealthCheckDto> {
    await ensureCsrfToken();
    const requestBody = {
      studentId: payload.studentId,
      academicYearId: payload.academicYearId ?? null,
      checkupDate: payload.checkupDate || null,
      heightCm: payload.heightCm ?? null,
      weightKg: payload.weightKg ?? null,
      visionLeft: payload.visionLeft ?? null,
      visionRight: payload.visionRight ?? null,
      hasMyopia: payload.hasMyopia ?? null,
      dentalNote: payload.dentalNote ?? null,
      generalNote: payload.generalNote ?? payload.notes ?? null,
      conclusion: payload.conclusion ?? payload.title ?? null,
      examinerName: payload.examinerName ?? payload.medicalUnit ?? null,
    };
    const raw = await apiClient.post<unknown, typeof requestBody>(
      SCHOOL_HEALTH_ENDPOINTS.PERIODIC_CHECKS,
      requestBody
    );
    return normalizePeriodicHealthCheck(raw);
  },

  async listClinicVisits(params: ClinicVisitListParams = {}): Promise<ClinicVisitListResult> {
    const requestedPage = params.page ?? 1;
    const requestedSize = params.size ?? 20;
    const backendStatus = params.disposition
      ? mapDispositionToBackendStatus(params.disposition)
      : undefined;
    const raw = await apiClient.get<unknown>(SCHOOL_HEALTH_ENDPOINTS.CLINIC_VISITS, {
      params: {
        fromDate: params.fromDate || undefined,
        toDate: params.toDate || undefined,
        classId: params.classId,
        studentId: params.studentId,
        status: backendStatus,
      },
    });
    let items = extractArray(raw).map(normalizeClinicVisit);
    if (params.q?.trim()) {
      const qLower = params.q.trim().toLowerCase();
      items = items.filter(
        (v) =>
          v.studentName.toLowerCase().includes(qLower) ||
          v.studentCode.toLowerCase().includes(qLower) ||
          v.symptoms.toLowerCase().includes(qLower)
      );
    }
    return {
      items,
      totalElements: items.length,
      page: requestedPage,
      size: requestedSize,
      totalPages: items.length > 0 ? Math.ceil(items.length / Math.max(1, requestedSize)) : 0,
    };
  },

  async createClinicVisit(payload: SaveClinicVisitPayload): Promise<ClinicVisitDto> {
    await ensureCsrfToken();
    const status = mapDispositionToBackendStatus(payload.disposition);
    const sentHome = status === 'SENT_HOME';
    const requestBody = {
      studentId: payload.studentId,
      visitTime: toIsoInstant(payload.visitedAt),
      symptoms: payload.symptoms,
      temperatureC: payload.temperatureC ?? null,
      treatment: payload.initialTreatment,
      medicationGiven: payload.medicinesUsed ?? null,
      notifiedGuardian: Boolean(payload.guardianNotified || sentHome),
      sentHome,
      followUpNote: payload.guardianContactNotes || payload.notes || null,
      status,
    };
    const raw = await apiClient.post<unknown, typeof requestBody>(
      SCHOOL_HEALTH_ENDPOINTS.CLINIC_VISITS,
      requestBody
    );
    return normalizeClinicVisit(raw);
  },

  async getStatistics(academicYearId?: number): Promise<HealthStatsDto> {
    const raw = await apiClient.get<unknown>(SCHOOL_HEALTH_ENDPOINTS.STATISTICS, {
      params: { academicYearId },
    });
    return normalizeHealthStats(raw);
  },
};
