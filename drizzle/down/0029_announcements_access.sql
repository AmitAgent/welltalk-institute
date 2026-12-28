REVOKE ALL ON "announcement_openings" FROM welltalk_app;
REVOKE ALL ON "announcement_versions" FROM welltalk_app;
REVOKE ALL ON "announcements" FROM welltalk_app;
ALTER TABLE "announcement_openings" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "announcement_versions" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "announcements" NO FORCE ROW LEVEL SECURITY;
