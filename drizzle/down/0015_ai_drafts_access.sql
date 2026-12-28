DROP TRIGGER feedback_ai_details_no_truncate ON "feedback_ai_details";
DROP TRIGGER feedback_ai_details_append_only ON "feedback_ai_details";
REVOKE ALL ("status", "cost", "input_tokens", "output_tokens", "finished_at") ON "ai_usage" FROM welltalk_app;
REVOKE ALL ON "ai_usage", "feedback_ai_details" FROM welltalk_app;
ALTER TABLE "ai_usage" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "feedback_ai_details" NO FORCE ROW LEVEL SECURITY;
