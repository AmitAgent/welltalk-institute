REVOKE ALL ON "courses", "batches", "teacher_assignments", "batch_enrollments" FROM welltalk_app;
ALTER TABLE "courses" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "batches" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "teacher_assignments" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "batch_enrollments" NO FORCE ROW LEVEL SECURITY;
