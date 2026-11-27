-- Native PostgreSQL Database and Extension Initialization for THPT Phan Van Hon
-- Safe for repeated runs. Requires superuser privileges (e.g. postgres user).

-- 1. Create databases if not present
SELECT 'CREATE DATABASE thptphanvanhon'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'thptphanvanhon')\gexec

SELECT 'CREATE DATABASE thptphanvanhon_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'thptphanvanhon_test')\gexec

-- 2. Configure demo database extensions
\connect thptphanvanhon
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

-- 3. Configure test database extensions
\connect thptphanvanhon_test
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;
