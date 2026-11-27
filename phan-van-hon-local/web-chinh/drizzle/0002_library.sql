CREATE TABLE IF NOT EXISTS library_users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS library_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES library_users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS library_session_expiry ON library_sessions(expires_at);

CREATE TABLE IF NOT EXISTS library_attempts (
    bucket TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    hits INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS library_loans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES library_users(id) ON DELETE CASCADE,
    post_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    cover TEXT NOT NULL,
    borrowed_at INTEGER NOT NULL,
    due_at INTEGER NOT NULL,
    closed_at INTEGER,
    close_reason TEXT CHECK (close_reason IN ('returned', 'expired')),
    page_index INTEGER NOT NULL DEFAULT 0 CHECK (page_index >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS library_open_book ON library_loans(user_id, post_id) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS library_user_history ON library_loans(user_id, borrowed_at DESC);
