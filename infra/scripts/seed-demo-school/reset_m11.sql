-- Delete only M11-owned examples, before the base school reset removes their references.
DELETE FROM year_rollover_graduations WHERE seed_key='M11-GRAD-2026';
DELETE FROM graduation_exams WHERE seed_key IN ('M11-GRAD-2026','M11-GRAD-2027');
DELETE FROM retest_cases WHERE seed_key IN ('M11-RETEST','M11-TRAINING');
