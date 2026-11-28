-- V41: Quản lý Khoản thu mô phỏng — Danh mục, Miễn giảm, Phiếu thu & Công nợ lớp (AGY-BE-M9)
-- Lưu ý: Chỉ ghi nhận thủ công nội bộ, số tiền minh họa, không kết nối cổng thanh toán trực tuyến thật.

CREATE TABLE fee_categories (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(64) NOT NULL,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    fee_group VARCHAR(24) NOT NULL CHECK (fee_group IN ('TUITION', 'INSURANCE', 'SHARED_SERVICE', 'VOLUNTARY')),
    amount_vnd BIGINT NOT NULL CHECK (amount_vnd >= 0),
    due_date DATE NOT NULL,
    is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
    is_illustrative BOOLEAN NOT NULL DEFAULT TRUE,
    description VARCHAR(500),
    status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (academic_year_id, code)
);
CREATE INDEX idx_fee_categories_year ON fee_categories(academic_year_id, status);

CREATE TABLE student_fee_exemptions (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    exemption_type VARCHAR(24) NOT NULL CHECK (exemption_type IN ('NONE', 'EXEMPT_100', 'REDUCE_70', 'REDUCE_50')),
    discount_percent SMALLINT NOT NULL CHECK (discount_percent BETWEEN 0 AND 100),
    reason VARCHAR(500) NOT NULL,
    decision_no VARCHAR(80),
    approved_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (student_id, academic_year_id)
);
CREATE INDEX idx_fee_exemptions_year ON student_fee_exemptions(academic_year_id, exemption_type);

CREATE TABLE fee_invoices (
    id BIGSERIAL PRIMARY KEY,
    invoice_no VARCHAR(64) NOT NULL UNIQUE,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    total_amount_vnd BIGINT NOT NULL DEFAULT 0 CHECK (total_amount_vnd >= 0),
    discount_amount_vnd BIGINT NOT NULL DEFAULT 0 CHECK (discount_amount_vnd >= 0),
    payable_amount_vnd BIGINT NOT NULL DEFAULT 0 CHECK (payable_amount_vnd >= 0),
    paid_amount_vnd BIGINT NOT NULL DEFAULT 0 CHECK (paid_amount_vnd >= 0),
    due_date DATE NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PARTIAL', 'PAID', 'OVERDUE', 'EXEMPT')),
    payment_method VARCHAR(32) CHECK (payment_method IS NULL OR payment_method IN ('CASH', 'BANK_TRANSFER_RECORDED', 'EXEMPT')),
    payment_note VARCHAR(500),
    paid_at TIMESTAMPTZ,
    recorded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (student_id, academic_year_id)
);
CREATE INDEX idx_fee_invoices_year_class ON fee_invoices(academic_year_id, class_id, status);
CREATE INDEX idx_fee_invoices_student ON fee_invoices(student_id, academic_year_id);

CREATE TABLE fee_invoice_items (
    id BIGSERIAL PRIMARY KEY,
    invoice_id BIGINT NOT NULL REFERENCES fee_invoices(id) ON DELETE CASCADE,
    category_id BIGINT NOT NULL REFERENCES fee_categories(id) ON DELETE CASCADE,
    category_name VARCHAR(200) NOT NULL,
    fee_group VARCHAR(24) NOT NULL,
    original_amount_vnd BIGINT NOT NULL CHECK (original_amount_vnd >= 0),
    discount_amount_vnd BIGINT NOT NULL DEFAULT 0 CHECK (discount_amount_vnd >= 0),
    payable_amount_vnd BIGINT NOT NULL CHECK (payable_amount_vnd >= 0),
    UNIQUE (invoice_id, category_id)
);
CREATE INDEX idx_fee_invoice_items_inv ON fee_invoice_items(invoice_id);
