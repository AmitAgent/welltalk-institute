CREATE TABLE "learning_resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"title" text NOT NULL,
	"level" text,
	"created_by_membership_id" uuid NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "learning_resources_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "learning_resources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "resource_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"resource_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"version_status" text DEFAULT 'approved' NOT NULL,
	"file_source_id" uuid,
	"published_by_membership_id" uuid NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "resource_publications_status_check" CHECK ("resource_publications"."version_status" = 'approved')
);
--> statement-breakpoint
ALTER TABLE "resource_publications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "resource_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"resource_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"pages" jsonb NOT NULL,
	"file_name" text,
	"file_key" text,
	"file_size" integer,
	"added_by_membership_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resource_sources_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "resource_sources_resource_key" UNIQUE("tenant_id","id","resource_id"),
	CONSTRAINT "resource_sources_kind_check" CHECK (("resource_sources"."kind" = 'pdf' and "resource_sources"."file_name" is not null and "resource_sources"."file_key" is not null and "resource_sources"."file_size" is not null)
        or ("resource_sources"."kind" = 'description' and "resource_sources"."file_name" is null and "resource_sources"."file_key" is null and "resource_sources"."file_size" is null))
);
--> statement-breakpoint
ALTER TABLE "resource_sources" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "resource_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"resource_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"sections" jsonb NOT NULL,
	"written_by_membership_id" uuid NOT NULL,
	"decided_by_membership_id" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resource_versions_version_key" UNIQUE("tenant_id","resource_id","version"),
	CONSTRAINT "resource_versions_status_key" UNIQUE("tenant_id","id","resource_id","status"),
	CONSTRAINT "resource_versions_status_check" CHECK ("resource_versions"."status" in ('draft', 'approved', 'discarded')),
	CONSTRAINT "resource_versions_decided_check" CHECK (("resource_versions"."status" = 'draft') = ("resource_versions"."decided_at" is null) and ("resource_versions"."decided_at" is null) = ("resource_versions"."decided_by_membership_id" is null))
);
--> statement-breakpoint
ALTER TABLE "resource_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "learning_resources" ADD CONSTRAINT "learning_resources_batch_fk" FOREIGN KEY ("tenant_id","batch_id") REFERENCES "public"."batches"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learning_resources" ADD CONSTRAINT "learning_resources_created_by_fk" FOREIGN KEY ("tenant_id","created_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_publications" ADD CONSTRAINT "resource_publications_version_fk" FOREIGN KEY ("tenant_id","version_id","resource_id","version_status") REFERENCES "public"."resource_versions"("tenant_id","id","resource_id","status") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_publications" ADD CONSTRAINT "resource_publications_file_fk" FOREIGN KEY ("tenant_id","file_source_id","resource_id") REFERENCES "public"."resource_sources"("tenant_id","id","resource_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_publications" ADD CONSTRAINT "resource_publications_by_fk" FOREIGN KEY ("tenant_id","published_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_sources" ADD CONSTRAINT "resource_sources_resource_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."learning_resources"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_sources" ADD CONSTRAINT "resource_sources_added_by_fk" FOREIGN KEY ("tenant_id","added_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_versions" ADD CONSTRAINT "resource_versions_resource_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."learning_resources"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_versions" ADD CONSTRAINT "resource_versions_written_by_fk" FOREIGN KEY ("tenant_id","written_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_versions" ADD CONSTRAINT "resource_versions_decided_by_fk" FOREIGN KEY ("tenant_id","decided_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "learning_resources_batch_idx" ON "learning_resources" USING btree ("tenant_id","batch_id");--> statement-breakpoint
CREATE UNIQUE INDEX "resource_publications_one_key" ON "resource_publications" USING btree ("tenant_id","resource_id") WHERE "resource_publications"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "resource_sources_resource_idx" ON "resource_sources" USING btree ("tenant_id","resource_id");--> statement-breakpoint
CREATE UNIQUE INDEX "resource_versions_one_draft_key" ON "resource_versions" USING btree ("tenant_id","resource_id") WHERE "resource_versions"."status" = 'draft';--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "learning_resources" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "resource_publications" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "resource_sources" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "resource_versions" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);