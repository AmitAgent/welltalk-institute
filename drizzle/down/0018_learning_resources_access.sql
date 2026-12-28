DROP TRIGGER resource_versions_decided ON "resource_versions";
DROP FUNCTION resource_versions_keep_decided();
REVOKE ALL ("status", "sections", "decided_by_membership_id", "decided_at", "updated_at") ON "resource_versions" FROM welltalk_app;
REVOKE ALL ("ended_at") ON "resource_publications" FROM welltalk_app;
REVOKE ALL ON "learning_resources", "resource_sources", "resource_versions", "resource_publications" FROM welltalk_app;
ALTER TABLE "learning_resources" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "resource_sources" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "resource_versions" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "resource_publications" NO FORCE ROW LEVEL SECURITY;
