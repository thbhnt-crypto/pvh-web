-- Runs before the base reset so references never point to students/classes being recreated.
-- A used demo cohort has real academic dependencies within the demo DB and is retained.
DO $reset_guard$
BEGIN
    IF EXISTS (SELECT FROM admission_campaigns WHERE seed_key='M10-2027' AND status='COMPLETED') THEN
        RAISE EXCEPTION 'Đợt mô phỏng đã công bố và có dữ liệu học vụ' USING ERRCODE='P2511';
    END IF;
END
$reset_guard$;

DELETE FROM admission_campaigns
WHERE seed_key IN ('M10-2026','M10-2027')
  AND (seed_key='M10-2026' OR status<>'COMPLETED');
DELETE FROM year_rollover_runs WHERE seed_key IN ('M10-2024-2025','M10-2025-2026');
DELETE FROM admission_public_news WHERE seed_key='M10-PUBLIC';
