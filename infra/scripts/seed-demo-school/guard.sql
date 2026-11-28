DO $demo_guard$
BEGIN
    IF current_database() <> {{database}}
        OR NOT EXISTS (SELECT FROM flyway_schema_history WHERE version='46' AND success)
        OR NOT EXISTS (
            SELECT FROM users WHERE username='admin' AND full_name='DEMO — admin'
                AND email IN ('admin@demo.example.test','admin@demo.invalid')
        )
        OR NOT EXISTS (
            SELECT FROM users WHERE username='student' AND full_name='DEMO — student'
                AND email IN ('student@demo.example.test','student@demo.invalid')
        ) THEN
        RAISE EXCEPTION 'Cần database demo đã chạy Flyway V46 và DemoDataSeeder' USING ERRCODE='P2501';
    END IF;
END
$demo_guard$;
