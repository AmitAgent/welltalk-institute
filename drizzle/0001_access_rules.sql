-- What drizzle-kit cannot generate: forced row-level security, grants, and the append-only rule.

-- FORCE binds the table owner too, so migrations and the seed also need an institute scope.
ALTER TABLE "tenants" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "memberships" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "membership_roles" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;--> statement-breakpoint

-- Only what the app needs today. "users" has no grant until sign-in is built (Part C).
GRANT USAGE ON SCHEMA public TO welltalk_app;--> statement-breakpoint
GRANT SELECT ON "tenants" TO welltalk_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "memberships" TO welltalk_app;--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "membership_roles" TO welltalk_app;--> statement-breakpoint
GRANT SELECT, INSERT ON "audit_logs" TO welltalk_app;--> statement-breakpoint

-- The missing grants stop the app; the triggers stop everyone, the owner included.
CREATE FUNCTION audit_logs_refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only' USING ERRCODE = 'restrict_violation';
END;
$$;--> statement-breakpoint
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_refuse_change();--> statement-breakpoint
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_refuse_change();
