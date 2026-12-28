REVOKE ALL ("ended_at") ON "practice_assignments" FROM welltalk_app;
REVOKE ALL ON "practice_tasks", "practice_assignments", "practice_attempts", "practice_ai_feedback" FROM welltalk_app;
ALTER TABLE "practice_tasks" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "practice_assignments" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "practice_attempts" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "practice_ai_feedback" NO FORCE ROW LEVEL SECURITY;
