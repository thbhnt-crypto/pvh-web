DELETE FROM sdo_reporting_periods WHERE seed_key LIKE 'M12B-%';
DELETE FROM school_club_attendance WHERE meeting_id IN (SELECT m.id FROM school_club_meetings m JOIN school_clubs c ON c.id=m.club_id WHERE c.seed_key LIKE 'M12B-%');
DELETE FROM school_club_meetings WHERE club_id IN (SELECT id FROM school_clubs WHERE seed_key LIKE 'M12B-%');
DELETE FROM school_club_memberships WHERE club_id IN (SELECT id FROM school_clubs WHERE seed_key LIKE 'M12B-%');
DELETE FROM school_clubs WHERE seed_key LIKE 'M12B-%';
DELETE FROM counseling_records WHERE appointment_id IN (SELECT id FROM counseling_appointments WHERE seed_key LIKE 'M12B-%');
DELETE FROM counseling_appointments WHERE seed_key LIKE 'M12B-%';
DELETE FROM staff_training_entries WHERE seed_key LIKE 'M12B-%';
DELETE FROM staff_evaluations WHERE seed_key LIKE 'M12B-%';
