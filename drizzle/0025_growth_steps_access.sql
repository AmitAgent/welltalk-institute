-- What drizzle-kit cannot generate: forced row-level security, and grants. Rows are added and read, never changed.
ALTER TABLE "growth_step_changes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT ON "growth_step_changes" TO welltalk_app;
