DROP TRIGGER audit_logs_no_truncate ON "audit_logs";
DROP TRIGGER audit_logs_append_only ON "audit_logs";
DROP FUNCTION audit_logs_refuse_change();
REVOKE ALL ON "tenants", "memberships", "membership_roles", "audit_logs" FROM welltalk_app;
REVOKE USAGE ON SCHEMA public FROM welltalk_app;
ALTER TABLE "audit_logs" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "membership_roles" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "memberships" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "tenants" NO FORCE ROW LEVEL SECURITY;
