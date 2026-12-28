-- What drizzle-kit cannot generate: forced row-level security, and grants. Rows are added and read, never changed.
ALTER TABLE "feedback_openings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT ON "feedback_openings" TO welltalk_app;
