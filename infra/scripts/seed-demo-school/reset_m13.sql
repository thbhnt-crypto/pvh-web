-- M13 cleanup (runs BEFORE reset_m12a.sql .. reset.sql).
-- Restores legacy demo_school_* usernames for base users so existing reset/seed guards run untouched,
-- and removes M13-extra parent accounts, pending-link parents, aliases, activation tokens & OTPs.

DELETE FROM parent_registration_otps WHERE phone LIKE '09000%';

DELETE FROM account_activation_tokens
WHERE user_id IN (
    SELECT id FROM users WHERE code LIKE 'DS-demo_school_%'
);

DELETE FROM user_login_aliases
WHERE user_id IN (
    SELECT id FROM users WHERE code LIKE 'DS-demo_school_%'
) OR alias LIKE 'demo_school_%';

-- Remove M13-only pending link requests & external pending parent accounts
DELETE FROM guardian_student_links
WHERE guardian_id IN (
    SELECT g.id FROM guardians g JOIN users u ON u.id = g.user_id
    WHERE u.code LIKE 'DS-demo_school_pending_ph_%'
       OR (u.code LIKE 'DS-demo_school_guardian_%'
           AND (substring(u.code FROM '([0-9]{4})$'))::int % 2 = 0)
);

DELETE FROM notification_preferences
WHERE user_id IN (
    SELECT id FROM users
    WHERE code LIKE 'DS-demo_school_pending_ph_%'
       OR (code LIKE 'DS-demo_school_guardian_%'
           AND (substring(code FROM '([0-9]{4})$'))::int % 2 = 0)
);

UPDATE student_family_members
SET guardian_user_id = NULL
WHERE guardian_user_id IN (
    SELECT id FROM users
    WHERE code LIKE 'DS-demo_school_pending_ph_%'
       OR (code LIKE 'DS-demo_school_guardian_%'
           AND (substring(code FROM '([0-9]{4})$'))::int % 2 = 0)
);

DELETE FROM guardians
WHERE user_id IN (
    SELECT id FROM users
    WHERE code LIKE 'DS-demo_school_pending_ph_%'
       OR (code LIKE 'DS-demo_school_guardian_%'
           AND (substring(code FROM '([0-9]{4})$'))::int % 2 = 0)
);

DELETE FROM user_role_scopes
WHERE user_id IN (
    SELECT id FROM users
    WHERE code LIKE 'DS-demo_school_pending_ph_%'
       OR (code LIKE 'DS-demo_school_guardian_%'
           AND (substring(code FROM '([0-9]{4})$'))::int % 2 = 0)
);

DELETE FROM users
WHERE code LIKE 'DS-demo_school_pending_ph_%'
   OR (code LIKE 'DS-demo_school_guardian_%'
       AND (substring(code FROM '([0-9]{4})$'))::int % 2 = 0);

-- Restore base demo_school_student_* and odd-numbered demo_school_guardian_* usernames
-- so existing reset_m12a.sql, reset.sql, and seed.sql identity guards work cleanly.
UPDATE users
SET username = substring(code FROM 4),
    status = 'ACTIVE',
    must_change_password = FALSE
WHERE code LIKE 'DS-demo_school_%'
  AND username <> substring(code FROM 4);
