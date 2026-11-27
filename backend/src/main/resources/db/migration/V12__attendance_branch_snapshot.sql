ALTER TABLE youth_activity_attendance ADD COLUMN branch_id BIGINT REFERENCES youth_branches(id);
UPDATE youth_activity_attendance a SET branch_id=m.branch_id FROM youth_members m WHERE m.id=a.member_id;
ALTER TABLE youth_activity_attendance ALTER COLUMN branch_id SET NOT NULL;
