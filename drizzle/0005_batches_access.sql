-- What drizzle-kit cannot generate: forced row-level security and grants. Nothing here is ever deleted by the app.
ALTER TABLE "courses" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "batches" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "teacher_assignments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "batch_enrollments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "courses", "batches", "teacher_assignments", "batch_enrollments" TO welltalk_app;
