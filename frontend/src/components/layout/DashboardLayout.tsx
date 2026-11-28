import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { App, Layout, Menu, Button, Dropdown, Drawer, Tag, Breadcrumb } from 'antd';
import type { MenuProps } from 'antd';
import {
  LayoutDashboard,
  Users,
  Building2,
  User,
  LogOut,
  ExternalLink,
  Menu as MenuIcon,
  ShieldCheck,
  GraduationCap,
  CalendarCheck,
  BookOpen,
  HelpCircle,
  Flag,
  BarChart3,
  Bot,
  IdCard,
  Briefcase,
  CalendarRange,
  FileSpreadsheet,
  ClipboardList,
  FilePenLine,
  FileCheck2,
  UserPlus,
  RefreshCw,
  HeartPulse,
  Wallet,
  Wrench,
  BookOpenCheck,
  Award,
  Trophy,
  FileText,
  CalendarOff,
  UsersRound,
  ClipboardCheck,
  HeartHandshake,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { SchoolLogo } from '../common/SchoolLogo';
import { computePortalMenuAccess } from '../../features/ho-so/portalMenuAccess';
const NotificationBell = React.lazy(() => import('../../pages/portal/NotificationsPage').then(m => ({ default: m.NotificationBell })));
const QuickAiAssistant = React.lazy(() =>
  import('../../features/tro-ly-ai/SchoolAiChatPanel').then((m) => ({
    default: m.SchoolAiChatPanel,
  }))
);

const { Header, Sider, Content } = Layout;

export const DashboardLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const { message } = App.useApp();

  const handleLogout = async () => {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    const loginTarget =
      returnTo && returnTo !== '/portal'
        ? `/login?redirect=${encodeURIComponent(returnTo)}`
        : '/login';
    try {
      await logout();
      navigate(loginTarget, { replace: true });
    } catch (error) {
      void message.error(error instanceof Error ? error.message : 'Chưa kết thúc được phiên trên máy chủ. Vui lòng thử lại.');
    }
  };

  const access = computePortalMenuAccess(user);
  const grants = user?.grants ?? [];
  const permissions = user?.permissions ?? [];
  const hasRoleId = (...roles: string[]) => grants.some(g => roles.includes(g.roleId));
  const hasPermissionCode = (...perms: string[]) => perms.some(p => permissions.includes(p));

  // KH1 §2.3 & DEPT-API §1: Tổ chuyên môn — BGH, Giáo vụ, Tổ trưởng/phó, GVCN, GVBM/GV
  const canViewSubjectDepartments =
    hasRoleId(
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'giao_vu',
      'to_truong',
      'to_pho',
      'gv_chunhiem',
      'gv_bomon',
      'teacher'
    ) || hasPermissionCode('DEPT_PLAN_REVIEW', 'DEPT_MEETING_WRITE');

  // KH1 §2.3: Thời khóa biểu — BGH, Tổ trưởng/phó, GVCN, GVBM/GV, Giáo vụ, Học sinh, Phụ huynh
  const canViewTimetable =
    hasRoleId(
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'to_truong',
      'to_pho',
      'gv_chunhiem',
      'gv_bomon',
      'teacher',
      'giao_vu',
      'student',
      'guardian'
    ) || hasPermissionCode('TIMETABLE_GENERATE', 'TIMETABLE_PUBLISH');

  // KH1 §2.3: Học bạ — BGH (xem/ký), GVCN (nhận xét/rèn luyện), Giáo vụ (in/xuất), Học sinh, Phụ huynh
  const canViewTranscript =
    hasRoleId('principal', 'hieu_truong', 'pho_hieu_truong', 'gv_chunhiem', 'giao_vu', 'student', 'guardian') ||
    hasPermissionCode('TRANSCRIPT_SIGN', 'CONDUCT_WRITE');

  // KH1 §4.6 & EXAMBANK-API §1: Ngân hàng đề & Ôn tập — GV, Tổ trưởng/phó, Giáo vụ, BGH, Học sinh, Phụ huynh (chặn admin kỹ thuật)
  const canViewExamBank = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'to_truong',
    'to_pho',
    'gv_chunhiem',
    'gv_bomon',
    'teacher',
    'student',
    'guardian',
    'parent'
  );

  // KH5 #1: Sổ đầu bài điện tử & Lịch báo giảng — GVBM, GVCN, Tổ trưởng/phó, Giáo vụ, BGH
  const canViewLessonLog =
    hasRoleId(
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'giao_vu',
      'to_truong',
      'to_pho',
      'gv_chunhiem',
      'gv_bomon',
      'teacher'
    ) || hasPermissionCode('LESSON_LOG_WRITE', 'LESSON_LOG_APPROVE');

  // KH5 #2: Kỳ thi tập trung — Giáo vụ, BGH, GV/Giám thị, Học sinh, Phụ huynh
  const canViewExamSession =
    hasRoleId(
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'giao_vu',
      'to_truong',
      'to_pho',
      'gv_chunhiem',
      'gv_bomon',
      'teacher',
      'giam_thi',
      'student',
      'guardian',
      'parent'
    ) || hasPermissionCode('EXAM_SESSION_MANAGE', 'EXAM_SESSION_PROCTOR');

  // KH6 M10: Tuyển sinh lớp 10 — Giáo vụ, BGH, GVCN (xem lớp đã công bố); chặn admin kỹ thuật
  const canViewAdmissions = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'gv_chunhiem'
  );

  // KH6 M10: Kết chuyển năm học — Giáo vụ, BGH; chặn admin kỹ thuật
  const canViewYearRollover = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu'
  );

  // KH5 M9: Y tế học đường — Nhân viên Y tế, BGH, GVCN (chỉ cảnh báo), Phụ huynh, Học sinh
  const canViewSchoolHealth = hasRoleId(
    'y_te',
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'gv_chunhiem',
    'guardian',
    'parent',
    'student'
  );

  // KH5 M9: Khoản thu mô phỏng — Kế toán, BGH, GVCN (lớp mình), Phụ huynh, Học sinh
  const canViewSchoolFees = hasRoleId(
    'ke_toan',
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'gv_chunhiem',
    'guardian',
    'parent',
    'student'
  );

  // KH5 M9: Cơ sở vật chất & Thiết bị — Văn phòng, Giáo vụ, BGH, Tổ trưởng/phó, GVCN, GVBM/GV
  const canViewFacilities = hasRoleId(
    'van_phong',
    'giao_vu',
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'to_truong',
    'to_pho',
    'gv_chunhiem',
    'gv_bomon',
    'teacher'
  );

  // KH6 M11: Kiểm tra lại & Rèn luyện hè — BGH, Giáo vụ, GVCN, GVBM/GV, Học sinh, Phụ huynh
  const canViewRetest = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'gv_chunhiem',
    'gv_bomon',
    'teacher',
    'student',
    'guardian',
    'parent'
  );

  // KH6 M11: Xét tốt nghiệp & Đăng ký dự thi TN THPT — BGH, Giáo vụ, Học sinh
  const canViewGraduation = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'student'
  );

  // KH6 M12 gọn (8 phân hệ vận hành trường — không đụng portalMenuAccess.ts)
  const isStaffOrTeacherRole = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'van_phong',
    'giam_thi',
    'doan_truong',
    'to_truong',
    'to_pho',
    'gv_chunhiem',
    'gv_bomon',
    'teacher',
    'thu_thu',
    'ke_toan',
    'y_te',
    'tu_van_tam_ly'
  );
  const canViewEmulation = isStaffOrTeacherRole || hasRoleId('student', 'guardian', 'parent');
  const canViewCorrespondence = isStaffOrTeacherRole;
  const canViewStaffLeaves = isStaffOrTeacherRole;
  const canViewParentMeetings = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'gv_chunhiem',
    'guardian',
    'parent',
    'student'
  );
  const canViewStaffEvaluations = hasRoleId(
    'hieu_truong',
    'teacher',
    'gv_bomon',
    'gv_chunhiem',
    'to_truong',
    'to_pho'
  );
  const canViewCounseling = hasRoleId('hieu_truong', 'tu_van_tam_ly', 'gv_chunhiem', 'student');
  const canViewClubs = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'doan_truong',
    'teacher',
    'gv_bomon',
    'gv_chunhiem',
    'to_truong',
    'to_pho',
    'student'
  );
  const canViewSdoReports = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu'
  );
  // M13: Tài khoản HS & Phụ huynh + Cổng "Con tôi" (không đụng portalMenuAccess.ts)
  const canViewMyChildren = hasRoleId('guardian', 'parent');
  const canViewStudentParentAccounts = hasRoleId(
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'gv_chunhiem'
  );

  const adminChildren: NonNullable<MenuProps['items']> = [
    ...(access.canViewAdminUsers
      ? [
          {
            key: '/admin/nguoi-dung',
            icon: <Users size={18} />,
            label: 'Quản lý Người dùng & Quyền',
          },
        ]
      : []),
    ...(access.canViewAdminDepartments
      ? [
          {
            key: '/admin/phong-ban',
            icon: <Building2 size={18} />,
            label: 'Phòng ban & Tổ chuyên môn',
          },
        ]
      : []),
  ];

  const moduleChildren: NonNullable<MenuProps['items']> = [
    ...(canViewMyChildren
      ? [{ key: '/portal/con-toi', icon: <UsersRound size={18} />, label: 'Con tôi' }]
      : []),
    ...(canViewStudentParentAccounts
      ? [{ key: '/portal/tai-khoan-hs-ph', icon: <UserPlus size={18} />, label: 'Tài khoản HS & Phụ huynh' }]
      : []),
    ...(access.canViewStudentProfiles
      ? [{ key: '/portal/ho-so-hoc-sinh', icon: <IdCard size={18} />, label: 'Hồ sơ học sinh' }]
      : []),
    ...(access.canViewStaffProfiles
      ? [{ key: '/portal/ho-so-can-bo', icon: <Briefcase size={18} />, label: 'Hồ sơ cán bộ' }]
      : []),
    ...(canViewSubjectDepartments
      ? [{ key: '/portal/to-chuyen-mon', icon: <Building2 size={18} />, label: 'Tổ chuyên môn & Sinh hoạt' }]
      : []),
    ...(access.canViewContent
      ? [{ key: '/portal/noi-dung', icon: <BookOpen size={18} />, label: 'Biên tập & xuất bản' }]
      : []),
    ...(access.canViewLibrary
      ? [{ key: '/portal/thu-vien', icon: <BookOpen size={18} />, label: 'Thư viện & Mượn sách' }]
      : []),
    ...(access.canViewAdminRequests
      ? [{ key: '/portal/ho-so-hanh-chinh', icon: <Users size={18} />, label: 'Hồ sơ một cửa & Góp ý' }]
      : []),
    ...(access.canViewAcademic
      ? [{ key: '/portal/hoc-vu', icon: <GraduationCap size={18} />, label: 'Học vụ & Lớp học' }]
      : []),
    ...(canViewAdmissions
      ? [{ key: '/portal/tuyen-sinh', icon: <UserPlus size={18} />, label: 'Tuyển sinh lớp 10' }]
      : []),
    ...(canViewYearRollover
      ? [{ key: '/portal/ket-chuyen', icon: <RefreshCw size={18} />, label: 'Kết chuyển năm học' }]
      : []),
    ...(canViewTimetable
      ? [{ key: '/portal/thoi-khoa-bieu', icon: <CalendarRange size={18} />, label: 'Thời khóa biểu' }]
      : []),
    ...(canViewLessonLog
      ? [{ key: '/portal/so-dau-bai', icon: <FilePenLine size={18} />, label: 'Sổ đầu bài & Báo giảng' }]
      : []),
    ...(access.canViewAttendance
      ? [{ key: '/portal/diem-danh', icon: <CalendarCheck size={18} />, label: 'Điểm danh & Chuyên cần' }]
      : []),
    ...(access.canViewGrades
      ? [{ key: '/portal/so-diem', icon: <BookOpen size={18} />, label: 'Sổ điểm & Kế hoạch' }]
      : []),
    ...(canViewTranscript
      ? [{ key: '/portal/hoc-ba', icon: <FileSpreadsheet size={18} />, label: 'Học bạ & Tổng kết' }]
      : []),
    ...(canViewRetest
      ? [{ key: '/portal/kiem-tra-lai', icon: <BookOpenCheck size={18} />, label: 'Kiểm tra lại & Rèn luyện hè' }]
      : []),
    ...(canViewGraduation
      ? [{ key: '/portal/tot-nghiep', icon: <Award size={18} />, label: 'Xét tốt nghiệp THPT' }]
      : []),
    ...(canViewExamSession
      ? [{ key: '/portal/ky-thi', icon: <FileCheck2 size={18} />, label: 'Kỳ thi tập trung' }]
      : []),
    ...(canViewExamBank
      ? [{ key: '/portal/ngan-hang-de', icon: <ClipboardList size={18} />, label: 'Ngân hàng đề & Ôn tập' }]
      : []),
    ...(access.canViewLearning
      ? [{ key: '/portal/bai-tap', icon: <HelpCircle size={18} />, label: 'Học trực tuyến & Quiz' }]
      : []),
    ...(access.canViewYouth
      ? [{ key: '/portal/doan-truong', icon: <Flag size={18} />, label: 'Đoàn trường & Thi đua' }]
      : []),
    ...(canViewSchoolHealth
      ? [{ key: '/portal/y-te', icon: <HeartPulse size={18} />, label: 'Y tế học đường' }]
      : []),
    ...(canViewSchoolFees
      ? [{ key: '/portal/khoan-thu', icon: <Wallet size={18} />, label: 'Khoản thu & Miễn giảm' }]
      : []),
    ...(canViewFacilities
      ? [{ key: '/portal/co-so-vat-chat', icon: <Wrench size={18} />, label: 'Cơ sở vật chất & Thiết bị' }]
      : []),
    ...(canViewEmulation
      ? [{ key: '/portal/thi-dua', icon: <Trophy size={18} />, label: 'Thi đua nề nếp lớp' }]
      : []),
    ...(canViewCorrespondence
      ? [{ key: '/portal/van-thu', icon: <FileText size={18} />, label: 'Văn thư & Lịch công tác' }]
      : []),
    ...(canViewStaffLeaves
      ? [{ key: '/portal/nghi-phep', icon: <CalendarOff size={18} />, label: 'Nghỉ phép GV & Dạy thay' }]
      : []),
    ...(canViewParentMeetings
      ? [{ key: '/portal/hop-phu-huynh', icon: <UsersRound size={18} />, label: 'Họp phụ huynh' }]
      : []),
    ...(canViewStaffEvaluations
      ? [{ key: '/portal/danh-gia-gv', icon: <ClipboardCheck size={18} />, label: 'Đánh giá GV & BDTX' }]
      : []),
    ...(canViewCounseling
      ? [{ key: '/portal/tu-van-tam-ly', icon: <HeartHandshake size={18} />, label: 'Tư vấn tâm lý học đường' }]
      : []),
    ...(canViewClubs
      ? [{ key: '/portal/cau-lac-bo', icon: <Sparkles size={18} />, label: 'Câu lạc bộ học sinh' }]
      : []),
    ...(canViewSdoReports
      ? [{ key: '/portal/bao-cao-so', icon: <FileSpreadsheet size={18} />, label: 'Báo cáo thống kê Sở' }]
      : []),
    ...(access.canViewReports
      ? [{ key: '/portal/bao-cao', icon: <BarChart3 size={18} />, label: 'Báo cáo & Thống kê BGH' }]
      : []),
    ...(access.canViewAiAssistant
      ? [{ key: '/portal/tro-ly-ai', icon: <Bot size={18} />, label: 'Trợ lý AI Nhà trường' }]
      : []),
    ...(access.canViewAiResearch
      ? [{ key: '/portal/nghien-cuu-ai', icon: <Bot size={18} />, label: 'Nghiên cứu & Phiên bản AI' }]
      : []),
  ];

  // Build navigation items based on user roles & permissions (KH1 §2.3)
  const menuItems: MenuProps['items'] = [
    {
      key: '/portal',
      icon: <LayoutDashboard size={18} />,
      label: 'Bàn làm việc tổng quan',
    },
    ...(adminChildren.length > 0
      ? [
          { type: 'divider' as const },
          {
            key: 'admin-group',
            label: 'QUẢN TRỊ & HỆ THỐNG',
            type: 'group' as const,
            children: adminChildren,
          },
        ]
      : []),
    ...(moduleChildren.length > 0
      ? [
          { type: 'divider' as const },
          {
            key: 'modules-group',
            label: 'PHÂN HỆ NGHIỆP VỤ',
            type: 'group' as const,
            children: moduleChildren,
          },
        ]
      : []),
    {
      type: 'divider' as const,
    },
    {
      key: '/ho-so',
      icon: <User size={18} />,
      label: 'Hồ sơ cá nhân & Bảo mật',
    },
  ];

  const activeModuleKeys = [
    ...access.visibleMenuKeys,
    ...(canViewSubjectDepartments ? ['/portal/to-chuyen-mon'] : []),
    ...(canViewTimetable ? ['/portal/thoi-khoa-bieu'] : []),
    ...(canViewLessonLog ? ['/portal/so-dau-bai'] : []),
    ...(canViewTranscript ? ['/portal/hoc-ba'] : []),
    ...(canViewExamSession ? ['/portal/ky-thi'] : []),
    ...(canViewExamBank ? ['/portal/ngan-hang-de'] : []),
    ...(canViewAdmissions ? ['/portal/tuyen-sinh'] : []),
    ...(canViewYearRollover ? ['/portal/ket-chuyen'] : []),
    ...(canViewSchoolHealth ? ['/portal/y-te'] : []),
    ...(canViewSchoolFees ? ['/portal/khoan-thu'] : []),
    ...(canViewFacilities ? ['/portal/co-so-vat-chat'] : []),
    ...(canViewRetest ? ['/portal/kiem-tra-lai'] : []),
    ...(canViewGraduation ? ['/portal/tot-nghiep'] : []),
    ...(canViewEmulation ? ['/portal/thi-dua'] : []),
    ...(canViewCorrespondence ? ['/portal/van-thu'] : []),
    ...(canViewStaffLeaves ? ['/portal/nghi-phep'] : []),
    ...(canViewParentMeetings ? ['/portal/hop-phu-huynh'] : []),
    ...(canViewStaffEvaluations ? ['/portal/danh-gia-gv'] : []),
    ...(canViewCounseling ? ['/portal/tu-van-tam-ly'] : []),
    ...(canViewClubs ? ['/portal/cau-lac-bo'] : []),
    ...(canViewSdoReports ? ['/portal/bao-cao-so'] : []),
    ...(canViewMyChildren ? ['/portal/con-toi'] : []),
    ...(canViewStudentParentAccounts ? ['/portal/tai-khoan-hs-ph'] : []),
  ];

  const selectedMenuKey =
    activeModuleKeys.find(
      key => key !== '/portal' && (location.pathname === key || location.pathname.startsWith(`${key}/`))
    ) ?? location.pathname;

  const userDropdownItems: MenuProps['items'] = [
    {
      key: 'profile',
      icon: <User size={16} />,
      label: 'Thông tin cá nhân',
      onClick: () => navigate('/ho-so'),
    },
    {
      type: 'divider',
    },
    {
      key: 'public-site',
      icon: <ExternalLink size={16} />,
      label: 'Xem Cổng công khai',
      onClick: () => window.open('/', '_blank'),
    },
    {
      type: 'divider',
    },
    {
      key: 'logout',
      icon: <LogOut size={16} color="#E02424" />,
      danger: true,
      label: 'Đăng xuất phiên làm việc',
      onClick: handleLogout,
    },
  ];

  // Helper for primary role badge
  const primaryRole = user?.grants && user.grants.length > 0 ? user.grants[0].roleId : 'guest';

  const roleLabels: Record<string, string> = {
    admin: 'Quản trị viên',
    principal: 'Ban Giám Hiệu',
    hieu_truong: 'Hiệu trưởng',
    pho_hieu_truong: 'Phó Hiệu trưởng',
    to_truong: 'Tổ trưởng chuyên môn',
    to_pho: 'Tổ phó chuyên môn',
    giao_vu: 'Giáo vụ',
    giam_thi: 'Giám thị',
    gv_chunhiem: 'GV Chủ nhiệm',
    gv_bomon: 'GV Bộ môn',
    teacher: 'Giáo viên',
    doan_truong: 'Bí thư Đoàn',
    thu_thu: 'Thủ thư',
    van_phong: 'Cán bộ Văn phòng',
    ke_toan: 'Kế toán',
    y_te: 'Nhân viên Y tế',
    tu_van_tam_ly: 'Tư vấn tâm lý',
    student: 'Học sinh',
    guardian: 'Phụ huynh',
    guest: 'Khách',
  };

  const statusLabels: Record<string, string> = {
    ACTIVE: 'Đang hoạt động',
    PENDING_VERIFICATION: 'Chờ xác thực',
    LOCKED: 'Tạm khóa',
    DISABLED: 'Đã khóa',
    INACTIVE: 'Ngừng hoạt động',
  };

  const resolveBreadcrumbTitle = (pathname: string): string => {
    if (pathname === '/portal') return 'Bàn làm việc tổng quan';
    if (pathname === '/ho-so') return 'Hồ sơ cá nhân & Bảo mật';
    if (pathname.startsWith('/admin/nguoi-dung')) return 'Quản lý Người dùng & Quyền';
    if (pathname.startsWith('/admin/phong-ban')) return 'Phòng ban & Tổ chuyên môn';
    if (pathname.startsWith('/portal/con-toi')) return 'Cổng theo dõi Con tôi';
    if (pathname.startsWith('/portal/tai-khoan-hs-ph')) return 'Tài khoản HS & Phụ huynh';
    if (pathname.startsWith('/portal/ho-so-hoc-sinh')) return 'Hồ sơ học sinh';
    if (pathname.startsWith('/portal/ho-so-can-bo')) return 'Hồ sơ cán bộ';
    if (pathname.startsWith('/portal/to-chuyen-mon')) return 'Tổ chuyên môn & Sinh hoạt';
    if (pathname.startsWith('/portal/noi-dung')) return 'Biên tập & Xuất bản';
    if (pathname.startsWith('/portal/thu-vien')) return 'Thư viện & Mượn sách';
    if (pathname.startsWith('/portal/ho-so-hanh-chinh')) return 'Hồ sơ một cửa & Góp ý';
    if (pathname.startsWith('/portal/hoc-vu')) return 'Học vụ & Lớp học';
    if (pathname.startsWith('/portal/tuyen-sinh')) return 'Tuyển sinh lớp 10';
    if (pathname.startsWith('/portal/ket-chuyen')) return 'Kết chuyển năm học';
    if (pathname.startsWith('/portal/thoi-khoa-bieu')) return 'Thời khóa biểu';
    if (pathname.startsWith('/portal/so-dau-bai')) return 'Sổ đầu bài & Báo giảng';
    if (pathname.startsWith('/portal/diem-danh')) return 'Điểm danh & Chuyên cần';
    if (pathname.startsWith('/portal/so-diem')) return 'Sổ điểm & Kế hoạch';
    if (pathname.startsWith('/portal/hoc-ba')) return 'Học bạ & Tổng kết';
    if (pathname.startsWith('/portal/ky-thi')) return 'Kỳ thi tập trung';
    if (pathname.startsWith('/portal/ngan-hang-de')) return 'Ngân hàng đề & Ôn tập';
    if (pathname.startsWith('/portal/bai-tap')) return 'Học trực tuyến & Quiz';
    if (pathname.startsWith('/portal/doan-truong')) return 'Đoàn trường & Thi đua';
    if (pathname.startsWith('/portal/y-te')) return 'Y tế học đường';
    if (pathname.startsWith('/portal/khoan-thu')) return 'Khoản thu & Miễn giảm';
    if (pathname.startsWith('/portal/co-so-vat-chat')) return 'Cơ sở vật chất & Thiết bị';
    if (pathname.startsWith('/portal/kiem-tra-lai')) return 'Kiểm tra lại & Rèn luyện hè';
    if (pathname.startsWith('/portal/tot-nghiep')) return 'Xét tốt nghiệp THPT';
    if (pathname.startsWith('/portal/thi-dua')) return 'Thi đua nề nếp lớp';
    if (pathname.startsWith('/portal/van-thu')) return 'Văn thư & Lịch công tác tuần';
    if (pathname.startsWith('/portal/nghi-phep')) return 'Nghỉ phép GV & Dạy thay';
    if (pathname.startsWith('/portal/hop-phu-huynh')) return 'Họp phụ huynh';
    if (pathname.startsWith('/portal/danh-gia-gv')) return 'Đánh giá GV & BDTX';
    if (pathname.startsWith('/portal/tu-van-tam-ly')) return 'Tư vấn tâm lý học đường';
    if (pathname.startsWith('/portal/cau-lac-bo')) return 'Câu lạc bộ học sinh';
    if (pathname.startsWith('/portal/bao-cao-so')) return 'Báo cáo thống kê gửi Sở';
    if (pathname.startsWith('/portal/bao-cao')) return 'Báo cáo & Thống kê BGH';
    if (pathname.startsWith('/portal/thong-bao')) return 'Hộp thông báo';
    if (pathname.startsWith('/portal/tro-ly-ai')) return 'Trợ lý AI Nhà trường';
    if (pathname.startsWith('/portal/nghien-cuu-ai')) return 'Nghiên cứu & Phiên bản AI';
    return 'Không gian làm việc';
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {/* 1. Desktop Sider */}
      <Sider
        breakpoint="lg"
        collapsedWidth="0"
        zeroWidthTriggerStyle={{ display: 'none' }}
        width={260}
        style={{
          backgroundColor: '#FFFFFF',
          borderRight: '1px solid #E8EEF5',
          overflow: 'hidden',
        }}
        className="desktop-sider"
      >
        <div
          style={{
            padding: '16px 14px',
            borderBottom: '1px solid #E8EEF5',
            backgroundColor: '#FAFCFE',
          }}
        >
          <SchoolLogo size="small" showSubtitle={false} />
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selectedMenuKey]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: 0, marginTop: 8 }}
        />
      </Sider>

      {/* Mobile Drawer for Navigation */}
      <Drawer
        title="Danh mục chuyển trang"
        placement="left"
        width={280}
        onClose={() => setMobileMenuOpen(false)}
        open={mobileMenuOpen}
        styles={{ body: { padding: 0 } }}
      >
        <Menu
          mode="inline"
          selectedKeys={[selectedMenuKey]}
          items={menuItems}
          onClick={({ key }) => {
            navigate(key);
            setMobileMenuOpen(false);
          }}
          style={{ borderRight: 0 }}
        />
        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid #E8EEF5',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <a
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            style={{ color: '#0B57D0', fontSize: 13, fontWeight: 600 }}
          >
            Cổng thông tin công khai →
          </a>
          <Link
            to="/thu-vien-so/"
            onClick={() => setMobileMenuOpen(false)}
            style={{ color: '#0B57D0', fontSize: 13, fontWeight: 600 }}
          >
            Thư viện số nhà trường →
          </Link>
        </div>
      </Drawer>

      <Layout style={{ minWidth: 0 }}>
        {/* 2. Top Header */}
        <Header
          className="dashboard-header"
          style={{
            backgroundColor: '#FFFFFF',
            borderBottom: '1px solid #E8EEF5',
            padding: '0 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            height: 64,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
            <Button
              className="mobile-sider-btn"
              type="text"
              icon={<MenuIcon size={20} />}
              onClick={() => setMobileMenuOpen(true)}
              style={{ display: 'none', minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}
              aria-label="Mở menu quản trị"
            />
            <div className="dashboard-brand" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <ShieldCheck size={20} color="#0B57D0" />
              <span style={{ fontWeight: 700, color: '#173B5B', fontSize: '15px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Hệ sinh thái Nội bộ THPT Phan Văn Hớn
              </span>
            </div>
          </div>

          <div className="dashboard-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
            <React.Suspense fallback={null}><NotificationBell /></React.Suspense>
            <Link className="dashboard-public-link" to="/" style={{ color: '#0B57D0', fontSize: '13px', fontWeight: 600, whiteSpace: 'nowrap' }}>
              Cổng công khai →
            </Link>

            <Dropdown menu={{ items: userDropdownItems }} placement="bottomRight" trigger={['click']}>
              <Button aria-label="Menu tài khoản" style={{ display: 'flex', alignItems: 'center', gap: 8, height: 40, borderRadius: 6, maxWidth: 280 }}>
                <User size={16} color="#173B5B" />
                <div className="dashboard-user-label" style={{ textAlign: 'left', lineHeight: 1.2, minWidth: 0, overflow: 'hidden' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#173B5B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user?.fullName || user?.username}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748B' }}>
                    {roleLabels[primaryRole] || primaryRole}
                  </div>
                </div>
                <Tag className="dashboard-user-status" color={user?.status === 'ACTIVE' ? 'success' : 'warning'} style={{ marginLeft: 4 }}>
                  {statusLabels[user?.status ?? ''] ?? user?.status ?? 'Đang hoạt động'}
                </Tag>
              </Button>
            </Dropdown>
          </div>
        </Header>

        {/* 3. Main Content View */}
        <Content
          style={{
            margin: '16px 20px',
            minHeight: 280,
          }}
        >
          <div style={{ marginBottom: 16 }}>
            <Breadcrumb
              items={[
                { title: <Link to="/portal">Nội bộ</Link> },
                { title: resolveBreadcrumbTitle(location.pathname) },
              ]}
            />
          </div>
          <Outlet />
        </Content>
      </Layout>

      {location.pathname !== '/portal/tro-ly-ai' && (
        <Button
          type="primary"
          icon={<Bot size={17} />}
          aria-label="Mở nhanh Trợ lý AI"
          onClick={() => setAiDrawerOpen(true)}
          style={{
            position: 'fixed',
            right: 18,
            bottom: 18,
            zIndex: 990,
            borderRadius: 999,
            height: 42,
            paddingInline: 16,
            boxShadow: '0 8px 22px rgba(23, 59, 91, 0.28)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontWeight: 600,
          }}
        >
          Trợ lý AI
        </Button>
      )}

      <Drawer
        title="Trợ lý AI Nhà trường"
        placement="right"
        width="min(520px, 100vw)"
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        styles={{ body: { padding: 12 } }}
      >
        {aiDrawerOpen && (
          <React.Suspense fallback={<p role="status">Đang tải Trợ lý AI…</p>}>
            <QuickAiAssistant compact />
          </React.Suspense>
        )}
      </Drawer>

      <style>{`
        @media (max-width: 991.98px) {
          .desktop-sider { display: none; }
          .mobile-sider-btn {
            display: inline-flex !important;
          }
        }
        @media (max-width: 767.98px) {
          .dashboard-header { padding: 0 12px !important; }
          .dashboard-brand, .dashboard-public-link, .dashboard-user-status { display: none !important; }
          .dashboard-header-actions { gap: 8px !important; }
          .dashboard-user-label { max-width: 150px; }
          .ant-layout-content {
            margin: 12px 10px !important;
            max-width: 100%;
            min-width: 0;
            overflow-x: hidden;
          }
          .ant-layout-content .ant-card-head-wrapper {
            flex-wrap: wrap;
            gap: 8px;
          }
          .ant-layout-content .ant-card-head-title,
          .ant-layout-content .ant-card-extra {
            white-space: normal !important;
            min-width: 0;
            max-width: 100%;
            padding: 8px 0 !important;
          }
          .ant-layout-content .ant-space,
          .ant-layout-content .ant-space-item {
            max-width: 100%;
            min-width: 0;
          }
          .ant-layout-content .ant-select,
          .ant-layout-content .ant-input-search,
          .ant-layout-content .ant-input-group-wrapper,
          .ant-layout-content .ant-picker {
            max-width: 100% !important;
          }
          .ant-layout-content .ant-segmented {
            max-width: 100%;
            overflow-x: auto;
          }
        }
      `}</style>
    </Layout>
  );
};
