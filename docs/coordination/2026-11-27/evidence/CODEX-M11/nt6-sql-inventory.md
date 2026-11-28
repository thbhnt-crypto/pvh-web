# NT-6 · Kiểm thử SQL cho tuyển sinh, kết chuyển, kiểm tra lại và tốt nghiệp

Tài liệu chuẩn bị cho phần B của NT-6. Các ca dưới đây chưa chạy. Kết quả chỉ có giá trị với bản tích hợp cuối sau khi M12 gọn được gộp và nạp đủ dữ liệu. Phần C vẫn cần đối chiếu độc lập của Claude.

## Chọn cơ sở dữ liệu và bản ghi thử

Dùng PostgreSQL riêng với cơ sở dữ liệu **thptphanvanhon_codex_test** nếu Codex được giao chạy. Khi kiểm tải và thu log truy vấn chậm, ưu tiên instance PostgreSQL riêng vì bản chính dùng cùng máy chủ. Ghi lại commit, danh sách Flyway, phiên bản PostgreSQL, múi giờ, tổng số bản ghi và nguồn dữ liệu. Kết nối bằng cấu hình cục bộ đã cấp, tránh đưa bí mật lên dòng lệnh hoặc vào tệp minh chứng. Mỗi lô SQL dưới đây bắt đầu bằng một kiểm tra tên DB và giao dịch chỉ đọc. Không dùng EXPLAIN ANALYZE cho câu ghi, thủ tục reset hoặc câu có FOR UPDATE trong lô này.

~~~sql
\set ON_ERROR_STOP on
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';
DO $check$
BEGIN
  IF current_database() <> 'thptphanvanhon_codex_test' THEN
    RAISE EXCEPTION 'NT-6 SQL binds only to the dedicated Codex test database';
  END IF;
END
$check$;
SELECT id AS admission_id FROM admission_campaigns WHERE seed_key='M10-2026' AND demo \gset
SELECT id AS source_year FROM academic_years WHERE is_current \gset
SELECT k.academic_year_id AS retest_year,k.student_id AS retest_student,k.class_id AS retest_class
FROM retest_cases k JOIN academic_years a ON a.id=k.academic_year_id
WHERE k.seed_key='M11-RETEST'
  AND EXISTS (SELECT FROM retest_subjects s
      WHERE (s.academic_year_id,s.student_id)=(k.academic_year_id,k.student_id) AND s.starts_at IS NOT NULL)
ORDER BY a.start_date DESC,k.student_id LIMIT 1 \gset
SELECT id AS grad_exam,academic_year_id AS grad_year FROM graduation_exams
WHERE seed_key='M11-GRAD-2026' AND demo \gset
SELECT c.student_id AS grad_student,c.class_id AS grad_class
FROM graduation_candidates c
WHERE c.exam_id=:grad_exam AND c.status='DECIDED' AND EXISTS (
  SELECT FROM retest_cases r
  WHERE (r.academic_year_id,r.student_id)=(c.academic_year_id,c.student_id) AND r.seed_key='M11-RETEST'
)
ORDER BY c.student_id LIMIT 1 \gset
SELECT start_date AS grad_year_start FROM academic_years WHERE id=:grad_year \gset
~~~

Các lệnh gset giữ ID trong phiên psql. Nếu thiếu bản ghi, kiểm tra seed thay vì gán ID tùy ý. Dùng thêm đợt M10-2027 trong DB riêng để đo ca trúng mã sau khi nhập hồ sơ giả lập. Dùng chuỗi băm giả cho ca trượt. Không ghi mã tra cứu hoặc băm thật trong output. Tách kết quả bám dữ liệu demo nhỏ và kết quả ở bảng lớn sau seed đầy đủ.

## Truy vấn cần đo

Đối với truy vấn phức hợp, lấy **nguyên SQL** trong hàm ở commit nghiệm thu và thay từng dấu hỏi bằng tham số PostgreSQL theo thứ tự dưới đây. Cả dạng bộ lọc NULL và có giá trị đều cần chạy trên query dùng bộ lọc tùy chọn. Ghi SQL đã bind bằng placeholder để AGY-BE chạy lại.

| Ca | Chủ sở hữu truy vấn | Tham số và điểm phải ghi |
|---|---|---|
| TS-SQL-01 | AdmissionController.perform → admission_applications | varchar băm giả/fixture thử. Unique index trên lookup_hash, 0–1 hàng. Tách đo bộ giới hạn qua public_rate_limits nếu p95 API cao. |
| TS-SQL-02 | AdmissionStore.applications, AdmissionStore.offers, AdmissionStore.logs | bigint admission_id. 185 hồ sơ, tổng theo tổ hợp và nhật ký riêng. Đo lần lượt ba bộ lọc theo campaign_id. Phân biệt số hàng đọc và số hàng trả về. |
| KC-SQL-01 | RolloverStore.pupils, unlockedGradebooks, fingerprint | bigint source_year. unlockedGradebooks dùng cùng năm cho hai bind; fingerprint có bigint năm và boolean gồm sổ điểm. Giữ đúng thứ tự revision DESC LIMIT 1 và gradebooks theo term/year. Kiểm tra chi phí gom JSON riêng với chi phí đọc học sinh. |
| KTL-SQL-01 | RetestStore.cases, schedule, revisions | cases gồm năm, lớp lặp hai lần, trạng thái lặp hai lần. schedule gồm năm và lớp lặp hai lần. revisions gồm năm, học sinh. Đo lọc lớp/trạng thái, thứ tự lịch và đọc bản mới nhất. Có thể so thêm hai dạng generic/custom plan nếu JDBC tải thực tế cao. |
| TN-SQL-01 | GraduationStore.candidates, GraduationStore.taught, GraduationStore.academics | candidates gồm exam, lớp lặp hai lần, trạng thái lặp hai lần. taught gồm năm, học sinh, lớp. academics gồm học sinh, ngày bắt đầu năm, năm thi, sau đó exam/học sinh cho graduation_archive_years. Đo một hồ sơ có revision hè và một hồ sơ thường. |
| TN-SQL-02 | GraduationService.candidates, GraduationService.export | HTTP đo cả một lớp và khối 12 đủ 168 hồ sơ. Ngoài p95, đếm số SQL trong một request vì mỗi DTO có truy vấn lịch sử và môn học. EXPLAIN một truy vấn đơn lẻ chưa chứng minh ngưỡng 2 giây cho cả trang. |

Ví dụ psql trực tiếp cho các truy vấn gọn và ca có tham số.

~~~sql
PREPARE nt6_lookup(varchar) AS
SELECT campaign_id,id FROM admission_applications WHERE lookup_hash=$1;
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) EXECUTE nt6_lookup(repeat('0',64));

PREPARE nt6_intake(bigint) AS
SELECT * FROM admission_applications WHERE campaign_id=$1 ORDER BY application_code;
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) EXECUTE nt6_intake(:admission_id);

PREPARE nt6_revisions(bigint,bigint) AS
SELECT * FROM retest_revisions WHERE academic_year_id=$1 AND student_id=$2 ORDER BY revision DESC;
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) EXECUTE nt6_revisions(:retest_year,:retest_student);
~~~

Lưu thời gian thực thi, số hàng, số vòng lặp, buffers hit/read, plan node, điều kiện trên index và tổng thời gian request. NT-6 đặt mục tiêu **< 200 ms/truy vấn và < 2 giây/trang**, không quét toàn bảng lớn khi bộ lọc có tính chọn lọc. Ghi rõ nếu PostgreSQL chọn Seq Scan hợp lý với bảng demo nhỏ. Lặp để xem biến động và ghi rõ warm/cold cache. Soạn đề xuất index theo plan và tải chứ không sửa schema trong bước đọc này.

## SQL phát hiện sai liên kết

Dưới đây là lớp kiểm độc lập với dữ liệu đọc của API. Ba truy vấn phải trả số sai lệch **0** sau seed. Tên cột cùng các mã trạng thái lấy từ migration M10/M11.

~~~sql
PREPARE nt6_admission_orphans(bigint) AS
SELECT count(*) AS mismatches
FROM admission_applications a JOIN admission_campaigns g ON g.id=a.campaign_id
WHERE g.id=$1 AND g.status='COMPLETED' AND a.status='DA_NHAP_HOC'
  AND NOT EXISTS (
    SELECT
    FROM admission_placement_classes p
    JOIN enrollments e ON e.class_id=p.published_class_id AND e.student_id=a.student_id
      AND e.academic_year_id=g.academic_year_id AND e.status='STUDYING'
    JOIN student_subject_choices sc ON (sc.academic_year_id,sc.student_id)=(e.academic_year_id,e.student_id)
    JOIN subject_combinations combo ON combo.id=sc.combination_id
    WHERE (p.campaign_id,p.class_name)=(a.campaign_id,a.class_name)
      AND combo.code=a.assigned_combination AND p.combination_code=a.assigned_combination
  );
EXECUTE nt6_admission_orphans(:admission_id);

PREPARE nt6_retest_orphans(bigint) AS
SELECT count(*) AS mismatches
FROM retest_cases k
WHERE k.academic_year_id=$1 AND k.status='FINALIZED'
  AND NOT EXISTS (
    SELECT FROM retest_revisions r JOIN transcript_signoffs s
      USING (student_id,academic_year_id,revision)
    WHERE (r.academic_year_id,r.student_id)=(k.academic_year_id,k.student_id)
      AND jsonb_typeof(r.before_snapshot->'annual')='object'
      AND jsonb_typeof(r.after_snapshot->'annual')='object'
      AND jsonb_typeof(r.after_snapshot->'subjects')='array'
      AND r.after_snapshot->'annual'->>'promotion_status'=r.outcome
  );
EXECUTE nt6_retest_orphans(:retest_year);

PREPARE nt6_graduation_orphans(bigint) AS
SELECT count(*) AS mismatches
FROM graduation_candidates c
WHERE c.exam_id=$1 AND (
  NOT EXISTS (
    SELECT FROM enrollments e JOIN classes k ON k.id=e.class_id
    WHERE (e.academic_year_id,e.student_id,e.class_id)=(c.academic_year_id,c.student_id,c.class_id)
      AND k.grade_level=12 AND e.status IN ('STUDYING','GRADUATED')
  )
  OR (c.status='DECIDED' AND NOT EXISTS (
    SELECT FROM year_rollover_graduations d WHERE (d.academic_year_id,d.student_id)=(c.academic_year_id,c.student_id)
      AND d.decision_reference=c.decision_reference AND d.graduated IS NOT DISTINCT FROM c.recommended_graduated
  ))
);
EXECUTE nt6_graduation_orphans(:grad_exam);
ROLLBACK;
~~~

Bổ sung kiểm tra cao nhất 45 HS/lớp, chênh sĩ số ≤2, đúng tổ hợp, mã hồ sơ/SBD không trùng. Với phần kết chuyển, dùng ca tích hợp kiểm thiếu quyết định lớp 12, năm đóng chỉ đọc và từ chối hoàn tác khi mục tiêu đã đổi. Kiểm cả hai trạng thái có xác nhận và không đủ điều kiện tốt nghiệp. Đối chiếu hash gồm dữ liệu năm, học kỳ, lớp và ghi danh, không lấy số hàng làm đại diện cho toàn bộ hash.

## Nối vào bằng chứng NT-6

- Flyway chạy từ DB trống đến bản cuối và diễn tập nâng cấp trên bản sao V35. Đối chiếu số hàng và hash ở các bảng cũ theo schema trước/sau.
- Chạy verify-demo-school.sql, verify_m10.sql, verify_m11.sql cùng các verifier của M8, M9, M12 sau hai lần reset/seed. M10 185 đơn gồm 168 nhập học và 17 không nhập học, M11 có 24 hồ sơ kiểm tra lại trên hai năm, 2–3 ca rèn luyện và 168 thí sinh mỗi kỳ. Dùng số đếm kiểm tra fixture, dùng SHA-256 của verifier để so nội dung.
- Kiểm tải 50 người và E2E với ngưỡng ghi truy vấn chậm 500 ms trên instance được giao. Ghi số lỗi PostgreSQL/backend, deadlock và truy vấn chậm bất ngờ. Cấu hình cục bộ của phiên test không được áp cho tiến trình phục vụ bản chính.
- Lặp quy trình sao lưu và khôi phục sang DB khác, kiểm cùng số dòng và SHA. Kết quả lưu dưới thư mục bằng chứng NT-6 sau khi Claude giao phần việc. Kết quả M10/M11 hiện có chỉ chứng minh phạm vi các module tương ứng.
