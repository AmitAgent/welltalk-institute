-- What drizzle-kit cannot generate: forced row-level security, grants, and what may never change.
ALTER TABLE "learning_resources" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "resource_sources" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "resource_versions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "resource_publications" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "learning_resources" TO welltalk_app;--> statement-breakpoint
-- A source is only ever added.
GRANT SELECT, INSERT ON "resource_sources", "resource_versions", "resource_publications" TO welltalk_app;--> statement-breakpoint
GRANT UPDATE ("status", "sections", "decided_by_membership_id", "decided_at", "updated_at") ON "resource_versions" TO welltalk_app;--> statement-breakpoint
GRANT UPDATE ("ended_at") ON "resource_publications" TO welltalk_app;--> statement-breakpoint
CREATE FUNCTION resource_versions_keep_decided() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'an approved or discarded version cannot be changed or removed';
END
$$;--> statement-breakpoint
CREATE TRIGGER resource_versions_decided BEFORE UPDATE OR DELETE ON "resource_versions"
  FOR EACH ROW WHEN (OLD.status <> 'draft') EXECUTE FUNCTION resource_versions_keep_decided();
