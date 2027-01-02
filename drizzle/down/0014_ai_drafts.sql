-- Removes the record of AI requests and their quotes. The feedback itself stays.
DROP TABLE "feedback_ai_details";
DROP TABLE "ai_usage";
ALTER TABLE "feedback_versions" DROP CONSTRAINT "feedback_versions_tenant_id_id_key";
