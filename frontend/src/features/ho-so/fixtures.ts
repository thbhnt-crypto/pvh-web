import { ApiError, type PaginatedData } from '@/types/api';
import type { Principal } from '@/types/auth';
import type {
  MeProfileResponse,
  StaffListParams,
  StaffProfileDetail,
  StaffProfileSummary,
  StudentAttendanceSummaryItem,
  StudentContactInfo,
  StudentFamilyMember,
  StudentLibraryItem,
  StudentListParams,
  StudentProfileDetail,
  StudentProfileSummary,
  StudentRewardDisciplineItem,
  StudentSensitiveInfo,
  UpdateStudentContactPayload,
  UpdateStudentFamilyPayload,
} from './types';

interface StoredStudentRecord {
  id: number;
  version: number;
  grade: number;
  studentCode: string;
  moetStudentId: string;
  identity: Omit<StudentProfileDetail['identity'], 'identityNumber'> & {
    rawIdentityNumber: string;
  };
  contact: Omit<StudentContactInfo, 'phone'> & {
    rawPhone: string;
  };
  schooling: StudentProfileDetail['schooling'];
  family: Array<
    Omit<StudentFamilyMember, 'phone'> & {
      rawPhone: string | null;
    }
  >;
  sensitive: {
    policyFlags: string[];
    rawHealthInsuranceNo: string;
    notesPrivate: string | null;
  };
}

interface StoredStaffRecord {
  userId: number;
  version: number;
  staffCode: string;
  identity: Omit<StaffProfileDetail['identity'], 'identityNumber'> & {
    rawIdentityNumber: string;
  };
  contact: Omit<StaffProfileDetail['contact'], 'phone'> & {
    rawPhone: string;
  };
  job: StaffProfileDetail['job'];
  qualifications: StaffProfileDetail['qualifications'];
  workHistory: StaffProfileDetail['workHistory'];
  rewards: StaffProfileDetail['rewards'];
  teaching: StaffProfileDetail['teaching'];
}

export const FIXTURE_CLASS_OPTIONS = [
  { id: 1, name: '12A1', grade: 12, homeroomTeacher: 'Trần Thị Bích' },
  { id: 2, name: '12A2', grade: 12, homeroomTeacher: 'Lê Hoàng Nam' },
  { id: 3, name: '11A1', grade: 11, homeroomTeacher: 'Phạm Thu Hà' },
  { id: 4, name: '10A1', grade: 10, homeroomTeacher: 'Võ Minh Khôi' },
] as const;

export const FIXTURE_DEPARTMENT_OPTIONS = [
  { id: 'BAN_GIAM_HIEU', name: 'Ban Giám hiệu' },
  { id: 'TO_TOAN', name: 'Tổ Toán - Tin' },
  { id: 'TO_VAN', name: 'Tổ Ngữ văn' },
  { id: 'PHONG_GIAO_VU', name: 'Văn phòng - Giáo vụ' },
] as const;

function maskIdentityNumber(raw: string, unmasked: boolean): string {
  if (unmasked) return raw;
  if (raw.length <= 7) return '•••••';
  return `${raw.slice(0, 4)}•••••${raw.slice(-3)}`;
}

function maskPhone(raw: string | null, unmasked: boolean): string | null {
  if (!raw) return null;
  if (unmasked) return raw;
  if (raw.length <= 5) return '•••••';
  return `${raw.slice(0, 2)}•••••${raw.slice(-3)}`;
}

function maskInsurance(raw: string, unmasked: boolean): string {
  if (unmasked) return raw;
  return `${raw.slice(0, 3)}•••••`;
}

function foldSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function createInitialStudents(): StoredStudentRecord[] {
  return [
    {
      id: 13,
      version: 3,
      grade: 12,
      studentCode: 'DEMO-HS-001',
      moetStudentId: '7900000001',
      identity: {
        lastName: 'Nguyễn',
        middleName: 'Minh',
        firstName: 'Anh',
        fullName: 'Nguyễn Minh Anh',
        gender: 'FEMALE',
        dateOfBirth: '2009-03-14',
        birthPlace: 'TP. Hồ Chí Minh',
        ethnicity: 'Kinh',
        religion: 'Không',
        nationality: 'Việt Nam',
        hometown: 'Xã Bà Điểm, TP. Hồ Chí Minh',
        rawIdentityNumber: '079209000123',
        photoUrl: null,
      },
      contact: {
        permanentAddress: '48/12 Phan Văn Hớn, Xã Bà Điểm, TP. Hồ Chí Minh',
        currentAddress: '48/12 Phan Văn Hớn, Xã Bà Điểm, TP. Hồ Chí Minh',
        rawPhone: '0901000456',
        personalEmail: 'minhanh.hs12a1@demo.example.test',
      },
      schooling: {
        enrollmentYear: 2024,
        currentClass: { id: 1, name: '12A1', homeroomTeacher: 'Trần Thị Bích' },
        combination: { code: 'KHTN1', name: 'Lý – Hóa – Sinh – Tin' },
        previousSchool: 'THCS Phan Công Hớn',
        admissionScore: 38.25,
        admissionMethod: 'THI_TUYEN',
        youthUnionJoinedAt: '2025-03-26',
        status: 'STUDYING',
        history: [
          {
            effectiveDate: '2024-09-05',
            fromStatus: null,
            toStatus: 'STUDYING',
            fromClass: null,
            toClass: '10A1',
            decisionNo: 'QĐ-102/2024-PVH',
            reason: 'Trúng tuyển lớp 10 năm học 2024–2025',
          },
          {
            effectiveDate: '2025-09-05',
            fromStatus: 'STUDYING',
            toStatus: 'STUDYING',
            fromClass: '10A1',
            toClass: '11A1',
            decisionNo: 'QĐ-218/2025-PVH',
            reason: 'Lên lớp thẳng',
          },
          {
            effectiveDate: '2026-09-05',
            fromStatus: 'STUDYING',
            toStatus: 'STUDYING',
            fromClass: '11A1',
            toClass: '12A1',
            decisionNo: 'QĐ-305/2026-PVH',
            reason: 'Lên lớp 12 theo tổ hợp KHTN1',
          },
        ],
      },
      family: [
        {
          id: 101,
          relation: 'FATHER',
          fullName: 'Nguyễn Văn Hùng',
          birthYear: 1980,
          occupation: 'Kỹ thuật viên cơ khí',
          workplace: 'Xưởng cơ khí Tân Bình Minh',
          rawPhone: '0908000788',
          email: 'hung.nguyen.ph@demo.example.test',
          isPrimaryContact: false,
          hasAccount: false,
        },
        {
          id: 102,
          relation: 'MOTHER',
          fullName: 'Lê Thị Thu Trang',
          birthYear: 1983,
          occupation: 'Nhân viên kế toán',
          workplace: 'Hợp tác xã Thương mại Bà Điểm',
          rawPhone: '0908000789',
          email: 'phuhuynh.hs12a1@demo.example.test',
          isPrimaryContact: true,
          hasAccount: true,
        },
      ],
      sensitive: {
        policyFlags: ['HO_NGHEO'],
        rawHealthInsuranceNo: 'HS479000012345',
        notesPrivate: 'Gia đình thuộc diện hỗ trợ học bổng khuyến học HK1.',
      },
    },
    {
      id: 14,
      version: 1,
      grade: 12,
      studentCode: 'DEMO-HS-002',
      moetStudentId: '7900000002',
      identity: {
        lastName: 'Lê',
        middleName: 'Quốc',
        firstName: 'Bảo',
        fullName: 'Lê Quốc Bảo',
        gender: 'MALE',
        dateOfBirth: '2009-07-22',
        birthPlace: 'TP. Hồ Chí Minh',
        ethnicity: 'Kinh',
        religion: 'Không',
        nationality: 'Việt Nam',
        hometown: 'Phường Đông Hưng Thuận, TP. Hồ Chí Minh',
        rawIdentityNumber: '079209000124',
        photoUrl: null,
      },
      contact: {
        permanentAddress: '112 Nguyễn Văn Quá, Phường Đông Hưng Thuận, TP. Hồ Chí Minh',
        currentAddress: '112 Nguyễn Văn Quá, Phường Đông Hưng Thuận, TP. Hồ Chí Minh',
        rawPhone: '0901000457',
        personalEmail: 'quocbao.hs12a1@demo.example.test',
      },
      schooling: {
        enrollmentYear: 2024,
        currentClass: { id: 1, name: '12A1', homeroomTeacher: 'Trần Thị Bích' },
        combination: { code: 'KHTN1', name: 'Lý – Hóa – Sinh – Tin' },
        previousSchool: 'THCS Nguyễn Ảnh Thủ',
        admissionScore: 39.5,
        admissionMethod: 'THI_TUYEN',
        youthUnionJoinedAt: '2025-03-26',
        status: 'STUDYING',
        history: [
          {
            effectiveDate: '2026-09-05',
            fromStatus: 'STUDYING',
            toStatus: 'STUDYING',
            fromClass: '11A1',
            toClass: '12A1',
            decisionNo: 'QĐ-305/2026-PVH',
            reason: 'Lên lớp',
          },
        ],
      },
      family: [
        {
          id: 103,
          relation: 'FATHER',
          fullName: 'Lê Thanh Sơn',
          birthYear: 1978,
          occupation: 'Cán bộ hưu trí',
          workplace: 'Phường Đông Hưng Thuận, TP. Hồ Chí Minh',
          rawPhone: '0908000790',
          email: 'son.le.ph@demo.example.test',
          isPrimaryContact: true,
          hasAccount: false,
        },
      ],
      sensitive: {
        policyFlags: ['CON_THUONG_BINH'],
        rawHealthInsuranceNo: 'HS479000012346',
        notesPrivate: 'Miễn giảm khoản đóng góp hỗ trợ học tập theo chế độ chính sách.',
      },
    },
    {
      id: 15,
      version: 1,
      grade: 12,
      studentCode: 'DEMO-HS-003',
      moetStudentId: '7900000003',
      identity: {
        lastName: 'Trần',
        middleName: 'Ngọc',
        firstName: 'Châu',
        fullName: 'Trần Ngọc Châu',
        gender: 'FEMALE',
        dateOfBirth: '2009-11-05',
        birthPlace: 'TP. Hồ Chí Minh',
        ethnicity: 'Kinh',
        religion: 'Phật giáo',
        nationality: 'Việt Nam',
        hometown: 'Phường Tân Thới Nhất, TP. Hồ Chí Minh',
        rawIdentityNumber: '079209000125',
        photoUrl: null,
      },
      contact: {
        permanentAddress: '25 Phan Văn Hớn, Phường Tân Thới Nhất, TP. Hồ Chí Minh',
        currentAddress: '25 Phan Văn Hớn, Phường Tân Thới Nhất, TP. Hồ Chí Minh',
        rawPhone: '0901000458',
        personalEmail: 'ngocchau.hs12a1@demo.example.test',
      },
      schooling: {
        enrollmentYear: 2024,
        currentClass: { id: 1, name: '12A1', homeroomTeacher: 'Trần Thị Bích' },
        combination: { code: 'KHTN1', name: 'Lý – Hóa – Sinh – Tin' },
        previousSchool: 'THCS Phan Công Hớn',
        admissionScore: 37.75,
        admissionMethod: 'THI_TUYEN',
        youthUnionJoinedAt: '2025-05-19',
        status: 'STUDYING',
        history: [
          {
            effectiveDate: '2026-09-05',
            fromStatus: 'STUDYING',
            toStatus: 'STUDYING',
            fromClass: '11A1',
            toClass: '12A1',
            decisionNo: 'QĐ-305/2026-PVH',
            reason: 'Lên lớp',
          },
        ],
      },
      family: [
        {
          id: 104,
          relation: 'MOTHER',
          fullName: 'Đặng Thị Mỹ Linh',
          birthYear: 1984,
          occupation: 'Giáo viên mầm non',
          workplace: 'Trường Mầm non Hoa Mai',
          rawPhone: '0908000791',
          email: null,
          isPrimaryContact: true,
          hasAccount: false,
        },
      ],
      sensitive: {
        policyFlags: [],
        rawHealthInsuranceNo: 'HS479000012347',
        notesPrivate: null,
      },
    },
    {
      id: 16,
      version: 1,
      grade: 12,
      studentCode: 'DEMO-HS-004',
      moetStudentId: '7900000004',
      identity: {
        lastName: 'Phạm',
        middleName: 'Gia',
        firstName: 'Huy',
        fullName: 'Phạm Gia Huy',
        gender: 'MALE',
        dateOfBirth: '2009-01-19',
        birthPlace: 'TP. Hồ Chí Minh',
        ethnicity: 'Kinh',
        religion: 'Không',
        nationality: 'Việt Nam',
        hometown: 'Phường Trung Mỹ Tây, TP. Hồ Chí Minh',
        rawIdentityNumber: '079209000126',
        photoUrl: null,
      },
      contact: {
        permanentAddress: '79 Nguyễn Ảnh Thủ, Phường Trung Mỹ Tây, TP. Hồ Chí Minh',
        currentAddress: '79 Nguyễn Ảnh Thủ, Phường Trung Mỹ Tây, TP. Hồ Chí Minh',
        rawPhone: '0901000459',
        personalEmail: 'giahuy.hs12a2@demo.example.test',
      },
      schooling: {
        enrollmentYear: 2024,
        currentClass: { id: 2, name: '12A2', homeroomTeacher: 'Lê Hoàng Nam' },
        combination: { code: 'KHXH1', name: 'Sử – Địa – KT&PL – Anh' },
        previousSchool: 'THCS Trung Mỹ Tây 1',
        admissionScore: 36.5,
        admissionMethod: 'THI_TUYEN',
        youthUnionJoinedAt: '2025-03-26',
        status: 'STUDYING',
        history: [
          {
            effectiveDate: '2026-09-05',
            fromStatus: 'STUDYING',
            toStatus: 'STUDYING',
            fromClass: '11A2',
            toClass: '12A2',
            decisionNo: 'QĐ-306/2026-PVH',
            reason: 'Lên lớp',
          },
        ],
      },
      family: [
        {
          id: 105,
          relation: 'FATHER',
          fullName: 'Phạm Minh Đức',
          birthYear: 1979,
          occupation: 'Tài xế vận tải',
          workplace: 'Hợp tác xã Vận tải Thành Công',
          rawPhone: '0908000792',
          email: null,
          isPrimaryContact: true,
          hasAccount: false,
        },
      ],
      sensitive: {
        policyFlags: ['HO_CAN_NGHEO'],
        rawHealthInsuranceNo: 'HS479000012348',
        notesPrivate: 'Đề xuất xét học bổng vượt khó HK1.',
      },
    },
    {
      id: 17,
      version: 2,
      grade: 11,
      studentCode: 'DEMO-HS-005',
      moetStudentId: '7900000005',
      identity: {
        lastName: 'Võ',
        middleName: 'Thảo',
        firstName: 'Vy',
        fullName: 'Võ Thảo Vy',
        gender: 'FEMALE',
        dateOfBirth: '2010-05-30',
        birthPlace: 'TP. Hồ Chí Minh',
        ethnicity: 'Kinh',
        religion: 'Không',
        nationality: 'Việt Nam',
        hometown: 'Xã Xuân Thới Sơn, TP. Hồ Chí Minh',
        rawIdentityNumber: '079310000127',
        photoUrl: null,
      },
      contact: {
        permanentAddress: '16 Nguyễn Văn Bứa, Xã Xuân Thới Sơn, TP. Hồ Chí Minh',
        currentAddress: '16 Nguyễn Văn Bứa, Xã Xuân Thới Sơn, TP. Hồ Chí Minh',
        rawPhone: '0901000460',
        personalEmail: 'thaovy.hs11a1@demo.example.test',
      },
      schooling: {
        enrollmentYear: 2025,
        currentClass: { id: 3, name: '11A1', homeroomTeacher: 'Phạm Thu Hà' },
        combination: { code: 'KHXH2', name: 'Văn – Sử – Địa – Tin' },
        previousSchool: 'THCS Đặng Thúc Vịnh',
        admissionScore: 37.0,
        admissionMethod: 'THI_TUYEN',
        youthUnionJoinedAt: '2026-03-26',
        status: 'RESERVED',
        history: [
          {
            effectiveDate: '2026-10-15',
            fromStatus: 'STUDYING',
            toStatus: 'RESERVED',
            fromClass: '11A1',
            toClass: '11A1',
            decisionNo: 'QĐ-412/2026-PVH',
            reason: 'Bảo lưu kết quả học tập HK1 theo đơn gia đình',
          },
        ],
      },
      family: [
        {
          id: 106,
          relation: 'MOTHER',
          fullName: 'Nguyễn Thị Kim Phượng',
          birthYear: 1986,
          occupation: 'Kinh doanh tự do',
          workplace: 'Xã Xuân Thới Sơn, TP. Hồ Chí Minh',
          rawPhone: '0908000793',
          email: null,
          isPrimaryContact: true,
          hasAccount: false,
        },
      ],
      sensitive: {
        policyFlags: [],
        rawHealthInsuranceNo: 'HS479000012349',
        notesPrivate: 'Bảo lưu 1 học kỳ để điều trị sức khỏe.',
      },
    },
    {
      id: 18,
      version: 1,
      grade: 10,
      studentCode: 'DEMO-HS-006',
      moetStudentId: '7900000006',
      identity: {
        lastName: 'Đặng',
        middleName: 'Minh',
        firstName: 'Khang',
        fullName: 'Đặng Minh Khang',
        gender: 'MALE',
        dateOfBirth: '2011-09-12',
        birthPlace: 'TP. Hồ Chí Minh',
        ethnicity: 'Hoa',
        religion: 'Không',
        nationality: 'Việt Nam',
        hometown: 'Xã Hóc Môn, TP. Hồ Chí Minh',
        rawIdentityNumber: '079211000128',
        photoUrl: null,
      },
      contact: {
        permanentAddress: '54 Lý Thường Kiệt, Xã Hóc Môn, TP. Hồ Chí Minh',
        currentAddress: '54 Lý Thường Kiệt, Xã Hóc Môn, TP. Hồ Chí Minh',
        rawPhone: '0901000461',
        personalEmail: 'minhkhang.hs10a1@demo.example.test',
      },
      schooling: {
        enrollmentYear: 2026,
        currentClass: { id: 4, name: '10A1', homeroomTeacher: 'Võ Minh Khôi' },
        combination: { code: 'KHTN2', name: 'Lý – Hóa – Tin – Công nghệ' },
        previousSchool: 'THCS Bà Điểm',
        admissionScore: 38.75,
        admissionMethod: 'TUYEN_THANG',
        youthUnionJoinedAt: null,
        status: 'STUDYING',
        history: [
          {
            effectiveDate: '2026-09-05',
            fromStatus: null,
            toStatus: 'STUDYING',
            fromClass: null,
            toClass: '10A1',
            decisionNo: 'QĐ-290/2026-PVH',
            reason: 'Nhập học lớp 10 năm học 2026–2027',
          },
        ],
      },
      family: [
        {
          id: 107,
          relation: 'FATHER',
          fullName: 'Đặng Quốc Cường',
          birthYear: 1982,
          occupation: 'Kỹ sư điện',
          workplace: 'Công ty Điện lực Hóc Môn',
          rawPhone: '0908000794',
          email: 'cuong.dang.ph@demo.example.test',
          isPrimaryContact: true,
          hasAccount: false,
        },
      ],
      sensitive: {
        policyFlags: ['DAN_TOC_THIEU_SO'],
        rawHealthInsuranceNo: 'HS479000012350',
        notesPrivate: null,
      },
    },
  ];
}

function createInitialStaff(): StoredStaffRecord[] {
  return [
    {
      userId: 2,
      version: 1,
      staffCode: 'CB-0001',
      identity: {
        fullName: 'Nguyễn Văn Hòa',
        gender: 'MALE',
        dateOfBirth: '1976-04-12',
        ethnicity: 'Kinh',
        hometown: 'Xã Hóc Môn, TP. Hồ Chí Minh',
        rawIdentityNumber: '079076000001',
        photoUrl: null,
      },
      contact: {
        rawPhone: '0903000001',
        email: 'hieutruong@demo.example.test',
        currentAddress: '18 Bà Triệu, Xã Hóc Môn, TP. Hồ Chí Minh',
      },
      job: {
        position: 'HIEU_TRUONG',
        department: { id: 'BAN_GIAM_HIEU', name: 'Ban Giám hiệu', roleInDept: 'HEAD' },
        mainSubject: 'Toán',
        employmentType: 'BIEN_CHE',
        professionalRank: 'HANG_I',
        joinedSectorAt: '1999-09-01',
        joinedSchoolAt: '2018-08-15',
      },
      qualifications: {
        degree: 'THAC_SI',
        major: 'Quản lý giáo dục',
        trainingInstitution: 'Trường Đại học Sư phạm TP. Hồ Chí Minh',
        politicalTheory: 'CAO_CAP',
        partyJoinedAt: '2004-05-19',
        foreignLanguageCert: 'Tiếng Anh B2',
        itCert: 'Ứng dụng CNTT nâng cao',
      },
      workHistory: [
        {
          fromDate: '1999-09-01',
          toDate: '2018-08-14',
          unit: 'Trường THPT Nguyễn Hữu Cầu',
          position: 'Giáo viên, Phó hiệu trưởng',
        },
        {
          fromDate: '2018-08-15',
          toDate: null,
          unit: 'Trường THPT Phan Văn Hớn',
          position: 'Hiệu trưởng',
        },
      ],
      rewards: [
        {
          year: 2025,
          title: 'Chiến sĩ thi đua cấp Thành phố',
          level: 'THANH_PHO',
          decisionNo: 'QĐ-1842/UBND-TĐ',
        },
      ],
      teaching: [
        { className: '12A1', subject: 'Chuyên đề Toán bồi dưỡng', termName: 'HK1 2026–2027' },
      ],
    },
    {
      userId: 3,
      version: 1,
      staffCode: 'CB-0002',
      identity: {
        fullName: 'Lê Thị Mai Hương',
        gender: 'FEMALE',
        dateOfBirth: '1980-09-20',
        ethnicity: 'Kinh',
        hometown: 'Phường Đông Hưng Thuận, TP. Hồ Chí Minh',
        rawIdentityNumber: '079180000002',
        photoUrl: null,
      },
      contact: {
        rawPhone: '0903000002',
        email: 'phohieutruong@demo.example.test',
        currentAddress: '95 Phan Văn Hớn, Phường Tân Thới Nhất, TP. Hồ Chí Minh',
      },
      job: {
        position: 'PHO_HIEU_TRUONG',
        department: { id: 'BAN_GIAM_HIEU', name: 'Ban Giám hiệu', roleInDept: 'DEPUTY' },
        mainSubject: 'Vật lý',
        employmentType: 'BIEN_CHE',
        professionalRank: 'HANG_I',
        joinedSectorAt: '2003-09-01',
        joinedSchoolAt: '2020-08-01',
      },
      qualifications: {
        degree: 'THAC_SI',
        major: 'Vật lý lý thuyết và Vật lý toán',
        trainingInstitution: 'Trường Đại học Khoa học Tự nhiên — ĐHQG-HCM',
        politicalTheory: 'CAO_CAP',
        partyJoinedAt: '2008-02-03',
        foreignLanguageCert: 'Tiếng Anh B2',
        itCert: 'Ứng dụng CNTT cơ bản',
      },
      workHistory: [
        {
          fromDate: '2003-09-01',
          toDate: '2020-07-31',
          unit: 'Trường THPT Bà Điểm',
          position: 'Tổ trưởng chuyên môn Vật lý',
        },
        {
          fromDate: '2020-08-01',
          toDate: null,
          unit: 'Trường THPT Phan Văn Hớn',
          position: 'Phó hiệu trưởng phụ trách chuyên môn',
        },
      ],
      rewards: [
        {
          year: 2025,
          title: 'Bằng khen UBND TP. Hồ Chí Minh',
          level: 'THANH_PHO',
          decisionNo: 'QĐ-2104/UBND-KT',
        },
      ],
      teaching: [{ className: '11A1', subject: 'Vật lý', termName: 'HK1 2026–2027' }],
    },
    {
      userId: 7,
      version: 1,
      staffCode: 'GV-0007',
      identity: {
        fullName: 'Đỗ Minh Tuấn',
        gender: 'MALE',
        dateOfBirth: '1983-11-08',
        ethnicity: 'Kinh',
        hometown: 'Xã Bà Điểm, TP. Hồ Chí Minh',
        rawIdentityNumber: '079083000007',
        photoUrl: null,
      },
      contact: {
        rawPhone: '0903000007',
        email: 'totruong.toan@demo.example.test',
        currentAddress: '32/4 Phan Văn Hớn, Xã Bà Điểm, TP. Hồ Chí Minh',
      },
      job: {
        position: 'TO_TRUONG',
        department: { id: 'TO_TOAN', name: 'Tổ Toán - Tin', roleInDept: 'HEAD' },
        mainSubject: 'Toán',
        employmentType: 'BIEN_CHE',
        professionalRank: 'HANG_II',
        joinedSectorAt: '2006-09-01',
        joinedSchoolAt: '2014-08-15',
      },
      qualifications: {
        degree: 'THAC_SI',
        major: 'Phương pháp giảng dạy Toán',
        trainingInstitution: 'Trường Đại học Sư phạm TP. Hồ Chí Minh',
        politicalTheory: 'TRUNG_CAP',
        partyJoinedAt: '2011-05-19',
        foreignLanguageCert: 'Tiếng Anh B2',
        itCert: 'Ứng dụng CNTT nâng cao',
      },
      workHistory: [
        {
          fromDate: '2006-09-01',
          toDate: '2014-08-14',
          unit: 'Trường THPT Lý Thường Kiệt',
          position: 'Giáo viên Toán',
        },
        {
          fromDate: '2014-08-15',
          toDate: null,
          unit: 'Trường THPT Phan Văn Hớn',
          position: 'Tổ trưởng Tổ Toán - Tin',
        },
      ],
      rewards: [
        {
          year: 2025,
          title: 'Chiến sĩ thi đua cơ sở',
          level: 'TRUONG',
          decisionNo: 'QĐ-188/2025-PVH',
        },
      ],
      teaching: [
        { className: '12A2', subject: 'Toán', termName: 'HK1 2026–2027' },
        { className: '10A1', subject: 'Toán', termName: 'HK1 2026–2027' },
      ],
    },
    {
      userId: 8,
      version: 1,
      staffCode: 'GV-0008',
      identity: {
        fullName: 'Trần Thị Bích',
        gender: 'FEMALE',
        dateOfBirth: '1985-07-02',
        ethnicity: 'Kinh',
        hometown: 'Xã Bà Điểm, TP. Hồ Chí Minh',
        rawIdentityNumber: '079185000008',
        photoUrl: null,
      },
      contact: {
        rawPhone: '0903000008',
        email: 'bich.tran@demo.example.test',
        currentAddress: '64 Phan Văn Hớn, Xã Bà Điểm, TP. Hồ Chí Minh',
      },
      job: {
        position: 'GIAO_VIEN',
        department: { id: 'TO_TOAN', name: 'Tổ Toán - Tin', roleInDept: 'MEMBER' },
        mainSubject: 'Toán',
        employmentType: 'BIEN_CHE',
        professionalRank: 'HANG_II',
        joinedSectorAt: '2008-09-01',
        joinedSchoolAt: '2016-08-15',
      },
      qualifications: {
        degree: 'THAC_SI',
        major: 'Toán học',
        trainingInstitution: 'Trường Đại học Sư phạm TP. Hồ Chí Minh',
        politicalTheory: 'TRUNG_CAP',
        partyJoinedAt: '2012-05-19',
        foreignLanguageCert: 'Tiếng Anh B2',
        itCert: 'Ứng dụng CNTT cơ bản',
      },
      workHistory: [
        {
          fromDate: '2008-09-01',
          toDate: '2016-08-14',
          unit: 'Trường THPT Trường Chinh',
          position: 'Giáo viên Toán',
        },
        {
          fromDate: '2016-08-15',
          toDate: null,
          unit: 'Trường THPT Phan Văn Hớn',
          position: 'Giáo viên Toán — GVCN lớp 12A1',
        },
      ],
      rewards: [
        {
          year: 2025,
          title: 'Chiến sĩ thi đua cơ sở',
          level: 'TRUONG',
          decisionNo: 'QĐ-189/2025-PVH',
        },
      ],
      teaching: [
        { className: '12A1', subject: 'Toán', termName: 'HK1 2026–2027' },
        { className: '11A1', subject: 'Toán', termName: 'HK1 2026–2027' },
      ],
    },
    {
      userId: 9,
      version: 1,
      staffCode: 'GV-0009',
      identity: {
        fullName: 'Phạm Thu Hà',
        gender: 'FEMALE',
        dateOfBirth: '1990-02-18',
        ethnicity: 'Kinh',
        hometown: 'Phường Trung Mỹ Tây, TP. Hồ Chí Minh',
        rawIdentityNumber: '079190000009',
        photoUrl: null,
      },
      contact: {
        rawPhone: '0903000009',
        email: 'ha.pham@demo.example.test',
        currentAddress: '41 Nguyễn Ảnh Thủ, Phường Trung Mỹ Tây, TP. Hồ Chí Minh',
      },
      job: {
        position: 'GIAO_VIEN',
        department: { id: 'TO_VAN', name: 'Tổ Ngữ văn', roleInDept: 'MEMBER' },
        mainSubject: 'Ngữ văn',
        employmentType: 'BIEN_CHE',
        professionalRank: 'HANG_III',
        joinedSectorAt: '2013-09-01',
        joinedSchoolAt: '2018-08-15',
      },
      qualifications: {
        degree: 'CU_NHAN',
        major: 'Sư phạm Ngữ văn',
        trainingInstitution: 'Trường Đại học Sài Gòn',
        politicalTheory: 'SO_CAP',
        partyJoinedAt: null,
        foreignLanguageCert: 'Tiếng Anh B1',
        itCert: 'Ứng dụng CNTT cơ bản',
      },
      workHistory: [
        {
          fromDate: '2018-08-15',
          toDate: null,
          unit: 'Trường THPT Phan Văn Hớn',
          position: 'Giáo viên Ngữ văn — GVCN lớp 11A1',
        },
      ],
      rewards: [
        {
          year: 2025,
          title: 'Lao động tiên tiến',
          level: 'TRUONG',
          decisionNo: 'QĐ-195/2025-PVH',
        },
      ],
      teaching: [
        { className: '11A1', subject: 'Ngữ văn', termName: 'HK1 2026–2027' },
        { className: '12A1', subject: 'Ngữ văn', termName: 'HK1 2026–2027' },
      ],
    },
    {
      userId: 4,
      version: 1,
      staffCode: 'NV-0004',
      identity: {
        fullName: 'Hoàng Quốc Việt',
        gender: 'MALE',
        dateOfBirth: '1992-06-25',
        ethnicity: 'Kinh',
        hometown: 'Phường Đông Hưng Thuận, TP. Hồ Chí Minh',
        rawIdentityNumber: '079092000004',
        photoUrl: null,
      },
      contact: {
        rawPhone: '0903000004',
        email: 'giaovu@demo.example.test',
        currentAddress: '108 Nguyễn Văn Quá, Phường Đông Hưng Thuận, TP. Hồ Chí Minh',
      },
      job: {
        position: 'NHAN_VIEN',
        department: { id: 'PHONG_GIAO_VU', name: 'Văn phòng - Giáo vụ', roleInDept: 'MEMBER' },
        mainSubject: null,
        employmentType: 'HOP_DONG',
        professionalRank: 'HANG_III',
        joinedSectorAt: '2017-09-01',
        joinedSchoolAt: '2017-09-01',
      },
      qualifications: {
        degree: 'CU_NHAN',
        major: 'Quản trị văn phòng & Học vụ',
        trainingInstitution: 'Trường Đại học Nội vụ',
        politicalTheory: 'KHONG',
        partyJoinedAt: null,
        foreignLanguageCert: 'Tiếng Anh B1',
        itCert: 'Ứng dụng CNTT nâng cao',
      },
      workHistory: [
        {
          fromDate: '2017-09-01',
          toDate: null,
          unit: 'Trường THPT Phan Văn Hớn',
          position: 'Nhân viên Giáo vụ',
        },
      ],
      rewards: [
        {
          year: 2025,
          title: 'Lao động tiên tiến',
          level: 'TRUONG',
          decisionNo: 'QĐ-201/2025-PVH',
        },
      ],
      teaching: [],
    },
  ];
}

let studentStore: StoredStudentRecord[] = createInitialStudents();
let staffStore: StoredStaffRecord[] = createInitialStaff();
let nextFamilyMemberId = 500;

export function resetProfileFixtures(): void {
  studentStore = createInitialStudents();
  staffStore = createInitialStaff();
  nextFamilyMemberId = 500;
}

function getViewerRoles(viewer: Principal | null): Set<string> {
  if (!viewer?.grants) return new Set();
  return new Set(viewer.grants.map((g) => g.roleId));
}

function hasAnyViewerRole(roles: Set<string>, targets: string[]): boolean {
  return targets.some((role) => roles.has(role));
}

interface StudentAccessPolicy {
  mode: 'ALL' | 'HOMEROOM' | 'SUBJECT' | 'SELF' | 'GUARDIAN';
  allowedClassIds?: Set<number>;
  allowedStudentIds?: Set<number>;
  selfDisplayId?: number;
  canEditContact: boolean;
  canEditSchooling: boolean;
  canViewSensitive: boolean;
}

function resolveClassScopeIds(viewer: Principal, roleIds: string[], fallbackClassId = 1): Set<number> {
  const result = new Set<number>();
  for (const grant of viewer.grants) {
    if (!roleIds.includes(grant.roleId)) continue;
    if (grant.scopeType === 'CLASS' && grant.scopeId && grant.scopeId !== '*') {
      const asNum = Number(grant.scopeId);
      if (Number.isInteger(asNum) && studentStore.some((s) => s.schooling.currentClass?.id === asNum)) {
        result.add(asNum);
      } else {
        const matched = studentStore.find(
          (s) => s.schooling.currentClass?.name.toUpperCase() === grant.scopeId.toUpperCase()
        );
        if (matched?.schooling.currentClass) {
          result.add(matched.schooling.currentClass.id);
        }
      }
    }
  }
  if (result.size === 0) {
    result.add(fallbackClassId);
  }
  return result;
}

function resolveStudentAccessPolicy(viewer: Principal | null): StudentAccessPolicy {
  if (!viewer) {
    throw new ApiError(401, 'Phiên làm việc chưa được xác thực. Vui lòng đăng nhập lại.');
  }

  const roles = getViewerRoles(viewer);

  if (hasAnyViewerRole(roles, ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu'])) {
    const canEditContact = hasAnyViewerRole(roles, ['giao_vu', 'principal', 'hieu_truong']);
    return {
      mode: 'ALL',
      canEditContact,
      canEditSchooling: roles.has('giao_vu'),
      canViewSensitive: true,
    };
  }

  if (roles.has('gv_chunhiem')) {
    return {
      mode: 'HOMEROOM',
      allowedClassIds: resolveClassScopeIds(viewer, ['gv_chunhiem'], 1),
      canEditContact: true,
      canEditSchooling: false,
      canViewSensitive: true,
    };
  }

  if (hasAnyViewerRole(roles, ['gv_bomon', 'teacher'])) {
    return {
      mode: 'SUBJECT',
      allowedClassIds: resolveClassScopeIds(viewer, ['gv_bomon', 'teacher'], 1),
      canEditContact: false,
      canEditSchooling: false,
      canViewSensitive: false,
    };
  }

  if (roles.has('student')) {
    const selfId = viewer.id > 0 && !studentStore.some((s) => s.id === viewer.id && s.id !== 13) ? viewer.id : 13;
    return {
      mode: 'SELF',
      allowedStudentIds: new Set([13, selfId]),
      selfDisplayId: selfId,
      canEditContact: false,
      canEditSchooling: false,
      canViewSensitive: false,
    };
  }

  if (roles.has('guardian')) {
    const linkedIds = new Set<number>();
    for (const grant of viewer.grants) {
      if (grant.roleId === 'guardian' && grant.scopeType === 'STUDENT' && grant.scopeId !== '*') {
        const parsed = Number(grant.scopeId);
        if (Number.isInteger(parsed) && studentStore.some((s) => s.id === parsed)) {
          linkedIds.add(parsed);
        }
      }
    }
    if (linkedIds.size === 0) {
      linkedIds.add(13);
    }
    return {
      mode: 'GUARDIAN',
      allowedStudentIds: linkedIds,
      canEditContact: false,
      canEditSchooling: false,
      canViewSensitive: false,
    };
  }

  throw new ApiError(403, 'Vai trò hiện tại không có quyền truy cập hồ sơ học sinh.');
}

function toStudentSummary(record: StoredStudentRecord, overrideId?: number): StudentProfileSummary {
  return {
    id: overrideId ?? record.id,
    studentCode: record.studentCode,
    moetStudentId: record.moetStudentId,
    fullName: record.identity.fullName,
    gender: record.identity.gender,
    dateOfBirth: record.identity.dateOfBirth,
    className: record.schooling.currentClass?.name ?? '—',
    classId: record.schooling.currentClass?.id ?? null,
    grade: record.grade,
    status: record.schooling.status,
    photoUrl: record.identity.photoUrl,
  };
}

function toStudentDetail(
  record: StoredStudentRecord,
  policy: StudentAccessPolicy,
  overrideId?: number
): StudentProfileDetail {
  const isSubjectOnly = policy.mode === 'SUBJECT';
  const unmasked = policy.canEditContact;
  const sensitive: StudentSensitiveInfo | null =
    !isSubjectOnly && policy.canViewSensitive
      ? {
          policyFlags: [...record.sensitive.policyFlags],
          healthInsuranceNo: maskInsurance(record.sensitive.rawHealthInsuranceNo, unmasked),
          notesPrivate: record.sensitive.notesPrivate,
        }
      : null;

  return {
    id: overrideId ?? record.id,
    version: record.version,
    studentCode: record.studentCode,
    moetStudentId: record.moetStudentId,
    identity: {
      lastName: record.identity.lastName,
      middleName: record.identity.middleName,
      firstName: record.identity.firstName,
      fullName: record.identity.fullName,
      gender: record.identity.gender,
      dateOfBirth: record.identity.dateOfBirth,
      birthPlace: isSubjectOnly ? null : record.identity.birthPlace,
      ethnicity: isSubjectOnly ? null : record.identity.ethnicity,
      religion: isSubjectOnly ? null : record.identity.religion,
      nationality: isSubjectOnly ? null : record.identity.nationality,
      hometown: isSubjectOnly ? null : record.identity.hometown,
      identityNumber: isSubjectOnly
        ? null
        : maskIdentityNumber(record.identity.rawIdentityNumber, unmasked),
      photoUrl: record.identity.photoUrl,
    },
    contact: isSubjectOnly
      ? null
      : {
          permanentAddress: record.contact.permanentAddress,
          currentAddress: record.contact.currentAddress,
          phone: maskPhone(record.contact.rawPhone, unmasked),
          personalEmail: record.contact.personalEmail,
        },
    schooling: {
      ...record.schooling,
      currentClass: record.schooling.currentClass ? { ...record.schooling.currentClass } : null,
      combination: null,
      history: record.schooling.history.map((h) => ({ ...h })),
    },
    family: isSubjectOnly
      ? []
      : record.family.map((member) => ({
          id: member.id,
          relation: member.relation,
          fullName: member.fullName,
          birthYear: member.birthYear,
          occupation: member.occupation,
          workplace: member.workplace,
          phone: maskPhone(member.rawPhone, unmasked),
          email: member.email,
          isPrimaryContact: member.isPrimaryContact,
          hasAccount: member.hasAccount,
        })),
    sensitive,
    permissions: {
      canEditContact: policy.canEditContact,
      canEditSchooling: policy.canEditSchooling,
      canViewSensitive: !isSubjectOnly && policy.canViewSensitive,
    },
  };
}

function paginateItems<T>(items: T[], page = 1, size = 20): PaginatedData<T> {
  const safePage = Math.max(1, page);
  const safeSize = Math.max(1, size);
  const totalElements = items.length;
  const totalPages = totalElements > 0 ? Math.ceil(totalElements / safeSize) : 0;
  const start = (safePage - 1) * safeSize;
  const sliced = items.slice(start, start + safeSize);

  return {
    data: sliced,
    items: sliced,
    meta: {
      page: safePage,
      size: safeSize,
      totalElements,
      totalPages,
    },
  };
}

export function listFixtureStudents(
  params: StudentListParams,
  viewer: Principal | null
): PaginatedData<StudentProfileSummary> {
  const policy = resolveStudentAccessPolicy(viewer);

  let scopedRecords: Array<{ record: StoredStudentRecord; displayId?: number }> = [];

  if (policy.mode === 'ALL') {
    scopedRecords = studentStore.map((record) => ({ record }));
  } else if (policy.mode === 'HOMEROOM' || policy.mode === 'SUBJECT') {
    scopedRecords = studentStore
      .filter((r) => r.schooling.currentClass && policy.allowedClassIds?.has(r.schooling.currentClass.id))
      .map((record) => ({ record }));
  } else if (policy.mode === 'SELF') {
    const baseSelf = studentStore.find((r) => r.id === 13);
    if (baseSelf) {
      scopedRecords = [{ record: baseSelf, displayId: policy.selfDisplayId ?? 13 }];
    }
  } else if (policy.mode === 'GUARDIAN') {
    scopedRecords = studentStore
      .filter((r) => policy.allowedStudentIds?.has(r.id))
      .map((record) => ({ record }));
  }

  const filtered = scopedRecords.filter(({ record }) => {
    if (params.classId !== undefined && record.schooling.currentClass?.id !== Number(params.classId)) {
      return false;
    }
    if (params.grade !== undefined && record.grade !== Number(params.grade)) {
      return false;
    }
    if (params.status && record.schooling.status !== params.status) {
      return false;
    }
    if (params.q && params.q.trim()) {
      const needle = foldSearchText(params.q);
      const haystack = foldSearchText(
        `${record.studentCode} ${record.moetStudentId} ${record.identity.fullName} ${record.schooling.currentClass?.name ?? ''}`
      );
      if (!haystack.includes(needle)) {
        return false;
      }
    }
    return true;
  });

  const summaries = filtered.map(({ record, displayId }) => toStudentSummary(record, displayId));
  return paginateItems(summaries, params.page ?? 1, params.size ?? 20);
}

function findAuthorizedStudentRecord(
  requestedId: number,
  viewer: Principal | null
): { record: StoredStudentRecord; policy: StudentAccessPolicy; displayId: number } {
  const policy = resolveStudentAccessPolicy(viewer);

  if (policy.mode === 'SELF') {
    if (!policy.allowedStudentIds?.has(requestedId)) {
      throw new ApiError(403, 'Bạn chỉ được phép xem hồ sơ học sinh của chính mình.');
    }
    const baseSelf = studentStore.find((s) => s.id === 13);
    if (!baseSelf) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ học sinh.');
    }
    return { record: baseSelf, policy, displayId: requestedId };
  }

  if (policy.mode === 'GUARDIAN') {
    if (!policy.allowedStudentIds?.has(requestedId)) {
      throw new ApiError(403, 'Bạn chỉ được xem hồ sơ của con đã xác minh liên kết.');
    }
    const target = studentStore.find((s) => s.id === requestedId);
    if (!target) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ học sinh.');
    }
    return { record: target, policy, displayId: target.id };
  }

  const target = studentStore.find((s) => s.id === requestedId);

  if (policy.mode === 'HOMEROOM') {
    if (!target || !target.schooling.currentClass || !policy.allowedClassIds?.has(target.schooling.currentClass.id)) {
      throw new ApiError(403, 'Giáo viên chủ nhiệm chỉ được xem hồ sơ học sinh thuộc lớp mình phụ trách.');
    }
    return { record: target, policy, displayId: target.id };
  }

  if (policy.mode === 'SUBJECT') {
    if (!target || !target.schooling.currentClass || !policy.allowedClassIds?.has(target.schooling.currentClass.id)) {
      throw new ApiError(403, 'Giáo viên bộ môn chỉ được xem thông tin cơ bản học sinh thuộc lớp giảng dạy.');
    }
    return { record: target, policy, displayId: target.id };
  }

  if (!target) {
    throw new ApiError(404, 'Không tìm thấy hồ sơ học sinh yêu cầu.');
  }

  return { record: target, policy, displayId: target.id };
}

export function getFixtureStudentDetail(id: number, viewer: Principal | null): StudentProfileDetail {
  const { record, policy, displayId } = findAuthorizedStudentRecord(id, viewer);
  return toStudentDetail(record, policy, displayId);
}

export function updateFixtureStudentContact(
  id: number,
  payload: UpdateStudentContactPayload,
  viewer: Principal | null
): StudentProfileDetail {
  const { record, policy, displayId } = findAuthorizedStudentRecord(id, viewer);
  if (!policy.canEditContact) {
    throw new ApiError(403, 'Bạn không có quyền chỉnh sửa thông tin liên lạc của học sinh này.');
  }
  if (payload.version !== record.version) {
    throw new ApiError(409, 'Hồ sơ vừa được cập nhật bởi người khác. Vui lòng tải lại.');
  }

  record.contact = {
    permanentAddress: payload.permanentAddress.trim(),
    currentAddress: payload.currentAddress.trim(),
    rawPhone: payload.phone.trim(),
    personalEmail: payload.personalEmail ? payload.personalEmail.trim() : null,
  };
  record.version += 1;

  return toStudentDetail(record, policy, displayId);
}

export function updateFixtureStudentFamily(
  id: number,
  payload: UpdateStudentFamilyPayload,
  viewer: Principal | null
): StudentProfileDetail {
  const { record, policy, displayId } = findAuthorizedStudentRecord(id, viewer);
  if (!policy.canEditContact) {
    throw new ApiError(403, 'Bạn không có quyền cập nhật thông tin gia đình của học sinh này.');
  }
  if (payload.version !== record.version) {
    throw new ApiError(409, 'Hồ sơ vừa được cập nhật bởi người khác. Vui lòng tải lại.');
  }

  const existingById = new Map(record.family.map((m) => [m.id, m]));
  for (const existing of record.family) {
    if (existing.hasAccount && existing.id !== undefined) {
      const stillPresent = payload.members.some((m) => m.id === existing.id);
      if (!stillPresent) {
        throw new ApiError(409, 'Không thể xóa thành viên gia đình đang liên kết tài khoản phụ huynh.');
      }
    }
  }

  record.family = payload.members.map((member) => {
    const previous = member.id !== undefined ? existingById.get(member.id) : undefined;
    const assignedId = previous?.id ?? member.id ?? ++nextFamilyMemberId;
    return {
      id: assignedId,
      relation: member.relation,
      fullName: member.fullName.trim(),
      birthYear: member.birthYear ?? null,
      occupation: member.occupation ? member.occupation.trim() : null,
      workplace: member.workplace ? member.workplace.trim() : null,
      rawPhone: member.phone ? member.phone.trim() : previous?.rawPhone ?? null,
      email: member.email ? member.email.trim() : null,
      isPrimaryContact: Boolean(member.isPrimaryContact),
      hasAccount: previous?.hasAccount ?? false,
    };
  });
  record.version += 1;

  return toStudentDetail(record, policy, displayId);
}

export function getFixtureStudentAttendanceSummary(
  id: number,
  viewer: Principal | null
): StudentAttendanceSummaryItem[] {
  findAuthorizedStudentRecord(id, viewer);
  return [];
}

export function getFixtureStudentRewards(
  id: number,
  viewer: Principal | null
): StudentRewardDisciplineItem[] {
  findAuthorizedStudentRecord(id, viewer);
  return [];
}

export function getFixtureStudentLibrary(
  id: number,
  viewer: Principal | null
): StudentLibraryItem[] {
  findAuthorizedStudentRecord(id, viewer);
  return [];
}

interface StaffAccessPolicy {
  mode: 'ALL' | 'DEPARTMENT' | 'SELF';
  departmentId?: string;
  canEdit: boolean;
  canViewSensitive: boolean;
}

const ALL_STAFF_ROLES = [
  'principal',
  'hieu_truong',
  'pho_hieu_truong',
  'giao_vu',
  'to_truong',
  'to_pho',
  'gv_chunhiem',
  'gv_bomon',
  'teacher',
  'thu_thu',
  'van_phong',
  'doan_truong',
  'giam_thi',
];

function resolveStaffAccessPolicy(viewer: Principal | null): StaffAccessPolicy {
  if (!viewer) {
    throw new ApiError(401, 'Phiên làm việc chưa được xác thực. Vui lòng đăng nhập lại.');
  }

  const roles = getViewerRoles(viewer);

  if (!hasAnyViewerRole(roles, ALL_STAFF_ROLES)) {
    throw new ApiError(403, 'Không có quyền truy cập hồ sơ cán bộ.');
  }

  if (hasAnyViewerRole(roles, ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu'])) {
    return {
      mode: 'ALL',
      canEdit: hasAnyViewerRole(roles, ['principal', 'hieu_truong', 'giao_vu']),
      canViewSensitive: true,
    };
  }

  if (hasAnyViewerRole(roles, ['to_truong', 'to_pho'])) {
    const deptGrant = viewer.grants.find(
      (g) => (g.roleId === 'to_truong' || g.roleId === 'to_pho') && g.scopeType === 'DEPARTMENT' && g.scopeId !== '*'
    );
    const deptId =
      deptGrant && staffStore.some((s) => s.job.department?.id === deptGrant.scopeId)
        ? deptGrant.scopeId
        : 'TO_TOAN';
    return {
      mode: 'DEPARTMENT',
      departmentId: deptId,
      canEdit: false,
      canViewSensitive: false,
    };
  }

  return {
    mode: 'SELF',
    canEdit: false,
    canViewSensitive: false,
  };
}

function resolveSelfStaffBaseRecord(viewer: Principal): StoredStaffRecord {
  const direct = staffStore.find((s) => s.userId === viewer.id);
  if (direct) return direct;

  const roles = getViewerRoles(viewer);
  if (hasAnyViewerRole(roles, ['principal', 'hieu_truong'])) return staffStore[0];
  if (roles.has('pho_hieu_truong')) return staffStore[1];
  if (hasAnyViewerRole(roles, ['to_truong', 'to_pho'])) return staffStore[2];
  if (roles.has('giao_vu') || roles.has('van_phong') || roles.has('thu_thu')) return staffStore[5];
  if (roles.has('gv_chunhiem')) return staffStore[3];
  return staffStore[4];
}

function toStaffSummary(record: StoredStaffRecord, overrideUserId?: number, overrideName?: string): StaffProfileSummary {
  return {
    userId: overrideUserId ?? record.userId,
    staffCode: record.staffCode,
    fullName: overrideName ?? record.identity.fullName,
    position: record.job.position,
    department: record.job.department
      ? { id: record.job.department.id, name: record.job.department.name }
      : null,
    mainSubject: record.job.mainSubject,
    photoUrl: record.identity.photoUrl,
  };
}

function toStaffDetail(
  record: StoredStaffRecord,
  policy: StaffAccessPolicy,
  overrideUserId?: number,
  overrideName?: string,
  overrideEmail?: string
): StaffProfileDetail {
  const unmasked = policy.canEdit || policy.canViewSensitive;
  return {
    userId: overrideUserId ?? record.userId,
    version: record.version,
    staffCode: record.staffCode,
    identity: {
      fullName: overrideName ?? record.identity.fullName,
      gender: record.identity.gender,
      dateOfBirth: record.identity.dateOfBirth,
      ethnicity: record.identity.ethnicity,
      hometown: record.identity.hometown,
      identityNumber: maskIdentityNumber(record.identity.rawIdentityNumber, unmasked),
      photoUrl: record.identity.photoUrl,
    },
    contact: {
      phone: maskPhone(record.contact.rawPhone, unmasked),
      email: overrideEmail ?? record.contact.email,
      currentAddress: record.contact.currentAddress,
    },
    job: {
      ...record.job,
      department: record.job.department ? { ...record.job.department } : null,
    },
    qualifications: { ...record.qualifications },
    workHistory: record.workHistory.map((item) => ({ ...item })),
    rewards: record.rewards.map((item) => ({ ...item })),
    teaching: record.teaching.map((item) => ({ ...item })),
    permissions: {
      canEdit: policy.canEdit,
      canViewSensitive: policy.canViewSensitive,
    },
  };
}

export function listFixtureStaff(
  params: StaffListParams,
  viewer: Principal | null
): PaginatedData<StaffProfileSummary> {
  const policy = resolveStaffAccessPolicy(viewer);

  let entries: Array<{ record: StoredStaffRecord; displayUserId?: number; displayName?: string }> = [];

  if (policy.mode === 'ALL') {
    entries = staffStore.map((record) => ({ record }));
  } else if (policy.mode === 'DEPARTMENT') {
    entries = staffStore
      .filter((record) => record.job.department?.id === policy.departmentId)
      .map((record) => ({ record }));
  } else if (viewer) {
    const base = resolveSelfStaffBaseRecord(viewer);
    const displayUserId = viewer.id > 0 ? viewer.id : base.userId;
    const displayName = staffStore.some((s) => s.userId === viewer.id)
      ? base.identity.fullName
      : viewer.fullName || base.identity.fullName;
    entries = [{ record: base, displayUserId, displayName }];
  }

  const filtered = entries.filter(({ record, displayName }) => {
    if (params.departmentId && record.job.department?.id !== params.departmentId) {
      return false;
    }
    if (params.position && record.job.position !== params.position) {
      return false;
    }
    if (params.q && params.q.trim()) {
      const needle = foldSearchText(params.q);
      const haystack = foldSearchText(
        `${record.staffCode} ${displayName ?? record.identity.fullName} ${record.job.mainSubject ?? ''} ${record.job.department?.name ?? ''}`
      );
      if (!haystack.includes(needle)) {
        return false;
      }
    }
    return true;
  });

  const summaries = filtered.map(({ record, displayUserId, displayName }) =>
    toStaffSummary(record, displayUserId, displayName)
  );
  return paginateItems(summaries, params.page ?? 1, params.size ?? 20);
}

export function getFixtureStaffDetail(userId: number, viewer: Principal | null): StaffProfileDetail {
  const policy = resolveStaffAccessPolicy(viewer);

  if (policy.mode === 'SELF' && viewer) {
    const base = resolveSelfStaffBaseRecord(viewer);
    if (userId !== viewer.id && userId !== base.userId) {
      throw new ApiError(403, 'Bạn chỉ được xem hồ sơ cán bộ của chính mình.');
    }
    const isExactSeed = staffStore.some((s) => s.userId === userId);
    const targetRecord = isExactSeed ? staffStore.find((s) => s.userId === userId)! : base;
    const overrideName = isExactSeed ? undefined : viewer.fullName || undefined;
    const overrideEmail = isExactSeed ? undefined : viewer.email || undefined;
    return toStaffDetail(targetRecord, { ...policy, canViewSensitive: true }, userId, overrideName, overrideEmail);
  }

  const target = staffStore.find((s) => s.userId === userId);

  if (policy.mode === 'DEPARTMENT') {
    if (viewer && userId === viewer.id && !target) {
      const base = resolveSelfStaffBaseRecord(viewer);
      return toStaffDetail(base, { ...policy, canViewSensitive: true }, viewer.id, viewer.fullName, viewer.email);
    }
    if (!target || target.job.department?.id !== policy.departmentId) {
      throw new ApiError(403, 'Tổ trưởng/Tổ phó chỉ được xem hồ sơ cán bộ thuộc tổ chuyên môn của mình.');
    }
    return toStaffDetail(target, policy);
  }

  if (!target && viewer && userId === viewer.id) {
    const base = resolveSelfStaffBaseRecord(viewer);
    return toStaffDetail(base, policy, viewer.id, viewer.fullName, viewer.email);
  }

  if (!target) {
    throw new ApiError(404, 'Không tìm thấy hồ sơ cán bộ yêu cầu.');
  }

  return toStaffDetail(target, policy);
}

export function getFixtureMyProfile(viewer: Principal | null): MeProfileResponse | null {
  if (!viewer) {
    throw new ApiError(401, 'Phiên làm việc chưa được xác thực. Vui lòng đăng nhập lại.');
  }

  const roles = getViewerRoles(viewer);

  if (roles.has('student')) {
    const selfId = viewer.id > 0 && !studentStore.some((s) => s.id === viewer.id && s.id !== 13) ? viewer.id : 13;
    return {
      kind: 'STUDENT',
      profile: getFixtureStudentDetail(selfId, viewer),
    };
  }

  if (roles.has('guardian')) {
    const linked = [
      {
        id: 13,
        studentCode: 'DEMO-HS-001',
        fullName: 'Nguyễn Minh Anh',
        className: '12A1',
      },
    ];
    return {
      kind: 'GUARDIAN',
      profile: {
        userId: viewer.id,
        fullName: viewer.fullName || 'Lê Thị Thu Trang',
        email: viewer.email || 'phuhuynh.hs12a1@demo.example.test',
        phone: '09•••••789',
        relationship: 'MOTHER',
        linkedStudents: linked,
        children: linked,
      },
    };
  }

  if (hasAnyViewerRole(roles, ALL_STAFF_ROLES)) {
    const base = resolveSelfStaffBaseRecord(viewer);
    const displayId = viewer.id > 0 ? viewer.id : base.userId;
    const isExactSeed = staffStore.some((s) => s.userId === displayId);
    const staffDetail = toStaffDetail(
      isExactSeed ? staffStore.find((s) => s.userId === displayId)! : base,
      {
        mode: 'SELF',
        canEdit: hasAnyViewerRole(roles, ['principal', 'hieu_truong', 'giao_vu']),
        canViewSensitive: true,
      },
      displayId,
      isExactSeed ? undefined : viewer.fullName || undefined,
      isExactSeed ? undefined : viewer.email || undefined
    );
    return {
      kind: 'STAFF',
      profile: staffDetail,
    };
  }

  return null;
}
