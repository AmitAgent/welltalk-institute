-- What drizzle-kit cannot generate: forced row-level security and grants.
ALTER TABLE "activities" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "activity_groups" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "activity_participants" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Deleting is for an activity without notes. Once notes exist, their foreign keys refuse it.
GRANT SELECT, INSERT, UPDATE, DELETE ON "activities", "activity_groups", "activity_participants" TO welltalk_app;
