-- What drizzle-kit cannot generate: forced row-level security, grants, and what may never change.
ALTER TABLE "practice_tasks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_assignments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_attempts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "practice_ai_feedback" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "practice_tasks" TO welltalk_app;--> statement-breakpoint
-- Attempts and AI feedback are added and read, never changed.
GRANT SELECT, INSERT ON "practice_assignments", "practice_attempts", "practice_ai_feedback" TO welltalk_app;--> statement-breakpoint
GRANT UPDATE ("ended_at") ON "practice_assignments" TO welltalk_app;
