-- What drizzle-kit cannot generate: forced row-level security and grants.
ALTER TABLE "student_profiles" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "student_profiles" TO welltalk_app;
