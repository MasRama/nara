-- Role-driven lookups (role member counts, administrator checks, role deletion
-- cascades), case-insensitive email checks, and per-user two-factor challenge
-- replacement scanned whole tables without these indexes.
CREATE INDEX idx_user_roles_role_id ON user_roles (role_id, user_id);
CREATE INDEX idx_users_lower_email ON users (lower(email));
CREATE INDEX idx_two_factor_challenges_user_id ON two_factor_challenges (user_id);
