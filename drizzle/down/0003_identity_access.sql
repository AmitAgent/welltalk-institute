REVOKE ALL ON "access_links", "users", "accounts", "sessions", "verifications", "two_factors", "rate_limits" FROM welltalk_app;
ALTER TABLE "access_links" NO FORCE ROW LEVEL SECURITY;
