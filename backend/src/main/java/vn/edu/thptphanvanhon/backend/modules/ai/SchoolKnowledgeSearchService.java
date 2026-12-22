package vn.edu.thptphanvanhon.backend.modules.ai;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.library.repository.DocumentRepository;
import vn.edu.thptphanvanhon.backend.modules.library.service.LibraryService;

import java.util.*;

/**
 * Tầng 2 — Tra cứu kiến thức, quy chế và bài viết nhà trường trực tiếp trên PostgreSQL
 * (full-text `to_tsvector('simple', ...)` kết hợp đối chiếu từ khóa không dấu / đồng nghĩa),
 * áp dụng ngưỡng điểm liên quan tối thiểu để không bao giờ trả tin tức ngẫu nhiên cho câu hỏi mơ hồ.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SchoolKnowledgeSearchService {

    private static final int MIN_DOC_RELEVANCE_SCORE = 16;
    private static final int MIN_NEWS_RELEVANCE_SCORE = 22;

    public record RegulationArticleSeed(
            String slug,
            String categoryId,
            String title,
            String summary,
            String content,
            String sourceDocRef) {}

    public record KnowledgeHit(
            String chunkId,
            Long sourceId,
            int revision,
            String title,
            String url,
            String excerpt,
            boolean isPublic,
            int score) {
        public AiService.Citation toCitation() {
            return new AiService.Citation(chunkId, sourceId, revision, title, url, excerpt);
        }
    }

    public static final List<RegulationArticleSeed> REGULATION_SEEDS = List.of(
            new RegulationArticleSeed(
                    "hoi-dap-quy-che-thong-tu-22",
                    "THONG_BAO",
                    "Hỏi đáp Quy chế đánh giá, tính điểm và xếp loại học sinh theo Thông tư 22/2021/TT-BGDĐT (sửa đổi bởi Thông tư 89/2026/TT-BGDĐT)",
                    "Trích dẫn chính xác Điều 6, Điều 7 (nhập điểm kiểm tra bù / thi bù lần 2), Điều 8, Điều 9 (khoản 3), Điều 12, Điều 13 (rèn luyện hè), Điều 14 (kiểm tra lại; sửa đổi bởi Thông tư 89/2026/TT-BGDĐT từ 01/12/2026) và Điều 15 Thông tư số 22/2021/TT-BGDĐT.",
                    """
                    Căn cứ văn bản: Thông tư số 22/2021/TT-BGDĐT ngày 20/7/2021 của Bộ Giáo dục và Đào tạo quy định về đánh giá học sinh trung học cơ sở và học sinh trung học phổ thông; Thông tư số 89/2026/TT-BGDĐT (hiệu lực từ ngày 01/12/2026) sửa đổi, bổ sung Điều 13 và Điều 14 Thông tư 22/2021/TT-BGDĐT.

                    1. Đánh giá thường xuyên và số điểm đánh giá thường xuyên — ĐĐGtx (Điều 6):
                    - Khoản 2 Điều 6: Đối với môn học đánh giá bằng nhận xét (Giáo dục thể chất, Nghệ thuật, Nội dung giáo dục của địa phương, Hoạt động trải nghiệm, hướng nghiệp): mỗi học kỳ chọn 02 (hai) lần đánh giá thường xuyên.
                    - Khoản 2 Điều 6: Đối với môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số (không bao gồm cụm chuyên đề học tập), chọn số điểm đánh giá thường xuyên (ĐĐGtx) trong mỗi học kỳ như sau:
                      + Môn học có từ 35 tiết/năm học trở xuống: 02 ĐĐGtx;
                      + Môn học có từ trên 35 tiết đến 70 tiết/năm học: 03 ĐĐGtx;
                      + Môn học có trên 70 tiết/năm học: 04 ĐĐGtx.
                    - Khoản 3 Điều 6: Đối với cụm chuyên đề học tập của môn học ở cấp trung học phổ thông, mỗi học sinh được kiểm tra, đánh giá theo từng chuyên đề học tập, trong đó chọn kết quả của 01 (một) lần kiểm tra, đánh giá làm điểm đánh giá thường xuyên (01 ĐĐGtx) của môn học đó trong mỗi học kỳ.

                    2. Đánh giá định kỳ, nhập điểm kiểm tra bù (thi bù lần 2) và cách tính điểm trung bình môn học (Điều 7, Điều 8):
                    - Khoản 1, khoản 2 Điều 7: Môn học đánh giá bằng nhận xét được xếp mức Đạt (khi đủ số lần kiểm tra và tất cả đạt mức Đạt) hoặc Chưa đạt; cả năm xếp theo kết quả Học kỳ II. Đối với môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số:
                      + ĐTBmhk = (TĐĐGtx + 2 × ĐĐGgk + 3 × ĐĐGck) / (Số ĐĐGtx + 5).
                      + ĐTBmcn = (ĐTBmhkI + 2 × ĐTBmhkII) / 3.
                      + Điểm trung bình môn học kỳ (ĐTBmhk) và điểm trung bình môn cả năm (ĐTBmcn) là số nguyên hoặc số thập phân được lấy đến chữ số thập phân thứ nhất sau khi làm tròn số.
                    - Khoản 3, khoản 4 Điều 7 (Quy định kiểm tra, đánh giá bù và nhập điểm thi bù lần 2): Học sinh chưa thực hiện đủ số ĐĐGtx hoặc vắng mặt ở lần kiểm tra, đánh giá định kỳ (ĐĐGgk, ĐĐGck) vì lý do bất khả kháng / có lý do chính đáng được thực hiện kiểm tra, đánh giá bù (nhập điểm thi bù lần 2 trên sổ điểm điện tử) với yêu cầu tương đương lần kiểm tra trước đó; việc kiểm tra, đánh giá bù được hoàn thành trong từng học kỳ. Trường hợp học sinh không tham gia kiểm tra, đánh giá bù hoặc vắng không có lý do chính đáng thì nhận 0 (không) điểm (đối với môn đánh giá bằng nhận xét kết hợp điểm số) hoặc xếp mức Chưa đạt (đối với môn đánh giá bằng nhận xét).
                    - Điều 8: Kết quả rèn luyện của học sinh trong từng học kỳ và cả năm học được đánh giá theo 04 (bốn) mức: Tốt, Khá, Đạt, Chưa đạt.

                    3. Đánh giá kết quả học tập và quy tắc điều chỉnh mức đánh giá (Điều 9):
                    - Khoản 1, khoản 2 Điều 9: Kết quả học tập từng học kỳ và cả năm học được đánh giá theo 04 mức:
                      + Mức Tốt: Tất cả các môn học đánh giá bằng nhận xét được đánh giá mức Đạt; tất cả các môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số có ĐTBmhk, ĐTBmcn từ 6,5 điểm trở lên, trong đó có ít nhất 06 môn học đạt từ 8,0 điểm trở lên.
                      + Mức Khá: Tất cả các môn học đánh giá bằng nhận xét được đánh giá mức Đạt; tất cả các môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số có ĐTBmhk, ĐTBmcn từ 5,0 điểm trở lên, trong đó có ít nhất 06 môn học đạt từ 6,5 điểm trở lên.
                      + Mức Đạt: Có nhiều nhất 01 (một) môn học đánh giá bằng nhận xét được đánh giá mức Chưa đạt; có ít nhất 06 môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số có ĐTBmhk, ĐTBmcn từ 5,0 điểm trở lên; không có môn học nào có ĐTBmhk, ĐTBmcn dưới 3,5 điểm.
                      + Mức Chưa đạt: Các trường hợp còn lại.
                    - Khoản 3 Điều 9 (Quy tắc điều chỉnh mức đánh giá): Đối với mức Tốt và mức Khá, nếu kết quả học tập của một học kỳ hoặc cả năm học bị thấp xuống từ 02 (hai) mức trở lên chỉ do kết quả đánh giá của duy nhất 01 (một) môn học thì mức đánh giá kết quả học tập của học kỳ đó hoặc cả năm học đó được điều chỉnh lên mức liền kề.

                    4. Được lên lớp, rèn luyện trong kỳ nghỉ hè, kiểm tra lại và trường hợp phải ở lại lớp / không được lên lớp (Điều 12, Điều 13, Điều 14 Thông tư 22/2021/TT-BGDĐT; sửa đổi bởi Thông tư 89/2026/TT-BGDĐT):
                    - Khoản 1 Điều 12 (điểm a, b, c — Được lên lớp): Học sinh có đủ các điều kiện sau đây thì được lên lớp hoặc được công nhận hoàn thành chương trình trung học phổ thông: (a) Kết quả rèn luyện cả năm học đạt từ mức Đạt trở lên; (b) Kết quả học tập cả năm học đạt từ mức Đạt trở lên; (c) Nghỉ học không quá 45 buổi trong một năm học (tính theo kế hoạch giáo dục 01 buổi/ngày được quy định trong Chương trình giáo dục phổ thông, bao gồm nghỉ học có phép và không phép, nghỉ học liên tục hoặc không liên tục).
                    - Khoản 2 Điều 12 (Rèn luyện trong kỳ nghỉ hè theo Điều 13 và Kiểm tra, đánh giá lại theo Điều 14): Trường hợp học sinh chưa đủ điều kiện lên lớp thì thực hiện rèn luyện trong kỳ nghỉ hè theo Điều 13 (đối với học sinh có kết quả rèn luyện cả năm học được đánh giá mức Chưa đạt) và/hoặc kiểm tra, đánh giá lại các môn học trong kỳ nghỉ hè theo Điều 14 (đối với học sinh có kết quả học tập cả năm học được đánh giá mức Chưa đạt đối với các môn có ĐTBmcn dưới 5,0 điểm hoặc được đánh giá mức Chưa đạt; kết quả kiểm tra, đánh giá lại theo Điều 14 được dùng thay thế cho kết quả học tập cả năm học của môn học đó để xét lên lớp).
                    - Khoản 3 Điều 12 (Không được lên lớp / phải ở lại lớp): Học sinh không đáp ứng điều kiện tại khoản 1 Điều 12 (như nghỉ học quá 45 buổi trong một năm học — tức từ 46 buổi nghỉ trở lên, tính cả có phép và không phép — hoặc sau khi rèn luyện trong kỳ nghỉ hè theo Điều 13 và/hoặc kiểm tra, đánh giá lại theo Điều 14 vẫn không đủ điều kiện lên lớp) thì không được lên lớp (phải ở lại lớp).
                    - Khoản 4 Điều 12 (Học sinh khuyết tật): Đối với học sinh khuyết tật, Hiệu trưởng căn cứ kết quả đánh giá theo kế hoạch giáo dục cá nhân để xét lên lớp hoặc công nhận hoàn thành chương trình.
                    - Thông tư 89/2026/TT-BGDĐT (hiệu lực từ ngày 01/12/2026): Sửa đổi, bổ sung Điều 13 và Điều 14 Thông tư 22/2021/TT-BGDĐT theo hướng làm rõ trình tự, thủ tục rèn luyện trong kỳ nghỉ hè và kiểm tra, đánh giá lại (bổ sung thời gian linh hoạt đối với lớp cuối cấp và làm rõ kiểm tra lại sau khi rèn luyện hè đạt), không thay đổi ngưỡng điểm 5,0 và ngưỡng 45 buổi nghỉ/năm học.

                    5. Điều kiện khen thưởng danh hiệu Học sinh Xuất sắc và Học sinh Giỏi cuối năm học (Điều 15 Thông tư 22/2021/TT-BGDĐT):
                    - Điểm a khoản 1 Điều 15 — Danh hiệu "Học sinh Xuất sắc": Khen thưởng đối với những học sinh có kết quả rèn luyện cả năm học được đánh giá mức Tốt, kết quả học tập cả năm học được đánh giá mức Tốt và có ít nhất 06 (sáu) môn học được đánh giá bằng nhận xét kết hợp với đánh giá bằng điểm số có ĐTBmcn đạt từ 9,0 điểm trở lên.
                    - Điểm b khoản 1 Điều 15 — Danh hiệu "Học sinh Giỏi": Khen thưởng đối với những học sinh có kết quả rèn luyện cả năm học được đánh giá mức Tốt và kết quả học tập cả năm học được đánh giá mức Tốt (không thuộc diện đạt danh hiệu Học sinh Xuất sắc).
                    """,
                    "Thông tư 22/2021/TT-BGDĐT (sửa đổi bởi TT89/2026)"
            ),
            new RegulationArticleSeed(
                    "hoi-dap-dieu-le-truong-thpt",
                    "THONG_BAO",
                    "Hỏi đáp Điều lệ trường THPT (Thông tư 15/2026/TT-BGDĐT), Thủ tục hành chính một cửa và Quyền, nhiệm vụ học sinh",
                    "Trích dẫn Điều lệ trường phổ thông theo Thông tư 15/2026/TT-BGDĐT (thay Thông tư 32/2020/TT-BGDĐT): tổ chuyên môn (khoản 3 Điều 13), sĩ số tối đa 45 học sinh/lớp (khoản 3 Điều 16), quyền và nhiệm vụ học sinh, cùng quy trình hồ sơ hành chính một cửa (/dich-vu-cong).",
                    """
                    Căn cứ văn bản: Thông tư số 15/2026/TT-BGDĐT của Bộ Giáo dục và Đào tạo ban hành Điều lệ trường THCS, trường THPT và trường phổ thông có nhiều cấp học (thay thế Thông tư 32/2020/TT-BGDĐT).

                    1. Tổ chuyên môn và lớp học (khoản 3 Điều 13, khoản 3 Điều 16 Thông tư 15/2026/TT-BGDĐT):
                    - Trường THPT tổ chức các khối lớp 10, 11, 12 theo Chương trình GDPT 2018; mỗi lớp học có giáo viên làm công tác chủ nhiệm.
                    - Theo khoản 3 Điều 16 Thông tư 15/2026/TT-BGDĐT, mỗi lớp học cấp THCS, THPT có không quá 45 học sinh.
                    - Theo khoản 3 Điều 13 Thông tư 15/2026/TT-BGDĐT, tổ chuyên môn xây dựng kế hoạch hoạt động của tổ theo tuần, tháng, học kỳ, năm học và sinh hoạt chuyên môn ít nhất 01 lần trong 02 tuần.

                    2. Nhiệm vụ, quyền của học sinh và hành vi không được làm (Điều lệ trường phổ thông — Thông tư 15/2026/TT-BGDĐT):
                    - Nhiệm vụ của học sinh: Thực hiện nhiệm vụ học tập, rèn luyện theo chương trình, kế hoạch giáo dục của nhà trường; kính trọng cha mẹ, cán bộ, giáo viên, nhân viên của nhà trường; đoàn kết, giúp đỡ lẫn nhau trong học tập, rèn luyện; thực hiện điều lệ, nội quy nhà trường, chấp hành pháp luật của Nhà nước.
                    - Quyền của học sinh: Được bình đẳng trong việc hưởng thụ giáo dục toàn diện, được sử dụng cơ sở vật chất, thư viện, trang thiết bị phục vụ các hoạt động học tập, văn hóa, thể dục, thể thao của nhà trường; được nghỉ học khi có lý do chính đáng.
                    - Hành vi học sinh không được làm: Không được xúc phạm nhân phẩm, danh dự, xâm phạm thân thể giáo viên, cán bộ, nhân viên, người khác và học sinh khác; không được gian lận trong học tập, kiểm tra, thi, tuyển sinh.

                    3. Thủ tục hành chính một cửa và quy trình tiếp nhận hồ sơ một cửa của nhà trường (thông lệ — cần thầy cô Văn phòng / Giáo vụ xác nhận hồ sơ gốc):
                    - Danh mục thủ tục hành chính một cửa tại Trường THPT Phan Văn Hớn gồm: cấp giấy xác nhận học sinh đang theo học; cấp bản sao / trích sao học bạ từ sổ gốc; tiếp nhận hồ sơ chuyển trường đi và chuyển trường đến; đơn xin phúc khảo bài kiểm tra định kỳ; cấp lại thẻ học sinh / thẻ thư viện và đơn xin nghỉ phép dài ngày.
                    - Quy trình tiếp nhận hồ sơ một cửa gồm 04 bước: (1) Phụ huynh / học sinh nộp yêu cầu trực tuyến tại mục Dịch vụ công một cửa (/dich-vu-cong) hoặc nộp trực tiếp tại Quầy Văn phòng một cửa kèm giấy tờ minh chứng; (2) Hệ thống cấp mã biên nhận tra cứu tiến độ; (3) Cán bộ Văn phòng – Giáo vụ kiểm tra tính hợp lệ, đối chiếu hồ sơ gốc và trình Ban Giám hiệu phê duyệt; (4) Thông báo trả kết quả đúng hẹn tại Bộ phận một cửa nhà trường.
                    """,
                    "Thông tư 15/2026/TT-BGDĐT & Quy trình một cửa"
            ),
            new RegulationArticleSeed(
                    "hoi-dap-quy-dinh-thu-vien-nha-truong",
                    "HOAT_DONG",
                    "Hỏi đáp Quy định mượn trả Thư viện sách giấy và Hướng dẫn tra cứu Thư viện số Trường THPT Phan Văn Hớn",
                    "Quy định mượn trả sách, thẻ thư viện, thời hạn mượn và gia hạn sách giáo khoa / sách tham khảo (03 cuốn / 14 ngày) cùng hướng dẫn tra cứu Thư viện số (/thu-vien-so).",
                    """
                    Căn cứ văn bản: Quy định vận hành phân hệ Thư viện Trường THPT Phan Văn Hớn (thông lệ — cần thầy cô Thủ thư xác nhận đối với trường hợp đặc biệt).

                    1. Quy định mượn trả sách, thời hạn mượn và gia hạn sách giáo khoa – sách tham khảo:
                    - Mỗi học sinh, giáo viên và nhân viên được cấp 01 mã thẻ thư viện định danh trên hệ thống.
                    - Hạn mức cấu hình mặc định trên phần mềm thư viện nhà trường (thông lệ — cần thầy cô Thủ thư xác nhận khi mượn số lượng lớn phục vụ chuyên đề): Học sinh mượn tối đa 03 cuốn sách tham khảo/văn học cùng lúc trong thời hạn 14 ngày (được gia hạn tối đa 01 lần thêm 07 ngày nếu sách chưa quá hạn và chưa có người đặt trước); Giáo viên mượn tối đa 05–10 cuốn trong 30 ngày; Sách giáo khoa áp dụng chế độ mượn theo từng học kỳ hoặc cả năm học và được gia hạn đầu học kỳ II theo danh mục lớp.

                    2. Quy định quá hạn, làm mất hoặc hư hỏng sách khi mượn trả:
                    - Bạn đọc đang giữ sách quá hạn chưa trả sẽ tạm thời bị khóa đăng ký mượn cuốn mới trên hệ thống cho đến khi hoàn trả sách quá hạn tại quầy Thủ thư.
                    - Trường hợp làm mất hoặc hư hỏng sách, bạn đọc liên hệ trực tiếp quầy Thủ thư để lập biên bản và hướng dẫn khắc phục (thông lệ — cần thầy cô xác nhận).

                    3. Hướng dẫn tra cứu Thư viện số và đăng ký mượn sách trực tuyến:
                    - Truy cập mục Thư viện số (/thu-vien-so) để tìm kiếm theo tên sách, môn học, khối lớp, đọc trực tuyến sách giáo khoa điện tử, học liệu mở hoặc gửi yêu cầu đăng ký mượn sách giấy trực tuyến để nhận tại quầy Thủ thư.
                    """,
                    "Quy định Thư viện THPT Phan Văn Hớn"
            ),
            new RegulationArticleSeed(
                    "hoi-dap-noi-quy-hoc-sinh-phan-van-hon",
                    "THONG_BAO",
                    "Hỏi đáp Nội quy học sinh, Quy chế làm việc nhà trường và Khung giờ tiết học THPT Phan Văn Hớn",
                    "Khung giờ 5 tiết buổi Sáng (07:00–11:20), 5 tiết buổi Chiều (13:00–17:20), lịch Chào cờ Thứ Hai, Sinh hoạt lớp Thứ Bảy cùng nội quy và quy chế làm việc của nhà trường.",
                    """
                    Căn cứ văn bản: Khung thời gian thời khóa biểu trên hệ thống, Nội quy học sinh và Quy chế làm việc Trường THPT Phan Văn Hớn (thông lệ — cần thầy cô Ban Giám hiệu / Giám thị xác nhận khi có lịch điều chỉnh đột xuất).

                    1. Khung giờ tiết học chính khóa cấu hình trên hệ thống (Thứ Hai đến Thứ Bảy):
                    - Buổi Sáng (05 tiết): Tiết 1 (07:00 – 07:45), Tiết 2 (07:50 – 08:35), giải lao 20 phút, Tiết 3 (08:55 – 09:40), Tiết 4 (09:45 – 10:30), Tiết 5 (10:35 – 11:20).
                    - Buổi Chiều (05 tiết): Tiết 1 (13:00 – 13:45), Tiết 2 (13:50 – 14:35), giải lao 20 phút, Tiết 3 (14:55 – 15:40), Tiết 4 (15:45 – 16:30), Tiết 5 (16:35 – 17:20).
                    - Tiết cố định hằng tuần: Chào cờ đầu tuần vào Tiết 1 sáng Thứ Hai; Sinh hoạt lớp cuối tuần vào Tiết 5 ngày Thứ Bảy.

                    2. Nội quy học sinh về đồng phục, chuyên cần và tác phong:
                    - Học sinh có mặt tại trường đúng giờ, mặc đồng phục và đeo bảng tên theo quy định nhà trường.
                    - Các trường hợp đi học trễ hoặc vắng học được Giám thị và Giáo viên chủ nhiệm ghi nhận trên sổ điểm danh điện tử để phối hợp cùng phụ huynh theo dõi.

                    3. Nội quy và quy chế làm việc của cán bộ, giáo viên, nhân viên nhà trường:
                    - Giáo viên thực hiện giảng dạy đúng phân công chuyên môn và thời khóa biểu đã công bố, cập nhật sổ điểm danh, sổ đầu bài và sổ điểm điện tử đúng tiến độ học kỳ; tham gia sinh hoạt tổ chuyên môn định kỳ theo khoản 3 Điều 13 Thông tư 15/2026/TT-BGDĐT.
                    - Cán bộ hành chính, Văn phòng, Giáo vụ, Thư viện, Giám thị và Y tế trực trong giờ hành chính từ Thứ Hai đến Thứ Bảy (Sáng 07:00 – 11:30, Chiều 13:00 – 17:00), tuân thủ chuẩn mực ứng xử sư phạm và quy trình tiếp nhận hồ sơ một cửa.
                    """,
                    "Nội quy & Quy chế làm việc THPT Phan Văn Hớn"
            ),
            new RegulationArticleSeed(
                    "hoi-dap-tuyen-sinh-va-lien-he",
                    "TUYEN_SINH",
                    "Hỏi đáp Tuyển sinh lớp 10, Tổ hợp môn tự chọn CT 2018 và Thông tin liên hệ các bộ phận Trường THPT Phan Văn Hớn",
                    "Thông tin địa chỉ trường tại xã Bà Điểm – huyện Hóc Môn – TP.HCM, tuyển sinh lớp 10 Chương trình GDPT 2018 và thông tin liên hệ các bộ phận trong trường.",
                    """
                    Căn cứ văn bản: Thông tư 32/2018/TT-BGDĐT, Thông tư 13/2022/TT-BGDĐT của Bộ GD&ĐT về Chương trình GDPT 2018 cấp THPT và thông tin giới thiệu Trường THPT Phan Văn Hớn.

                    1. Địa chỉ nhà trường và Thông tin liên hệ các bộ phận trong trường:
                    - Tên đơn vị: Trường Trung học Phổ thông Phan Văn Hớn (trực thuộc Sở Giáo dục và Đào tạo TP. Hồ Chí Minh).
                    - Địa bàn: Xã Bà Điểm, Huyện Hóc Môn, Thành phố Hồ Chí Minh.
                    - Các bộ phận chuyên trách tiếp nhận công tác tại trường gồm: Ban Giám hiệu (điều hành chung và tiếp công dân); Văn phòng – Bộ phận hành chính một cửa (tiếp nhận giấy xác nhận, hồ sơ chuyển trường tại /dich-vu-cong); Bộ phận Giáo vụ (quản lý học vụ, học bạ, thời khóa biểu, kỳ thi); Bộ phận Giám thị – Công tác học sinh (chuyên cần, nề nếp); Thư viện (/thu-vien-so); Bộ phận Kế toán – Tài vụ; Phòng Y tế học đường và Văn phòng Đoàn Thanh niên. Phụ huynh và cán bộ có thể gửi câu hỏi trực tuyến tại mục Liên hệ (/lien-he).

                    2. Tuyển sinh lớp 10 và Tổ hợp môn học Chương trình GDPT 2018:
                    - Tuyển sinh vào lớp 10 thực hiện theo kế hoạch kỳ thi tuyển sinh lớp 10 công lập hằng năm của Sở GD&ĐT TP. Hồ Chí Minh (chỉ tiêu và điểm chuẩn từng năm là thông lệ theo văn bản Sở — cần thầy cô Ban Tuyển sinh xác nhận theo năm tuyển sinh cụ thể).
                    - Theo Chương trình GDPT 2018 (sửa đổi, bổ sung tại Thông tư 13/2022/TT-BGDĐT), học sinh học các môn học và hoạt động giáo dục bắt buộc (Ngữ văn, Toán, Ngoại ngữ 1, Lịch sử, Giáo dục thể chất, Giáo dục quốc phòng và an ninh, Hoạt động trải nghiệm – hướng nghiệp, Nội dung giáo dục của địa phương) kết hợp lựa chọn 04 môn học lựa chọn và cụm 03 chuyên đề học tập theo nhóm tổ hợp nhà trường mở mỗi năm học.
                    """,
                    "Cổng thông tin Tuyển sinh & Liên hệ THPT Phan Văn Hớn"
            ),
            new RegulationArticleSeed(
                    "hoi-dap-huong-dan-su-dung-he-thong",
                    "TIN_TUC",
                    "Hướng dẫn sử dụng Cổng thông tin, Sổ điểm TT22, Học bạ số và Ngân hàng đề trực tuyến",
                    "Hướng dẫn đăng nhập theo vai trò, phụ huynh xác minh liên kết học sinh, tra cứu điểm/TKB, làm đề ôn tập trực tuyến và nhập/xuất Excel.",
                    """
                    Căn cứ văn bản: Tài liệu hướng dẫn vận hành Hệ thống quản lý học vụ & cổng thông tin Trường THPT Phan Văn Hớn.

                    1. Đăng nhập và bảo mật phân quyền tài khoản:
                    - Bấm nút Đăng nhập (/login) để truy cập Cổng nội bộ (/portal) và Trợ lý AI nội bộ (/portal/tro-ly-ai).
                    - Tài khoản Phụ huynh chỉ tra cứu được điểm số, chuyên cần, thời khóa biểu và sách mượn của con sau khi liên kết Phụ huynh – Học sinh đã được Giáo vụ nhà trường xác minh.

                    2. Tra cứu điểm, Thời khóa biểu, Thư viện và Ngân hàng đề:
                    - Học sinh và Phụ huynh xem các cột điểm bộ môn đã công bố và Thời khóa biểu phiên bản chính thức đã công bố.
                    - Học sinh làm bài ôn tập và kiểm tra trực tuyến tại phân hệ Ngân hàng đề (/portal/ngan-hang-de).
                    - Giáo viên, Giáo vụ và Thủ thư sử dụng chức năng tải biểu mẫu, xem trước và nhập/xuất tệp Excel (.xlsx) cho sổ điểm, bảng tổng kết lớp, thời khóa biểu và danh mục sách giấy.
                    """,
                    "Tài liệu hướng dẫn hệ thống THPT Phan Văn Hớn"
            )
    );

    private final JdbcTemplate jdbc;
    private final DocumentRepository documents;
    private final LibraryService library;
    private final org.springframework.core.env.Environment env;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void ensureDefaultRegulationArticles() {
        if (env != null && java.util.Arrays.asList(env.getActiveProfiles()).contains("test")) {
            return;
        }
        try {
            seedRegulationArticlesIfPossible();
        } catch (Exception ex) {
            log.warn("Could not auto-seed regulation Q&A articles on startup: {}", ex.getMessage());
        }
    }

    @Transactional
    public void seedRegulationArticlesIfPossible() {
        List<Long> authorIds = jdbc.queryForList("""
                SELECT u.id
                FROM users u
                LEFT JOIN user_role_scopes g ON g.user_id = u.id
                WHERE u.status = 'ACTIVE'
                ORDER BY (u.username IN ('cb0043', 'demo_school_staff_0043')) DESC,
                         (g.role_id IN ('hieu_truong', 'principal', 'giao_vu')) DESC,
                         u.id ASC
                LIMIT 1
                """, Long.class);
        if (authorIds.isEmpty()) {
            return;
        }
        long authorId = authorIds.getFirst();
        for (RegulationArticleSeed seed : REGULATION_SEEDS) {
            jdbc.update("""
                    INSERT INTO content_categories (id, name, active)
                    VALUES (?, ?, TRUE)
                    ON CONFLICT (id) DO NOTHING
                    """, seed.categoryId(), seed.categoryId());

            Long postId = jdbc.queryForObject("""
                    INSERT INTO content_posts (
                        author_id, category_id, channel, title, slug, summary, content,
                        status, revision, approved_revision, published_at
                    ) VALUES (?, ?, 'ARTICLE', ?, ?, ?, ?, 'PUBLISHED', 1, 1, TIMESTAMPTZ '2026-09-05 07:30:00+07')
                    ON CONFLICT (slug) DO UPDATE
                    SET title = EXCLUDED.title,
                        summary = EXCLUDED.summary,
                        content = EXCLUDED.content,
                        status = 'PUBLISHED',
                        approved_revision = content_posts.revision,
                        published_at = COALESCE(content_posts.published_at, EXCLUDED.published_at)
                    RETURNING id
                    """, Long.class, authorId, seed.categoryId(), seed.title(), seed.slug(), seed.summary(), seed.content());

            if (postId != null) {
                jdbc.update("""
                        INSERT INTO knowledge_sources (
                            source_type, source_id, revision, title, classification,
                            enabled, approved_by, ingest_status
                        ) VALUES ('CONTENT', ?, 1, ?, 'SCHOOL_KNOWLEDGE', TRUE, ?, 'READY')
                        ON CONFLICT (source_type, source_id, revision) DO UPDATE
                        SET title = EXCLUDED.title,
                            enabled = TRUE,
                            ingest_status = 'READY',
                            ingest_error = NULL
                        """, postId, seed.title(), authorId);
            }
        }
    }

    @Transactional(readOnly = true)
    public List<KnowledgeHit> search(String rawQuestion, UserPrincipal viewer, int limit) {
        String normQ = AiTextUtils.normalizeAscii(rawQuestion);
        Set<String> queryTokens = extractSearchTokens(normQ);
        if (queryTokens.isEmpty()) {
            return List.of();
        }

        List<KnowledgeHit> candidates = new ArrayList<>();
        Set<String> seenSlugsOrKeys = new HashSet<>();

        // 1. Tìm trên bảng bài viết công khai content_posts (kèm liên kết knowledge_sources nếu có)
        String tsQuery = String.join(" | ", queryTokens);
        jdbc.query("""
                SELECT p.id AS post_id,
                       p.revision,
                       p.slug,
                       p.title,
                       p.summary,
                       p.content,
                       ks.id AS ks_id,
                       ts_rank_cd(
                           to_tsvector('simple', coalesce(p.title,'') || ' ' || coalesce(p.summary,'') || ' ' || coalesce(p.content,'')),
                           to_tsquery('simple', ?)
                       ) AS fts_rank
                FROM content_posts p
                LEFT JOIN knowledge_sources ks
                       ON ks.source_type = 'CONTENT' AND ks.source_id = p.id AND ks.revision = p.revision AND ks.enabled = TRUE
                WHERE p.status = 'PUBLISHED'
                  AND p.approved_revision = p.revision
                ORDER BY fts_rank DESC, p.id ASC
                LIMIT 60
                """, (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
            long postId = rs.getLong("post_id");
            int rev = rs.getInt("revision");
            String slug = rs.getString("slug");
            String title = rs.getString("title");
            String summary = rs.getString("summary");
            String content = rs.getString("content");
            Long ksId = rs.getObject("ks_id") == null ? null : rs.getLong("ks_id");
            double ftsRank = rs.getDouble("fts_rank");

            int docScore = scoreDocument(normQ, queryTokens, title, summary, content);
            int score = docScore + (docScore > 0 ? (int) Math.round(ftsRank * 30) : 0);
            if (score >= MIN_DOC_RELEVANCE_SCORE) {
                seenSlugsOrKeys.add("SLUG:" + slug);
                String bestExcerpt = pickBestExcerpt(queryTokens, summary, content);
                String url = ksId != null
                        ? "/api/v1/public/knowledge/" + ksId + "/open"
                        : "/tin-tuc?article=" + postId;
                long sourceId = ksId != null ? ksId : postId;
                candidates.add(new KnowledgeHit(
                        "post-" + postId + "-r" + rev,
                        sourceId, rev, title, url, bestExcerpt, true, score));
            }
        }, tsQuery);

        // 2. Dự phòng bộ Hỏi đáp quy chế chuẩn ngay cả khi CSDL test rỗng chưa có dòng content_posts nào
        long syntheticSeq = 90000L;
        for (RegulationArticleSeed seed : REGULATION_SEEDS) {
            syntheticSeq++;
            if (seenSlugsOrKeys.contains("SLUG:" + seed.slug())) {
                continue;
            }
            int score = scoreDocument(normQ, queryTokens, seed.title(), seed.summary(), seed.content());
            if (score >= MIN_DOC_RELEVANCE_SCORE) {
                String excerpt = pickBestExcerpt(queryTokens, seed.summary(), seed.content());
                String url = seed.slug().contains("thu-vien") ? "/thu-vien-so"
                        : seed.slug().contains("tuyen-sinh") ? "/tuyen-sinh"
                        : "/tin-tuc";
                candidates.add(new KnowledgeHit(
                        "reg-" + seed.slug(),
                        syntheticSeq, 1, seed.title() + " (" + seed.sourceDocRef() + ")",
                        url, excerpt, true, score));
            }
        }

        // 3. Tìm trên văn bản thư viện đã được duyệt đưa vào knowledge_sources (kiểm tra quyền canRead; khách chỉ thấy văn bản PUBLIC)
        jdbc.query("""
                SELECT ks.id AS ks_id, ks.source_id AS doc_id, ks.revision, ks.title
                FROM knowledge_sources ks
                WHERE ks.enabled = TRUE AND ks.source_type = 'DOCUMENT'
                ORDER BY ks.id DESC LIMIT 40
                """, (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
            long ksId = rs.getLong("ks_id");
            long docId = rs.getLong("doc_id");
            int rev = rs.getInt("revision");
            documents.findById(docId).ifPresent(doc -> {
                if (doc.getRevision() == rev && library.canRead(doc, viewer)) {
                    boolean isPubDoc = library.canRead(doc, null);
                    if (viewer == null && !isPubDoc) {
                        return;
                    }
                    String desc = doc.getDescription() == null ? "" : doc.getDescription();
                    int score = scoreDocument(normQ, queryTokens, doc.getTitle(), desc, doc.getCategory());
                    if (score >= MIN_DOC_RELEVANCE_SCORE) {
                        candidates.add(new KnowledgeHit(
                                "doc-" + docId + "-r" + rev,
                                ksId, rev, doc.getTitle(),
                                "/api/v1/public/knowledge/" + ksId + "/open",
                                desc.isBlank() ? ("Văn bản: " + doc.getTitle()) : desc,
                                isPubDoc, score));
                    }
                }
            });
        });

        // 4. Tìm thêm trên tin cổng thông tin công khai (external_news_items không bị ẩn) với ngưỡng chặt hơn
        jdbc.query("""
                SELECT id, title, COALESCE(summary, ''), external_url
                FROM external_news_items
                WHERE hidden = FALSE
                ORDER BY published_at DESC NULLS LAST, id DESC
                LIMIT 60
                """, (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
            long id = rs.getLong(1);
            String title = rs.getString(2);
            String summary = rs.getString(3);
            String extUrl = rs.getString(4);
            int score = scoreDocument(normQ, queryTokens, title, summary, "") - 4;
            if (score >= MIN_NEWS_RELEVANCE_SCORE) {
                candidates.add(new KnowledgeHit(
                        "news-" + id,
                        id, 1, title,
                        extUrl != null && !extUrl.isBlank() ? extUrl : "/tin-tuc",
                        summary.isBlank() ? title : summary,
                        true, score));
            }
        });

        return candidates.stream()
                .sorted(Comparator.comparingInt(KnowledgeHit::score).reversed())
                .limit(limit)
                .toList();
    }

    private static final Set<String> STOP_WORDS = Set.of(
            "la", "gi", "the", "nao", "nhu", "co", "khong", "duoc", "cho", "em", "toi", "minh",
            "hoi", "ve", "cua", "tai", "trong", "va", "hay", "o", "dau", "khi", "bao", "nhieu",
            "can", "phai", "lam", "sao", "neu", "voi", "cac", "nhung", "nhe", "a", "ah", "vay", "con"
    );

    static Set<String> extractSearchTokens(String normAscii) {
        if (normAscii == null || normAscii.isBlank()) {
            return Set.of();
        }
        Set<String> out = new LinkedHashSet<>();
        for (String w : normAscii.split("\\s+")) {
            if ((w.length() >= 2 || (!w.isEmpty() && Character.isDigit(w.charAt(0)))) && !STOP_WORDS.contains(w)) {
                out.add(w);
            }
        }
        return out;
    }

    private static int scoreDocument(String normQ, Set<String> qTokens, String title, String summary, String content) {
        String nTitle = AiTextUtils.normalizeAscii(title);
        String nSum = AiTextUtils.normalizeAscii(summary);
        String nBody = AiTextUtils.normalizeAscii(content);

        int score = 0;
        int matchedTokens = 0;
        for (String tk : qTokens) {
            boolean hit = false;
            if ((" " + nTitle + " ").contains(" " + tk + " ")) {
                score += 10;
                hit = true;
            }
            if ((" " + nSum + " ").contains(" " + tk + " ")) {
                score += 6;
                hit = true;
            }
            if ((" " + nBody + " ").contains(" " + tk + " ")) {
                score += 4;
                hit = true;
            }
            if (hit) {
                matchedTokens++;
            }
        }
        if (matchedTokens == 0) {
            return 0;
        }
        if (qTokens.size() >= 2 && matchedTokens * 2 < qTokens.size()) {
            return 0;
        }
        String[] arr = qTokens.toArray(new String[0]);
        for (int i = 0; i + 1 < arr.length; i++) {
            String bi = arr[i] + " " + arr[i + 1];
            if (nTitle.contains(bi)) score += 14;
            if (nSum.contains(bi)) score += 9;
            if (nBody.contains(bi)) score += 7;
        }
        if (nTitle.contains(normQ)) {
            score += 20;
        }
        return score;
    }

    private static String pickBestExcerpt(Set<String> qTokens, String summary, String content) {
        if (content == null || content.isBlank()) {
            return summary == null ? "" : summary.trim();
        }
        String[] paragraphs = content.trim().split("\\n\\s*\\n");
        List<String> candidateParas = new ArrayList<>();
        List<String> normParas = new ArrayList<>();
        for (String para : paragraphs) {
            String trimmed = para.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("Căn cứ văn bản:")) {
                continue;
            }
            candidateParas.add(trimmed);
            normParas.add(" " + AiTextUtils.normalizeAscii(trimmed) + " ");
        }
        // Tính độ phân biệt (IDF đơn giản) để từ khóa đặc thù ("xuat sac", "si so", "thi bu"...) thắng từ chung ("thong tu", "hoc sinh")
        Map<String, Integer> tokenDf = new HashMap<>();
        for (String tk : qTokens) {
            int df = 0;
            String needle = " " + tk + " ";
            for (String np : normParas) {
                if (np.contains(needle)) {
                    df++;
                }
            }
            tokenDf.put(tk, df);
        }
        String bestPara = null;
        int bestHits = -1;
        String[] tokenArr = qTokens.toArray(new String[0]);
        for (int idx = 0; idx < candidateParas.size(); idx++) {
            String trimmed = candidateParas.get(idx);
            String normP = normParas.get(idx);
            int hits = 0;
            for (String tk : qTokens) {
                if (normP.contains(" " + tk + " ")) {
                    int df = tokenDf.getOrDefault(tk, 1);
                    hits += (df <= 1 ? 8 : (df == 2 ? 4 : 2));
                }
            }
            for (int i = 0; i + 1 < tokenArr.length; i++) {
                String bi = tokenArr[i] + " " + tokenArr[i + 1];
                if (normP.contains(" " + bi + " ")) {
                    if ("dieu".equals(tokenArr[i]) && Character.isDigit(tokenArr[i + 1].charAt(0))) {
                        hits += 25;
                    } else {
                        int minDf = Math.min(tokenDf.getOrDefault(tokenArr[i], 1), tokenDf.getOrDefault(tokenArr[i + 1], 1));
                        hits += (minDf <= 1 ? 14 : 6);
                    }
                }
            }
            if (hits > bestHits) {
                bestHits = hits;
                bestPara = trimmed;
            }
        }
        String sourceLine = Arrays.stream(paragraphs)
                .map(String::trim)
                .filter(p -> p.startsWith("Căn cứ văn bản:"))
                .findFirst().orElse("");
        if (bestPara == null) {
            return summary == null ? content.trim() : summary.trim();
        }
        return sourceLine.isEmpty() ? bestPara : (bestPara + "\n(" + sourceLine + ")");
    }

    public static String formatKnowledgeAnswer(List<KnowledgeHit> hits) {
        KnowledgeHit top = hits.getFirst();
        StringBuilder sb = new StringBuilder();
        sb.append("Theo **").append(top.title()).append("**:\n\n")
                .append(top.excerpt());
        if (hits.size() > 1 && hits.get(1).score() >= top.score() - 12) {
            sb.append("\n\n**Thông tin bổ sung (").append(hits.get(1).title()).append("):**\n")
                    .append(hits.get(1).excerpt());
        }
        return sb.toString();
    }
}
