-- Test-only schema initialization for business test fixtures
-- Never included in production Flyway migrations

CREATE TABLE IF NOT EXISTS test_business_records (
    id UUID PRIMARY KEY,
    record_name VARCHAR(255) NOT NULL,
    status VARCHAR(64) NOT NULL
);
