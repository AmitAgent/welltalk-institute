-- What drizzle-kit cannot generate: forced row-level security, and grants. Words and openings are added and read, never
-- changed. An announcement itself can only be taken down.
ALTER TABLE "announcements" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "announcement_versions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "announcement_openings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ("taken_down_at", "taken_down_by_membership_id") ON "announcements" TO welltalk_app;--> statement-breakpoint
GRANT SELECT, INSERT ON "announcement_versions" TO welltalk_app;--> statement-breakpoint
GRANT SELECT, INSERT ON "announcement_openings" TO welltalk_app;
