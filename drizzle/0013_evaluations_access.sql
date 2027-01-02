-- What drizzle-kit cannot generate: forced row-level security, grants, and what may never change.
ALTER TABLE "evaluations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "evaluation_notes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "feedback_versions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "feedback_shares" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT ON "evaluations", "evaluation_notes", "feedback_versions", "feedback_shares" TO welltalk_app;--> statement-breakpoint
-- Only a note that is still being written, never whom it is about.
GRANT UPDATE ("revision", "draft_note", "draft_tags", "draft_mark", "draft_saved_at") ON "evaluations" TO welltalk_app;--> statement-breakpoint
-- Only the decision, never the words.
GRANT UPDATE ("status", "decided_by_membership_id", "decided_at") ON "feedback_versions" TO welltalk_app;--> statement-breakpoint

-- The missing grants stop the app; the triggers stop everyone, the owner included.
CREATE FUNCTION evaluation_history_refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END;
$$;--> statement-breakpoint
CREATE TRIGGER evaluation_notes_append_only BEFORE UPDATE OR DELETE ON "evaluation_notes"
  FOR EACH ROW EXECUTE FUNCTION evaluation_history_refuse_change();--> statement-breakpoint
CREATE TRIGGER evaluation_notes_no_truncate BEFORE TRUNCATE ON "evaluation_notes"
  FOR EACH STATEMENT EXECUTE FUNCTION evaluation_history_refuse_change();--> statement-breakpoint
CREATE TRIGGER feedback_shares_append_only BEFORE UPDATE OR DELETE ON "feedback_shares"
  FOR EACH ROW EXECUTE FUNCTION evaluation_history_refuse_change();--> statement-breakpoint
CREATE TRIGGER feedback_shares_no_truncate BEFORE TRUNCATE ON "feedback_shares"
  FOR EACH STATEMENT EXECUTE FUNCTION evaluation_history_refuse_change();--> statement-breakpoint
CREATE TRIGGER feedback_versions_no_delete BEFORE DELETE ON "feedback_versions"
  FOR EACH ROW EXECUTE FUNCTION evaluation_history_refuse_change();--> statement-breakpoint
CREATE TRIGGER feedback_versions_no_truncate BEFORE TRUNCATE ON "feedback_versions"
  FOR EACH STATEMENT EXECUTE FUNCTION evaluation_history_refuse_change();--> statement-breakpoint
CREATE FUNCTION feedback_versions_decide_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'draft'
    OR to_jsonb(NEW) - '{status,decided_by_membership_id,decided_at}'::text[]
      IS DISTINCT FROM to_jsonb(OLD) - '{status,decided_by_membership_id,decided_at}'::text[]
  THEN
    RAISE EXCEPTION 'only a draft can be decided on, and its words never change' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER feedback_versions_decide_once BEFORE UPDATE ON "feedback_versions"
  FOR EACH ROW EXECUTE FUNCTION feedback_versions_decide_once();
