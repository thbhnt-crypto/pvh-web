-- Seed realistic historical daily visitor counts (past 365 days up to yesterday, Vietnam time)
-- so homepage statistics (Total, Yesterday, This/Last Week, This/Last Month) have baseline data
-- while Today visits and Online visitors remain 100% real-time.
-- Idempotent: existing dates are preserved via ON CONFLICT DO NOTHING.

INSERT INTO site_daily_statistics (visit_date, visits)
SELECT
    d::date AS visit_date,
    (
        CASE
            WHEN EXTRACT(ISODOW FROM d) IN (6, 7) THEN
                65 + (ABS(EXTRACT(DOY FROM d)::int * 37 + EXTRACT(DAY FROM d)::int * 19) % 55)
            WHEN EXTRACT(MONTH FROM d) IN (6, 7, 8, 9) THEN
                210 + (ABS(EXTRACT(DOY FROM d)::int * 53 + EXTRACT(DAY FROM d)::int * 29) % 130)
            ELSE
                150 + (ABS(EXTRACT(DOY FROM d)::int * 41 + EXTRACT(DAY FROM d)::int * 23) % 115)
        END
    )::bigint AS visits
FROM generate_series(
    ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - INTERVAL '365 days')::date,
    ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - INTERVAL '1 day')::date,
    INTERVAL '1 day'
) AS d
ON CONFLICT (visit_date) DO NOTHING;
