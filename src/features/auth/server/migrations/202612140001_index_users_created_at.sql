-- The account directory lists the newest accounts first. Without this index
-- every page read sorted the whole users table.
CREATE INDEX idx_users_created_at ON users (created_at);
