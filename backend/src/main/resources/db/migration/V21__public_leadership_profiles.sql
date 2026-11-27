CREATE TABLE public_leadership_profiles (
    user_id BIGINT PRIMARY KEY REFERENCES users(id),
    display_name VARCHAR(128) NOT NULL,
    title VARCHAR(128) NOT NULL,
    public_email VARCHAR(255),
    public_phone VARCHAR(32),
    office_hours VARCHAR(1000),
    published BOOLEAN NOT NULL DEFAULT FALSE,
    version BIGINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
