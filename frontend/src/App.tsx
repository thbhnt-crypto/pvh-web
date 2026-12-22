import React from 'react';
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';
import { App as AntdApp, ConfigProvider } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pvhTheme } from './theme/antdTheme';
import { AuthProvider } from './context/AuthContext';
import { PrivateRoute } from './components/auth/PrivateRoute';
import {
  LIBRARY_BASE,
  LIBRARY_CANONICAL_BASE,
  LIBRARY_LEGACY_DEV_BASE,
  libraryPath,
} from './features/thu-vien/constants';

// Layouts
import { AppShell } from './components/layout/AppShell';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { SchoolSiteRedirect } from './components/layout/SchoolSiteRedirect';

// Public Pages — trang chủ, giới thiệu, tin tức, tuyển sinh, liên hệ, thư viện công khai do trang chính
// phan-van-hon-local phục vụ (xem vite.config.ts); React chỉ còn trang nộp hồ sơ một cửa.
const ProceduresPage = React.lazy(() => import('./pages/ProceduresPage').then(m => ({ default: m.ProceduresPage })));
// Thư viện số React (gốc đường dẫn lấy từ LIBRARY_BASE).
const LibraryRoutes = React.lazy(() => import('./features/thu-vien/LibraryRoutes').then(m => ({ default: m.LibraryRoutes })));
const LibraryLegacyBaseRedirect = React.lazy(() =>
  import('./features/thu-vien/LibraryRoutes').then(m => ({ default: m.LibraryLegacyBaseRedirect })),
);
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));

// Auth Pages
const LoginPage = React.lazy(() => import('./pages/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const RegisterPage = React.lazy(() => import('./pages/auth/RegisterPage').then(m => ({ default: m.RegisterPage })));
const ForgotPasswordPage = React.lazy(() => import('./pages/auth/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = React.lazy(() => import('./pages/auth/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })));
const VerifyEmailPage = React.lazy(() => import('./pages/auth/VerifyEmailPage').then(m => ({ default: m.VerifyEmailPage })));
const AccountActivationPage = React.lazy(() => import('./features/tai-khoan-hs-ph/AccountActivationPage').then(m => ({ default: m.AccountActivationPage })));
const ForcedChangePasswordPage = React.lazy(() => import('./pages/auth/ForcedChangePasswordPage').then(m => ({ default: m.ForcedChangePasswordPage })));
const ParentMyChildrenDashboard = React.lazy(() => import('./features/tai-khoan-hs-ph/ParentMyChildrenDashboard').then(m => ({ default: m.ParentMyChildrenDashboard })));
const StudentParentAccountsRoutes = React.lazy(() => import('./features/tai-khoan-hs-ph/StudentParentAccountsRoutes').then(m => ({ default: m.StudentParentAccountsRoutes })));

// Portal & Admin Pages
const PortalDashboardPage = React.lazy(() => import('./pages/portal/PortalDashboardPage').then(m => ({ default: m.PortalDashboardPage })));
const ProfilePage = React.lazy(() => import('./pages/portal/ProfilePage').then(m => ({ default: m.ProfilePage })));
const StudentProfileRoutes = React.lazy(() => import('./features/ho-so/ProfileRoutes').then(m => ({ default: m.StudentProfileRoutes })));
const StaffProfileRoutes = React.lazy(() => import('./features/ho-so/ProfileRoutes').then(m => ({ default: m.StaffProfileRoutes })));
const AiPage = React.lazy(() => import('./pages/portal/AiPage').then(m => ({ default: m.AiPage })));
const AcademicPage = React.lazy(() => import('./pages/portal/AcademicPage').then(m => ({ default: m.AcademicPage })));
const AttendancePage = React.lazy(() => import('./pages/portal/AttendancePage').then(m => ({ default: m.AttendancePage })));
const GradesPage = React.lazy(() => import('./pages/portal/GradesPage').then(m => ({ default: m.GradesPage })));
const StudentTranscriptPage = React.lazy(() => import('./features/diem/StudentTranscriptPage').then(m => ({ default: m.StudentTranscriptPage })));
const TimetablePage = React.lazy(() => import('./features/tkb/TimetablePage').then(m => ({ default: m.TimetablePage })));
const LessonLogRoutes = React.lazy(() => import('./features/so-dau-bai/LessonLogRoutes').then(m => ({ default: m.LessonLogRoutes })));
const ExamSessionRoutes = React.lazy(() => import('./features/ky-thi/ExamSessionRoutes').then(m => ({ default: m.ExamSessionRoutes })));
const AdmissionRoutes = React.lazy(() => import('./features/tuyen-sinh/AdmissionRoutes').then(m => ({ default: m.AdmissionRoutes })));
const PublicAdmissionLookupPage = React.lazy(() => import('./features/tuyen-sinh/PublicAdmissionLookupPage').then(m => ({ default: m.PublicAdmissionLookupPage })));
const YearRolloverRoutes = React.lazy(() => import('./features/ket-chuyen/YearRolloverRoutes').then(m => ({ default: m.YearRolloverRoutes })));
const SchoolHealthRoutes = React.lazy(() => import('./features/y-te/SchoolHealthRoutes').then(m => ({ default: m.SchoolHealthRoutes })));
const SchoolFeeRoutes = React.lazy(() => import('./features/khoan-thu/SchoolFeeRoutes').then(m => ({ default: m.SchoolFeeRoutes })));
const FacilitiesRoutes = React.lazy(() => import('./features/csvc/FacilitiesRoutes').then(m => ({ default: m.FacilitiesRoutes })));
const SummerReassessmentRoutes = React.lazy(() => import('./features/kiem-tra-lai/SummerReassessmentRoutes').then(m => ({ default: m.SummerReassessmentRoutes })));
const GraduationRoutes = React.lazy(() => import('./features/tot-nghiep/GraduationRoutes').then(m => ({ default: m.GraduationRoutes })));
const EmulationRoutes = React.lazy(() => import('./features/thi-dua/EmulationRoutes').then(m => ({ default: m.EmulationRoutes })));
const CorrespondenceRoutes = React.lazy(() => import('./features/van-thu/CorrespondenceRoutes').then(m => ({ default: m.CorrespondenceRoutes })));
const StaffLeaveRoutes = React.lazy(() => import('./features/nghi-phep/StaffLeaveRoutes').then(m => ({ default: m.StaffLeaveRoutes })));
const ParentMeetingRoutes = React.lazy(() => import('./features/hop-phu-huynh/ParentMeetingRoutes').then(m => ({ default: m.ParentMeetingRoutes })));
const StaffEvaluationRoutes = React.lazy(() => import('./features/danh-gia-gv/StaffEvaluationRoutes').then(m => ({ default: m.StaffEvaluationRoutes })));
const CounselingRoutes = React.lazy(() => import('./features/tu-van-tam-ly/CounselingRoutes').then(m => ({ default: m.CounselingRoutes })));
const ClubsRoutes = React.lazy(() => import('./features/cau-lac-bo/ClubsRoutes').then(m => ({ default: m.ClubsRoutes })));
const SdoReportRoutes = React.lazy(() => import('./features/bao-cao-so/SdoReportRoutes').then(m => ({ default: m.SdoReportRoutes })));
const SubjectDepartmentPage = React.lazy(() => import('./features/to-chuyen-mon/SubjectDepartmentPage').then(m => ({ default: m.SubjectDepartmentPage })));
const ExamBankRoutes = React.lazy(() => import('./features/ngan-hang-de/ExamBankRoutes').then(m => ({ default: m.ExamBankRoutes })));
const ContentPage = React.lazy(() => import('./pages/portal/ContentPage').then(m => ({ default: m.ContentPage })));
const LibraryPage = React.lazy(() => import('./pages/LibraryPage').then(m => ({ default: m.LibraryPage })));
const RequestsPage = React.lazy(() => import('./pages/portal/RequestsPage').then(m => ({ default: m.RequestsPage })));
const LearningPage = React.lazy(() => import('./pages/portal/LearningPage').then(m => ({ default: m.LearningPage })));
const YouthPage = React.lazy(() => import('./pages/portal/YouthPage').then(m => ({ default: m.YouthPage })));
const ReportsPage = React.lazy(() => import('./pages/portal/ReportsPage').then(m => ({ default: m.ReportsPage })));
const NotificationsPage = React.lazy(() => import('./pages/portal/NotificationsPage').then(m => ({ default: m.NotificationsPage })));
const ResearchPage = React.lazy(() => import('./pages/portal/ResearchPage').then(m => ({ default: m.ResearchPage })));
const AdminUsersPage = React.lazy(() => import('./pages/admin/AdminUsersPage').then(m => ({ default: m.AdminUsersPage })));
const AdminDepartmentsPage = React.lazy(() => import('./pages/admin/AdminDepartmentsPage').then(m => ({ default: m.AdminDepartmentsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const VISITOR_ID_KEY = 'pvh_visitor_id';
const OPEN_TABS_KEY = 'pvh_open_tabs';

function useSiteVisitorTracker() {
  React.useEffect(() => {
    if (typeof navigator === 'undefined' || /jsdom/i.test(navigator.userAgent)) return;
    const tabId =
      globalThis.crypto?.randomUUID?.() ??
      `${Date.now()}-${Math.random().toString(16).slice(2)}`;

    const getVisitorId = (): string => {
      try {
        const existing = localStorage.getItem(VISITOR_ID_KEY);
        if (existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing)) return existing;
        const created =
          globalThis.crypto?.randomUUID?.() ??
          `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem(VISITOR_ID_KEY, created);
        return created;
      } catch {
        return tabId;
      }
    };

    const readTabs = (): Record<string, number> => {
      const now = Date.now();
      try {
        const raw = JSON.parse(localStorage.getItem(OPEN_TABS_KEY) || '{}') as Record<string, unknown>;
        const active: Record<string, number> = {};
        for (const [k, v] of Object.entries(raw)) {
          if (typeof v === 'number' && now - v < 90_000) active[k] = v;
        }
        return active;
      } catch {
        return {};
      }
    };

    const ping = () => {
      try {
        const active = readTabs();
        active[tabId] = Date.now();
        localStorage.setItem(OPEN_TABS_KEY, JSON.stringify(active));
      } catch {
        // ignore storage errors
      }
      const vid = getVisitorId();
      void fetch(`/api/v1/public/site-stats/hit?visitorId=${encodeURIComponent(vid)}`, {
        method: 'POST',
        headers: { 'X-Visitor-Id': vid, Accept: 'application/json' },
        credentials: 'same-origin',
      }).catch(() => {});
    };

    const onPageHide = () => {
      let remaining = 0;
      try {
        const active = readTabs();
        delete active[tabId];
        remaining = Object.keys(active).length;
        localStorage.setItem(OPEN_TABS_KEY, JSON.stringify(active));
      } catch {
        // ignore storage errors
      }
      if (remaining === 0 && navigator.sendBeacon) {
        navigator.sendBeacon(`/api/v1/public/site-stats/leave?visitorId=${encodeURIComponent(getVisitorId())}`);
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') ping();
    };

    ping();
    const timer = window.setInterval(ping, 30_000);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}

export const App: React.FC = () => {
  useSiteVisitorTracker();
  return (
    <ConfigProvider theme={pvhTheme}>
      <AntdApp>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <React.Suspense fallback={<p role="status" style={{ padding: 24 }}>Đang tải trang…</p>}><Routes>
              {/* Public Portal Website */}
              <Route index element={<SchoolSiteRedirect to="/" />} />
              <Route path="/gioi-thieu" element={<SchoolSiteRedirect to="/gioi-thieu/c/99749" />} />
              <Route path="/tin-tuc" element={<SchoolSiteRedirect to="/tin-tuc-su-kien/c/99750" />} />
              <Route
                path="/thu-vien"
                element={
                  LIBRARY_BASE === LIBRARY_CANONICAL_BASE ? (
                    <Navigate to={libraryPath('/')} replace />
                  ) : (
                    <SchoolSiteRedirect to="/thu-vien-so/" />
                  )
                }
              />
              <Route path="/tuyen-sinh" element={<SchoolSiteRedirect to="/tuyen-sinh-lop-10/c/99766" />} />
              <Route path="/tuyen-sinh/xac-nhan-nhap-hoc" element={<PublicAdmissionLookupPage />} />
              <Route path="/lien-he" element={<SchoolSiteRedirect to="/lienhe" />} />
              <Route path="/" element={<AppShell />}>
                <Route path="dich-vu-cong" element={<ProceduresPage />} />
              </Route>
              <Route path={`${LIBRARY_BASE}/*`} element={<LibraryRoutes />} />
              {LIBRARY_BASE !== LIBRARY_LEGACY_DEV_BASE && (
                <Route
                  path={`${LIBRARY_LEGACY_DEV_BASE}/*`}
                  element={<LibraryLegacyBaseRedirect />}
                />
              )}

              {/* Public Auth Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/dang-ky-phu-huynh" element={<RegisterPage />} />
              <Route path="/quen-mat-khau" element={<ForgotPasswordPage />} />
              <Route path="/dat-lai-mat-khau" element={<ResetPasswordPage />} />
              <Route path="/xac-thuc-email" element={<VerifyEmailPage />} />
              <Route path="/kich-hoat-tai-khoan" element={<AccountActivationPage />} />

              {/* Mandatory Password Change */}
              <Route
                path="/doi-mat-khau-bat-buoc"
                element={
                  <PrivateRoute>
                    <ForcedChangePasswordPage />
                  </PrivateRoute>
                }
              />

              {/* Authenticated Internal Workspace (Private) */}
              <Route
                element={
                  <PrivateRoute>
                    <DashboardLayout />
                  </PrivateRoute>
                }
              >
                <Route path="/portal" element={<PortalDashboardPage />} />
                <Route path="/ho-so" element={<ProfilePage />} />

                {/* Technical Admin & Principal Scoped Routes */}
                <Route
                  path="/admin/nguoi-dung"
                  element={
                    <PrivateRoute requiredPermission="USER_READ">
                      <AdminUsersPage />
                    </PrivateRoute>
                  }
                />
                <Route
                  path="/admin/phong-ban"
                  element={
                    <PrivateRoute requiredRoles={['admin', 'principal']}>
                      <AdminDepartmentsPage />
                    </PrivateRoute>
                  }
                />

                {/* Implemented business workspaces */}
                <Route path="/portal/con-toi" element={<ParentMyChildrenDashboard />} />
                <Route path="/portal/tai-khoan-hs-ph/*" element={<StudentParentAccountsRoutes />} />
                <Route path="/portal/ho-so-hoc-sinh/*" element={<StudentProfileRoutes />} />
                <Route path="/portal/ho-so-can-bo/*" element={<StaffProfileRoutes />} />
                <Route path="/portal/to-chuyen-mon" element={<SubjectDepartmentPage />} />
                <Route path="/portal/hoc-vu" element={<AcademicPage />} />
                <Route path="/portal/tuyen-sinh/*" element={<AdmissionRoutes />} />
                <Route path="/portal/ket-chuyen/*" element={<YearRolloverRoutes />} />
                <Route path="/portal/thoi-khoa-bieu" element={<TimetablePage />} />
                <Route path="/portal/so-dau-bai/*" element={<LessonLogRoutes />} />
                <Route path="/portal/thu-vien" element={<LibraryPage />} />
                <Route path="/portal/ho-so-hanh-chinh" element={<PrivateRoute requiredRoles={['principal', 'giao_vu', 'van_phong']}><RequestsPage /></PrivateRoute>} />
                <Route path="/portal/diem-danh" element={<AttendancePage />} />
                <Route path="/portal/so-diem" element={<GradesPage />} />
                <Route path="/portal/hoc-ba" element={<StudentTranscriptPage />} />
                <Route path="/portal/hoc-ba/:studentId" element={<StudentTranscriptPage />} />
                <Route path="/portal/ky-thi/*" element={<ExamSessionRoutes />} />
                <Route path="/portal/ngan-hang-de/*" element={<ExamBankRoutes />} />
                <Route path="/portal/noi-dung" element={<PrivateRoute requiredRoles={['admin', 'principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu', 'doan_truong', 'van_phong']}><ContentPage /></PrivateRoute>} />
                <Route path="/portal/bai-tap" element={<LearningPage />} />
                <Route path="/portal/doan-truong" element={<YouthPage />} />
                <Route path="/portal/bao-cao" element={<ReportsPage />} />
                <Route path="/portal/y-te/*" element={<SchoolHealthRoutes />} />
                <Route path="/portal/khoan-thu/*" element={<SchoolFeeRoutes />} />
                <Route path="/portal/co-so-vat-chat/*" element={<FacilitiesRoutes />} />
                <Route path="/portal/kiem-tra-lai/*" element={<SummerReassessmentRoutes />} />
                <Route path="/portal/tot-nghiep/*" element={<GraduationRoutes />} />
                <Route path="/portal/thi-dua/*" element={<EmulationRoutes />} />
                <Route path="/portal/van-thu/*" element={<CorrespondenceRoutes />} />
                <Route path="/portal/nghi-phep/*" element={<StaffLeaveRoutes />} />
                <Route path="/portal/hop-phu-huynh/*" element={<ParentMeetingRoutes />} />
                <Route path="/portal/danh-gia-gv/*" element={<StaffEvaluationRoutes />} />
                <Route path="/portal/tu-van-tam-ly/*" element={<CounselingRoutes />} />
                <Route path="/portal/cau-lac-bo/*" element={<ClubsRoutes />} />
                <Route path="/portal/bao-cao-so/*" element={<SdoReportRoutes />} />
                <Route path="/portal/thong-bao" element={<NotificationsPage />} />
                <Route path="/portal/tro-ly-ai" element={<AiPage />} />
                <Route path="/portal/nghien-cuu-ai" element={<PrivateRoute requiredRoles={['admin', 'principal']}><ResearchPage /></PrivateRoute>} />
              </Route>

              {/* Fallback 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes></React.Suspense>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
      </AntdApp>
    </ConfigProvider>
  );
};

export default App;
