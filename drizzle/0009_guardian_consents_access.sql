-- What drizzle-kit cannot generate: forced row-level security, grants, and the append-only rule.
ALTER TABLE "guardian_consents" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT ON "guardian_consents" TO welltalk_app;--> statement-breakpoint

-- The missing grants stop the app; the triggers stop everyone, the owner included.
CREATE FUNCTION guardian_consents_refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'guardian_consents is append-only' USING ERRCODE = 'restrict_violation';
END;
$$;--> statement-breakpoint
CREATE TRIGGER guardian_consents_append_only BEFORE UPDATE OR DELETE ON "guardian_consents"
  FOR EACH ROW EXECUTE FUNCTION guardian_consents_refuse_change();--> statement-breakpoint
CREATE TRIGGER guardian_consents_no_truncate BEFORE TRUNCATE ON "guardian_consents"
  FOR EACH STATEMENT EXECUTE FUNCTION guardian_consents_refuse_change();
