-- Removes only the record of which feedback a student has opened. The feedback itself stays.
DROP TABLE "feedback_openings";
ALTER TABLE "feedback_shares" DROP CONSTRAINT "feedback_shares_tenant_id_id_key";
