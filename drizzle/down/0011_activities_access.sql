REVOKE ALL ON "activities", "activity_groups", "activity_participants" FROM welltalk_app;
ALTER TABLE "activities" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "activity_groups" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "activity_participants" NO FORCE ROW LEVEL SECURITY;
