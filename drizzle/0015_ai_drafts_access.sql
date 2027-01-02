-- What drizzle-kit cannot generate: forced row-level security, grants, and what may never change.
ALTER TABLE "ai_usage" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "feedback_ai_details" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT ON "ai_usage", "feedback_ai_details" TO welltalk_app;--> statement-breakpoint
-- Only the outcome of a request, never what was reserved for it.
GRANT UPDATE ("status", "cost", "input_tokens", "output_tokens", "finished_at") ON "ai_usage" TO welltalk_app;--> statement-breakpoint
CREATE TRIGGER feedback_ai_details_append_only BEFORE UPDATE OR DELETE ON "feedback_ai_details"
  FOR EACH ROW EXECUTE FUNCTION evaluation_history_refuse_change();--> statement-breakpoint
CREATE TRIGGER feedback_ai_details_no_truncate BEFORE TRUNCATE ON "feedback_ai_details"
  FOR EACH STATEMENT EXECUTE FUNCTION evaluation_history_refuse_change();
