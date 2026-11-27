-- Only clear rows owned by the staged synthetic identities/classes. Keep departments, years and terms
-- because those reference shared academic catalog entries.
CREATE TEMP TABLE ds_old_users ON COMMIT DROP AS
SELECT u.id FROM users u JOIN ds_people p USING(username) WHERE u.code='DS-'||p.username;
CREATE TEMP TABLE ds_old_classes ON COMMIT DROP AS
SELECT c.id FROM classes c JOIN ds_year_map y ON y.id=c.academic_year_id
JOIN ds_classes p ON p.year=y.y AND p.name=c.name WHERE c.room_number='DS-R'||lpad(p.number::text,2,'0');

DO $reset_guard$
BEGIN
    IF EXISTS (
        SELECT FROM enrollments e WHERE (e.class_id IN (SELECT id FROM ds_old_classes))
            <> (e.student_id IN (SELECT id FROM ds_old_users))
    ) OR EXISTS (
        SELECT FROM teaching_assignments a WHERE (a.class_id IN (SELECT id FROM ds_old_classes))
            <> (a.teacher_id IN (SELECT id FROM ds_old_users))
    ) OR EXISTS (
        SELECT FROM guardian_student_links l JOIN guardians g ON g.id=l.guardian_id
        WHERE (g.user_id IN (SELECT id FROM ds_old_users)) <> (l.student_id IN (SELECT id FROM ds_old_users))
    ) THEN
        RAISE EXCEPTION 'Bộ demo-school có liên kết sang dữ liệu khác' USING ERRCODE='P2504';
    END IF;
END
$reset_guard$;

DELETE FROM classes WHERE id IN (SELECT id FROM ds_old_classes);
DELETE FROM users WHERE id IN (SELECT id FROM ds_old_users);
