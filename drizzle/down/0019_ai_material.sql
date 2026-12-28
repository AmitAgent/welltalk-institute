-- Removes the record of what AI cost for material, because the older table has no place for it.
ALTER TABLE "ai_usage" NO FORCE ROW LEVEL SECURITY;
DELETE FROM "ai_usage" WHERE "evaluation_id" IS NULL;
ALTER TABLE "ai_usage" FORCE ROW LEVEL SECURITY;
ALTER TABLE "ai_usage" DROP CONSTRAINT "ai_usage_purpose_check";
ALTER TABLE "ai_usage" DROP CONSTRAINT "ai_usage_resource_fk";
ALTER TABLE "ai_usage" DROP COLUMN "resource_id";
ALTER TABLE "ai_usage" ALTER COLUMN "evaluation_id" SET NOT NULL;
