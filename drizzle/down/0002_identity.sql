-- Fails, and changes nothing, while someone has a record without a login: the older version cannot hold them.
ALTER TABLE "memberships" ALTER COLUMN "user_id" SET NOT NULL;
ALTER TABLE "memberships" DROP CONSTRAINT "memberships_email_check";
ALTER TABLE "memberships" DROP CONSTRAINT "memberships_tenant_id_email_key";
ALTER TABLE "memberships" DROP COLUMN "email";
ALTER TABLE "memberships" DROP COLUMN "name";
ALTER TABLE "users" DROP COLUMN "two_factor_enabled";
DROP TABLE "access_links";
DROP TABLE "rate_limits";
DROP TABLE "verifications";
DROP TABLE "two_factors";
DROP TABLE "accounts";
DROP TABLE "sessions";
