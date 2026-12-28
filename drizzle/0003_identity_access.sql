-- What drizzle-kit cannot generate: forced row-level security and grants.
ALTER TABLE "access_links" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "access_links" TO welltalk_app;--> statement-breakpoint

-- Logins belong to no institute, so these have no policy. A login is never deleted by the app.
GRANT SELECT, INSERT, UPDATE ON "users", "accounts" TO welltalk_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "sessions", "verifications", "two_factors", "rate_limits" TO welltalk_app;
