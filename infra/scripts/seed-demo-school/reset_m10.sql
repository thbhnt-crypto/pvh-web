-- Reclaim only the classes, student accounts and mail owned by the seeded demo campaign.
-- Take locks in publication order so a concurrent finalization cannot repopulate data mid-reset.
DO $lock$
BEGIN
    PERFORM id FROM admission_campaigns WHERE seed_key='M10-2027' FOR UPDATE;
    PERFORM pg_advisory_xact_lock(96125010);
END
$lock$;

CREATE TEMP TABLE m10_reset_campaign ON COMMIT DROP AS
SELECT a.id,a.academic_year_id,a.completed_at FROM admission_campaigns a
JOIN academic_years y ON y.id=a.academic_year_id
WHERE a.seed_key='M10-2027' AND a.demo AND a.intake_year=2027
  AND y.name='DEMO M10 2027–2028' AND NOT y.is_current;

CREATE TEMP TABLE m10_reset_classes ON COMMIT DROP AS
SELECT c.id,p.campaign_id,c.name,c.homeroom_teacher_id FROM admission_placement_classes p
JOIN m10_reset_campaign a ON a.id=p.campaign_id
JOIN classes c ON c.id=p.published_class_id AND c.academic_year_id=a.academic_year_id AND c.grade_level=10
WHERE c.name=p.class_name;

CREATE TEMP TABLE m10_reset_students ON COMMIT DROP AS
SELECT u.id,u.username,a.guardian_email,a.class_name,r.completed_at,a.lookup_queued_at
FROM admission_applications a JOIN m10_reset_campaign r ON r.id=a.campaign_id
JOIN users u ON u.id=a.student_id
JOIN students s ON s.id=u.id AND s.enrollment_year=2027
WHERE u.code='M10D2027'||lpad(a.id::text,greatest(12,length(a.id::text)),'0')
  AND s.student_code=u.code;

-- Data from M10 releases before V902 lack a delivery reference.
-- Recover only exact subjects and synthetic recipients tied to the campaign's send window.
DELETE FROM mail_deliveries m USING admission_demo_deliveries d,m10_reset_campaign a
WHERE d.campaign_id=a.id AND d.delivery_id=m.id;

DELETE FROM mail_deliveries m USING m10_reset_students s
WHERE m.recipient=s.guardian_email AND m.recipient LIKE '%.test'
  AND m.subject='Tiếp nhận học sinh lớp 10 — lớp '||s.class_name
  AND m.created_at BETWEEN s.completed_at AND s.completed_at+interval '30 minutes';

DELETE FROM mail_deliveries m USING admission_applications p,m10_reset_campaign a
WHERE p.campaign_id=a.id AND m.recipient=p.guardian_email AND m.recipient LIKE '%.test'
  AND m.subject='Mã xác nhận nhập học lớp 10'
  AND m.created_at BETWEEN p.lookup_queued_at-interval '1 second' AND p.lookup_queued_at+interval '30 minutes';

DELETE FROM mail_deliveries m USING m10_reset_classes c,m10_reset_campaign a,users u
WHERE c.campaign_id=a.id AND u.id=c.homeroom_teacher_id AND m.recipient=u.email AND m.recipient LIKE '%.test'
  AND m.subject='Danh sách lớp '||c.name||' đã công bố'
  AND m.created_at BETWEEN a.completed_at AND a.completed_at+interval '30 minutes';

DO $guard$
BEGIN
    IF EXISTS (SELECT FROM admission_campaigns c WHERE c.seed_key='M10-2027' AND c.status='COMPLETED'
               AND NOT EXISTS(SELECT FROM m10_reset_campaign owned WHERE owned.id=c.id))
        OR EXISTS (SELECT FROM enrollments e JOIN m10_reset_classes c ON c.id=e.class_id
                   WHERE NOT EXISTS(SELECT FROM m10_reset_students s WHERE s.id=e.student_id))
        OR EXISTS (SELECT FROM enrollments e JOIN m10_reset_students s ON s.id=e.student_id
                   WHERE NOT EXISTS(SELECT FROM m10_reset_classes c WHERE c.id=e.class_id))
        OR EXISTS (SELECT FROM admission_applications p JOIN m10_reset_campaign c ON c.id=p.campaign_id
                   WHERE p.student_id IS NOT NULL AND NOT EXISTS(SELECT FROM m10_reset_students s WHERE s.id=p.student_id))
        OR EXISTS (SELECT FROM admission_placement_classes p JOIN m10_reset_campaign c ON c.id=p.campaign_id
                   WHERE p.published_class_id IS NOT NULL AND NOT EXISTS(SELECT FROM m10_reset_classes s WHERE s.id=p.published_class_id)) THEN
        RAISE EXCEPTION 'Phát hiện liên kết chéo với dữ liệu ngoài đợt demo M10' USING ERRCODE='P2511';
    END IF;
END
$guard$;

DELETE FROM admission_campaigns WHERE seed_key IN ('M10-2026','M10-2027');

WITH removed AS (
    DELETE FROM user_role_scopes g USING m10_reset_classes c
    WHERE g.scope_type='CLASS' AND g.scope_id=c.id::text
    RETURNING g.user_id
)
UPDATE users SET security_version=security_version+1 WHERE id IN (SELECT user_id FROM removed);

DELETE FROM spring_session WHERE principal_name IN (SELECT username FROM m10_reset_students);
DELETE FROM notifications WHERE recipient_id IN (SELECT id FROM m10_reset_students);
DELETE FROM users WHERE id IN (SELECT id FROM m10_reset_students);
DELETE FROM classes WHERE id IN (SELECT id FROM m10_reset_classes);
DELETE FROM year_rollover_runs WHERE seed_key IN ('M10-2024-2025','M10-2025-2026');
DELETE FROM admission_public_news WHERE seed_key='M10-PUBLIC';
