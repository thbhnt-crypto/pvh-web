-- V42: Cơ sở vật chất — Tài sản/Thiết bị, Đặt phòng kiểm trùng TKB, Báo hỏng & Kiểm kê cuối năm (AGY-BE-M9)

CREATE TABLE facility_assets (
    id BIGSERIAL PRIMARY KEY,
    asset_code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(200) NOT NULL,
    category VARCHAR(24) NOT NULL CHECK (category IN ('COMPUTER', 'PROJECTOR', 'LAB_EQUIPMENT', 'FURNITURE', 'AUDIO_VISUAL', 'SPORTS', 'OTHER')),
    room_id BIGINT REFERENCES rooms(id) ON DELETE SET NULL,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
    year_in_use SMALLINT NOT NULL CHECK (year_in_use BETWEEN 1990 AND 2100),
    unit_value_vnd BIGINT NOT NULL DEFAULT 0 CHECK (unit_value_vnd >= 0),
    condition_status VARCHAR(20) NOT NULL DEFAULT 'GOOD' CHECK (condition_status IN ('GOOD', 'FAIR', 'NEEDS_REPAIR', 'BROKEN', 'DISPOSED')),
    bookable BOOLEAN NOT NULL DEFAULT FALSE,
    notes VARCHAR(500),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_facility_assets_room ON facility_assets(room_id, category);
CREATE INDEX idx_facility_assets_status ON facility_assets(condition_status, bookable);

CREATE TABLE facility_bookings (
    id BIGSERIAL PRIMARY KEY,
    room_id BIGINT REFERENCES rooms(id) ON DELETE CASCADE,
    asset_id BIGINT REFERENCES facility_assets(id) ON DELETE CASCADE,
    booking_date DATE NOT NULL,
    session VARCHAR(10) NOT NULL CHECK (session IN ('MORNING', 'AFTERNOON')),
    start_period SMALLINT NOT NULL CHECK (start_period BETWEEN 1 AND 5),
    end_period SMALLINT NOT NULL CHECK (end_period BETWEEN 1 AND 5 AND end_period >= start_period),
    purpose VARCHAR(300) NOT NULL,
    class_id BIGINT REFERENCES classes(id) ON DELETE SET NULL,
    booked_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(16) NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED', 'CANCELLED', 'COMPLETED')),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (room_id IS NOT NULL OR asset_id IS NOT NULL)
);
CREATE INDEX idx_facility_bookings_date ON facility_bookings(booking_date, session, status);
CREATE INDEX idx_facility_bookings_room ON facility_bookings(room_id, booking_date, session);
CREATE INDEX idx_facility_bookings_asset ON facility_bookings(asset_id, booking_date, session);

CREATE TABLE facility_maintenance_tickets (
    id BIGSERIAL PRIMARY KEY,
    ticket_code VARCHAR(64) NOT NULL UNIQUE,
    room_id BIGINT REFERENCES rooms(id) ON DELETE SET NULL,
    asset_id BIGINT REFERENCES facility_assets(id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    priority VARCHAR(16) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    status VARCHAR(16) NOT NULL DEFAULT 'REPORTED' CHECK (status IN ('REPORTED', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CLOSED')),
    reported_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_to BIGINT REFERENCES users(id) ON DELETE SET NULL,
    resolution_note VARCHAR(1000),
    reported_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assigned_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX idx_facility_maint_status ON facility_maintenance_tickets(status, priority, reported_at DESC);

CREATE TABLE facility_inventories (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(64) NOT NULL UNIQUE,
    academic_year_id BIGINT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    inventory_date DATE NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'COMPLETED')),
    conducted_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
    notes VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ
);

CREATE TABLE facility_inventory_items (
    id BIGSERIAL PRIMARY KEY,
    inventory_id BIGINT NOT NULL REFERENCES facility_inventories(id) ON DELETE CASCADE,
    asset_id BIGINT NOT NULL REFERENCES facility_assets(id) ON DELETE CASCADE,
    expected_qty INTEGER NOT NULL CHECK (expected_qty >= 0),
    actual_qty INTEGER NOT NULL CHECK (actual_qty >= 0),
    observed_condition VARCHAR(20) NOT NULL CHECK (observed_condition IN ('GOOD', 'FAIR', 'NEEDS_REPAIR', 'BROKEN', 'DISPOSED')),
    discrepancy_note VARCHAR(500),
    UNIQUE (inventory_id, asset_id)
);
CREATE INDEX idx_facility_inv_items_inv ON facility_inventory_items(inventory_id);
