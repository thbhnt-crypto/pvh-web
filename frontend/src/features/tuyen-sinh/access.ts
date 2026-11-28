import type { Principal } from '@/types/auth';

export interface AdmissionAccess {
  /** Được vào phân hệ Tuyển sinh lớp 10 trong cổng nội bộ */
  canViewModule: boolean;
  /** Giáo vụ: tạo/sửa đợt, xóa đợt mô phỏng, cấu hình chỉ tiêu */
  canManageCampaign: boolean;
  /** Giáo vụ: nhập Excel & đồng bộ API Sở giả lập (K2) */
  canImportOrSync: boolean;
  /** Giáo vụ: kiểm hồ sơ giấy & xác nhận nhập học / không nhập học */
  canVerifyChecklist: boolean;
  /** Giáo vụ: ghi nhận khảo sát hộ & chạy phân bổ tổ hợp */
  canManageSurvey: boolean;
  /** Giáo vụ: chạy xếp lớp tự động, kéo thả/chuyển lớp tay & gửi BGH duyệt */
  canEditPlacement: boolean;
  /** Ban Giám hiệu: phê duyệt công bố hoặc yêu cầu điều chỉnh kết quả xếp lớp */
  canApprovePlacement: boolean;
  /** Giáo vụ hoặc BGH: hoàn tất sinh mã HS, hồ sơ, tài khoản & mời PH sau khi đã duyệt */
  canFinalizeAdmission: boolean;
  /** Giáo vụ, BGH, GVCN: xuất Excel & xem trước bản in A4 khi lớp đã công bố */
  canPrintAndExportRoster: boolean;
  /** GVCN (không kiêm Giáo vụ/BGH): chỉ xem danh sách lớp mới khi BGH đã duyệt công bố */
  isHomeroomViewerOnly: boolean;
  /** Nhãn vai trò hiển thị tiếng Việt */
  viewerRoleSummary: string;
}

const BGH_ROLES = new Set(['principal', 'hieu_truong', 'pho_hieu_truong']);
const GIAO_VU_ROLES = new Set(['giao_vu']);
const GVCN_ROLES = new Set(['gv_chunhiem']);

/**
 * Ma trận phân quyền Tuyển sinh lớp 10 theo KH6 mục 3:
 * - Giáo vụ: thao tác 6 bước (tạo đợt, nhập Excel/đồng bộ API, checklist hồ sơ, khảo sát tổ hợp, xếp lớp + trình duyệt, hoàn tất tiếp nhận).
 * - Ban Giám hiệu: xem toàn bộ tiến độ, phê duyệt & công bố kết quả xếp lớp, in/xuất danh sách.
 * - GVCN: xem danh sách lớp 10 mới khi đã được BGH duyệt công bố.
 * - Quản trị kỹ thuật thuần (`admin` không kiêm nghiệp vụ), Học sinh, Phụ huynh: không truy cập màn quản trị tuyển sinh nội bộ.
 */
export function computeAdmissionAccess(user: Principal | null | undefined): AdmissionAccess {
  if (!user) {
    return {
      canViewModule: false,
      canManageCampaign: false,
      canImportOrSync: false,
      canVerifyChecklist: false,
      canManageSurvey: false,
      canEditPlacement: false,
      canApprovePlacement: false,
      canFinalizeAdmission: false,
      canPrintAndExportRoster: false,
      isHomeroomViewerOnly: false,
      viewerRoleSummary: 'Khách chưa đăng nhập',
    };
  }

  const roleIds = (user.grants ?? []).map((g) => g.roleId);
  const perms = new Set(user.permissions ?? []);

  const isBgh = roleIds.some((r) => BGH_ROLES.has(r)) || perms.has('ADMISSION_APPROVE');
  const isGiaoVu = roleIds.some((r) => GIAO_VU_ROLES.has(r)) || perms.has('ADMISSION_MANAGE');
  const isGvcn = roleIds.some((r) => GVCN_ROLES.has(r));

  const canViewModule = isGiaoVu || isBgh || isGvcn;
  const isHomeroomViewerOnly = isGvcn && !isGiaoVu && !isBgh;

  let viewerRoleSummary = 'Tài khoản không thuộc phạm vi tuyển sinh';
  if (isGiaoVu && isBgh) {
    viewerRoleSummary = 'Ban Giám hiệu · Giáo vụ';
  } else if (isBgh) {
    viewerRoleSummary = 'Ban Giám hiệu (Duyệt & Giám sát tuyển sinh)';
  } else if (isGiaoVu) {
    viewerRoleSummary = 'Giáo vụ (Điều phối 6 bước tuyển sinh)';
  } else if (isGvcn) {
    viewerRoleSummary = 'Giáo viên chủ nhiệm (Xem lớp 10 mới khi đã công bố)';
  }

  return {
    canViewModule,
    canManageCampaign: isGiaoVu,
    canImportOrSync: isGiaoVu,
    canVerifyChecklist: isGiaoVu,
    canManageSurvey: isGiaoVu,
    canEditPlacement: isGiaoVu,
    canApprovePlacement: isBgh,
    canFinalizeAdmission: isGiaoVu || isBgh,
    canPrintAndExportRoster: isGiaoVu || isBgh || isGvcn,
    isHomeroomViewerOnly,
    viewerRoleSummary,
  };
}
