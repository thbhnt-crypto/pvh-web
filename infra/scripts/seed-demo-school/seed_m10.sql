-- Requires the base synthetic school stage tables from seed.sql, within its existing transaction.
CREATE TEMP TABLE m10_roster ON COMMIT DROP AS
SELECT s.id AS student_id,s.date_of_birth,s.gender,s.ethnicity,u.full_name,u.username,c.id AS class_id,c.name AS class_name,
       c.homeroom_teacher_id,sc.code,s.identity_number,
       row_number() OVER (ORDER BY c.name,u.username)::int AS n
FROM ds_year_map ym JOIN classes c ON c.academic_year_id=ym.id AND c.grade_level=10
JOIN ds_classes dc ON dc.year=ym.y AND dc.name=c.name
JOIN enrollments e ON e.class_id=c.id AND e.status='STUDYING'
JOIN students s ON s.id=e.student_id JOIN users u ON u.id=s.id
JOIN ds_students ds ON ds.username=u.username
JOIN subject_combinations sc ON sc.id=c.combination_id
WHERE ym.y=2026;

DO $guard$
BEGIN
    IF (SELECT count(*) FROM m10_roster)<>168
        OR (SELECT count(DISTINCT class_id) FROM m10_roster)<>4
        OR EXISTS (SELECT FROM m10_roster GROUP BY class_id HAVING count(*)<>42) THEN
        RAISE EXCEPTION 'M10 cần đúng 168 học sinh lớp 10 mô phỏng' USING ERRCODE='P2510';
    END IF;
END
$guard$;

INSERT INTO admission_campaigns(academic_year_id,intake_year,quota,planned_classes,enrollment_deadline,
    choice_deadline,demo,status,placement_version,created_at,completed_at,seed_key)
SELECT id,2026,168,4,'2026-07-09','2026-07-25',true,'COMPLETED',1,
    '2026-06-01T08:00:00+07','2026-08-17T08:00:00+07','M10-2026'
FROM ds_year_map WHERE y=2026
ON CONFLICT(seed_key) DO NOTHING;

INSERT INTO admission_offers(campaign_id,combination_code,quota,specialization_codes)
SELECT DISTINCT a.id,r.code,42,ARRAY[]::text[] FROM m10_roster r
CROSS JOIN admission_campaigns a WHERE a.seed_key='M10-2026'
ON CONFLICT DO NOTHING;

INSERT INTO admission_placement_classes(campaign_id,class_name,combination_code,teacher_id,published_class_id)
SELECT DISTINCT a.id,r.class_name,r.code,r.homeroom_teacher_id,r.class_id
FROM m10_roster r CROSS JOIN admission_campaigns a WHERE a.seed_key='M10-2026'
ON CONFLICT DO NOTHING;

WITH candidates AS (
    SELECT n,student_id,full_name,date_of_birth,gender,ethnicity,class_name,code,identity_number
    FROM m10_roster
    UNION ALL
    SELECT n,NULL,'Học sinh mô phỏng rút hồ sơ '||n,make_date(2011,1+n%12,1+n%28),
        CASE WHEN n%2=0 THEN 'FEMALE' ELSE 'MALE' END,'Kinh',NULL,NULL,NULL
    FROM generate_series(169,185) n
)
INSERT INTO admission_applications(campaign_id,application_code,exam_number,full_name,birth_date,gender,ethnicity,
    middle_school,math_score,literature_score,language_score,total_score,winning_preference,guardian_email,identity_number,
    status,confirmed_at,reason,transcript,birth_certificate,graduation_certificate,photo,
    first_choice,assigned_combination,class_name,student_id)
SELECT a.id,'DEMO26-'||lpad(p.n::text,4,'0'),'26'||lpad(p.n::text,4,'0'),p.full_name,p.date_of_birth,p.gender,p.ethnicity,
    'THCS Mô phỏng '||(1+p.n%8),v.math,v.lit,v.lang,v.math+v.lit+v.lang,1+p.n%3,
    'ph-m10-2026-'||p.n||'@example.test',p.identity_number,
    CASE WHEN p.student_id IS NOT NULL THEN 'DA_NHAP_HOC' ELSE 'KHONG_NHAP_HOC' END,
    CASE WHEN p.student_id IS NOT NULL THEN timestamptz '2026-07-07T08:00:00+07' END,
    CASE WHEN p.student_id IS NULL THEN CASE WHEN p.n%2=0 THEN 'Quá hạn chưa xác nhận' ELSE 'Rút hồ sơ mô phỏng' END END,
    p.student_id IS NOT NULL,p.student_id IS NOT NULL,p.student_id IS NOT NULL,p.student_id IS NOT NULL,
    p.code,p.code,p.class_name,p.student_id
FROM candidates p CROSS JOIN admission_campaigns a
CROSS JOIN LATERAL (SELECT (59+p.n%39)/10.0 AS math,(60+(p.n*3)%38)/10.0 AS lit,(62+(p.n*7)%35)/10.0 AS lang) v
WHERE a.seed_key='M10-2026'
ORDER BY p.n
ON CONFLICT(campaign_id,application_code) DO NOTHING;

INSERT INTO admission_sync_logs(campaign_id,source,status,inserted,duplicates,message,created_at)
SELECT a.id,'FILE','SUCCESS',185,0,'Nhập danh sách mô phỏng 2026–2027','2026-07-01T08:00:00+07'
FROM admission_campaigns a WHERE a.seed_key='M10-2026'
  AND NOT EXISTS(SELECT FROM admission_sync_logs l WHERE l.campaign_id=a.id);

-- Separate inactive year for rehearsing all six admission steps, even while rollover is blocked.
INSERT INTO academic_years(name,start_date,end_date,is_current)
VALUES ('DEMO M10 2027–2028','2027-09-05','2028-05-31',false) ON CONFLICT(name) DO NOTHING;

INSERT INTO terms(academic_year_id,name,term_number,start_date,end_date,is_current)
SELECT y.id,t.name,t.n,t.start_date,t.end_date,false FROM academic_years y
CROSS JOIN (VALUES ('HK1 mô phỏng',1,date '2027-09-05',date '2028-01-15'),
                   ('HK2 mô phỏng',2,date '2028-01-16',date '2028-05-31')) t(name,n,start_date,end_date)
WHERE y.name='DEMO M10 2027–2028' ON CONFLICT(academic_year_id,term_number) DO NOTHING;

INSERT INTO admission_campaigns(academic_year_id,intake_year,quota,planned_classes,enrollment_deadline,
    choice_deadline,demo,created_at,seed_key)
SELECT id,2027,180,4,'2027-07-15','2027-07-31',true,'2026-11-28T08:00:00+07','M10-2027'
FROM academic_years WHERE name='DEMO M10 2027–2028' AND NOT is_current
ON CONFLICT(seed_key) DO NOTHING;

INSERT INTO subject_combinations(code,name,academic_year_id)
SELECT c.code,c.name,target.id FROM ds_year_map ym
JOIN subject_combinations c ON c.academic_year_id=ym.id AND c.code LIKE 'DS-%'
CROSS JOIN academic_years target WHERE ym.y=2026 AND target.name='DEMO M10 2027–2028' AND NOT target.is_current
ON CONFLICT(academic_year_id,code) DO NOTHING;

INSERT INTO subject_combination_items(combination_id,subject_id)
SELECT t.id,item.subject_id FROM ds_combo_map s JOIN subject_combination_items item ON item.combination_id=s.id
JOIN subject_combinations t ON t.code=s.code JOIN academic_years target ON target.id=t.academic_year_id
WHERE s.y=2026 AND target.name='DEMO M10 2027–2028' AND NOT target.is_current
ON CONFLICT DO NOTHING;

INSERT INTO subject_combination_study_topics(combination_id,subject_id,ordinal)
SELECT t.id,item.subject_id,item.ordinal FROM ds_combo_map s JOIN subject_combination_study_topics item ON item.combination_id=s.id
JOIN subject_combinations t ON t.code=s.code JOIN academic_years target ON target.id=t.academic_year_id
WHERE s.y=2026 AND target.name='DEMO M10 2027–2028' AND NOT target.is_current
ON CONFLICT DO NOTHING;

INSERT INTO admission_offers(campaign_id,combination_code,quota,specialization_codes)
SELECT a.id,c.code,45,coalesce(array_agg(st.subject_id::text ORDER BY st.ordinal)
    FILTER(WHERE st.subject_id IS NOT NULL),ARRAY[]::text[])
FROM admission_campaigns a JOIN subject_combinations c ON c.academic_year_id=a.academic_year_id AND c.code LIKE 'DS-%'
LEFT JOIN subject_combination_study_topics st ON st.combination_id=c.id WHERE a.seed_key='M10-2027'
GROUP BY a.id,c.code ON CONFLICT DO NOTHING;

INSERT INTO year_rollover_runs(source_year_id,target_year_id,target_year_name,status,promoted,
    retained,graduated,assignment_count,confirmed_at,seed_key)
SELECT src.id,dst.id,y.name,'CONFIRMED',
    count(*) FILTER (WHERE ct.grade_level=cs.grade_level+1),
    count(*) FILTER (WHERE ct.grade_level=cs.grade_level),
    count(*) FILTER (WHERE cs.grade_level=12 AND e.status='GRADUATED'),
    (SELECT count(*) FROM teaching_assignments a JOIN classes c ON c.id=a.class_id
     WHERE a.academic_year_id=dst.id AND c.room_number LIKE 'DS-R%'),
    make_timestamptz(dst.y,8,20,8,0,0,'Asia/Ho_Chi_Minh'),'M10-'||src.y||'-'||dst.y
FROM ds_year_map src JOIN ds_year_map dst ON dst.y=src.y+1
JOIN academic_years y ON y.id=dst.id
JOIN enrollments e ON e.academic_year_id=src.id JOIN classes cs ON cs.id=e.class_id AND cs.room_number LIKE 'DS-R%'
LEFT JOIN enrollments next ON next.student_id=e.student_id AND next.academic_year_id=dst.id
LEFT JOIN classes ct ON ct.id=next.class_id
GROUP BY src.id,src.y,dst.id,dst.y,y.name ON CONFLICT(seed_key) DO NOTHING;

INSERT INTO admission_public_news(type,year,title,summary,source_name,source_url,published_at,fetched_at,seed_key)
VALUES
 ('ANNOUNCEMENT',2026,'Thông báo điểm trúng tuyển lớp 10 và thủ tục nhập học',
  'Thông báo công khai và hướng dẫn chuẩn bị hồ sơ nhập học.','THPT Hiệp Bình',
  'https://thpthiepbinh.hcm.edu.vn/thong-bao/thong-bao-diem-trung-tuyen-vao-lop-10-cac-truong-thpt-nam-hoc-2026-2027/ctfull/38221/569045',
  '2026-06-30T00:00:00+07','2026-11-28T08:00:00+07','M10-PUBLIC'),
 ('SCHEDULE',2026,'Lịch phúc khảo và công bố điểm chuẩn tuyển sinh lớp 10',
  'Thông báo thời điểm nộp hồ sơ và xác nhận trực tuyến của Sở.','Sở GD&ĐT TP.HCM',
  'https://f1.hcm.edu.vn/data/doc/2026/quanlychatluong/1038thongbaophuckhao_226202620.pdf',
  '2026-06-19T00:00:00+07','2026-11-28T08:00:00+07','M10-PUBLIC'),
 ('QUOTA',2026,'Chỉ tiêu lớp 10 năm học 2026–2027 theo trường',
  'Phụ lục công khai chỉ tiêu đầu cấp trên địa bàn TP.HCM.','Sở GD&ĐT TP.HCM',
  'https://f1.hcm.edu.vn/data/doc/2026/kehoachtaichinh/2026_6/11/1883phu-luc-kem-theo-quyet-dinhfinal_116202616.pdf',
  '2026-06-11T00:00:00+07','2026-11-28T08:00:00+07','M10-PUBLIC'),
 ('CUTOFF',2024,'Điểm chuẩn lớp 10 thường TP.HCM 2024–2025',
  'Công bố điểm chuẩn lớp 10 thường theo trường.','Công bố của Sở · TH-THCS Phan Công Hớn',
  'https://thcsphanconghon.hcm.edu.vn/tuyen-sinh-lop-10/diem-chuan-trung-tuyen-vao-lop-10-thuong-cac-truong-thpt-nam-hoc-2024-2025/ctfull/103173/661290',
  NULL,'2026-11-28T08:00:00+07','M10-PUBLIC'),
 ('CUTOFF',2025,'Điểm chuẩn lớp 10 THPT TP.HCM 2025–2026',
  'Bảng công bố điểm trúng tuyển theo trường và nguyện vọng.','Công bố của Sở · THPT Phước Kiển',
  'https://filethpt.hcm.edu.vn/data/doc/2025/thptphuockien/2025_7/29/diemchuan2025_297202516.pdf',
  NULL,'2026-11-28T08:00:00+07','M10-PUBLIC'),
 ('CUTOFF',2026,'Điểm chuẩn lớp 10 THPT công lập TP.HCM 2026–2027',
  'Công bố điểm trúng tuyển theo trường và nguyện vọng.','Công bố của Sở · THCS Trần Quang Khải',
  'https://thcstranquangkhaitanphu.hcm.edu.vn/dieu-kien-dam-bao-chat-luong-giao-duc/diem-chuan-tuyen-sinh-lop-10-thpt-cong-lap-tphcm-nam-hoc-20262027/vbctmb/104512/753556',
  '2026-06-30T00:00:00+07','2026-11-28T08:00:00+07','M10-PUBLIC')
ON CONFLICT(source_url,type,year) DO NOTHING;
