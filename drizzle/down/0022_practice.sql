-- Removes every practice, assignment, attempt and AI practice feedback, and the record of what that AI cost.
DROP TABLE "practice_ai_feedback";
ALTER TABLE "ai_usage" DROP CONSTRAINT "ai_usage_purpose_check";
ALTER TABLE "ai_usage" DROP CONSTRAINT "ai_usage_practice_attempt_fk";
ALTER TABLE "ai_usage" NO FORCE ROW LEVEL SECURITY;
DELETE FROM "ai_usage" WHERE "practice_attempt_id" IS NOT NULL;
ALTER TABLE "ai_usage" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ai_usage" DROP COLUMN "practice_attempt_id";
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_purpose_check" CHECK (num_nonnulls("ai_usage"."evaluation_id", "ai_usage"."resource_id") = 1);
DROP TABLE "practice_attempts";
DROP TABLE "practice_assignments";
DROP TABLE "practice_tasks";
