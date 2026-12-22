-- Allow classes to operate in full-day 2-session mode (BOTH: Mon-Thu Morning+Afternoon, Fri Morning)
-- alongside single-session MORNING and AFTERNOON modes.

ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_session_check;
ALTER TABLE classes ADD CONSTRAINT classes_session_check
    CHECK (session IN ('MORNING', 'AFTERNOON', 'BOTH'));

-- Switch classes of the current academic year to full-day mode (Mon-Thu full day, Fri morning).
UPDATE classes
SET session = 'BOTH',
    updated_at = CURRENT_TIMESTAMP
WHERE academic_year_id IN (SELECT id FROM academic_years WHERE is_current = TRUE)
  AND session IN ('MORNING', 'AFTERNOON');
