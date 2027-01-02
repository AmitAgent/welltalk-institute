CREATE TABLE "evaluation_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"evaluation_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"note" text NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"mark" integer,
	"max_mark" integer,
	"reason" text,
	"written_by_membership_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evaluation_notes_version_key" UNIQUE("tenant_id","evaluation_id","version"),
	CONSTRAINT "evaluation_notes_evaluation_key" UNIQUE("tenant_id","id","evaluation_id"),
	CONSTRAINT "evaluation_notes_mark_check" CHECK ("evaluation_notes"."mark" is null or ("evaluation_notes"."max_mark" is not null and "evaluation_notes"."mark" between 0 and "evaluation_notes"."max_mark")),
	CONSTRAINT "evaluation_notes_reason_check" CHECK (("evaluation_notes"."version" = 1) = ("evaluation_notes"."reason" is null)),
	CONSTRAINT "evaluation_notes_content_check" CHECK ("evaluation_notes"."note" <> '' or "evaluation_notes"."mark" is not null or cardinality("evaluation_notes"."tags") > 0)
);
--> statement-breakpoint
ALTER TABLE "evaluation_notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"participant_id" uuid,
	"group_id" uuid,
	"revision" integer DEFAULT 0 NOT NULL,
	"draft_note" text,
	"draft_tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"draft_mark" integer,
	"draft_saved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evaluations_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "evaluations_participant_key" UNIQUE("tenant_id","participant_id"),
	CONSTRAINT "evaluations_group_key" UNIQUE("tenant_id","group_id"),
	CONSTRAINT "evaluations_one_subject_check" CHECK (num_nonnulls("evaluations"."participant_id", "evaluations"."group_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "evaluations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "feedback_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"evaluation_id" uuid NOT NULL,
	"feedback_version_id" uuid NOT NULL,
	"version_status" text DEFAULT 'approved' NOT NULL,
	"shared_by_membership_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_shares_version_key" UNIQUE("tenant_id","feedback_version_id"),
	CONSTRAINT "feedback_shares_approved_check" CHECK ("feedback_shares"."version_status" = 'approved')
);
--> statement-breakpoint
ALTER TABLE "feedback_shares" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "feedback_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"evaluation_id" uuid NOT NULL,
	"note_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"source" text NOT NULL,
	"ai_helped" boolean DEFAULT false NOT NULL,
	"did_well" text NOT NULL,
	"work_on" text NOT NULL,
	"next_step" text NOT NULL,
	"reason" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"written_by_membership_id" uuid NOT NULL,
	"decided_by_membership_id" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_versions_version_key" UNIQUE("tenant_id","evaluation_id","version"),
	CONSTRAINT "feedback_versions_status_key" UNIQUE("tenant_id","id","evaluation_id","status"),
	CONSTRAINT "feedback_versions_source_check" CHECK ("feedback_versions"."source" in ('teacher', 'ai') and ("feedback_versions"."source" <> 'ai' or "feedback_versions"."ai_helped")),
	CONSTRAINT "feedback_versions_status_check" CHECK ("feedback_versions"."status" in ('draft', 'approved', 'rejected', 'replaced')),
	CONSTRAINT "feedback_versions_decided_check" CHECK ("feedback_versions"."status" not in ('approved', 'rejected') or ("feedback_versions"."decided_by_membership_id" is not null and "feedback_versions"."decided_at" is not null)),
	CONSTRAINT "feedback_versions_content_check" CHECK ("feedback_versions"."did_well" <> '' or "feedback_versions"."work_on" <> '' or "feedback_versions"."next_step" <> '')
);
--> statement-breakpoint
ALTER TABLE "feedback_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "evaluation_notes" ADD CONSTRAINT "evaluation_notes_evaluation_fk" FOREIGN KEY ("tenant_id","evaluation_id") REFERENCES "public"."evaluations"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_notes" ADD CONSTRAINT "evaluation_notes_written_by_fk" FOREIGN KEY ("tenant_id","written_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_activity_fk" FOREIGN KEY ("tenant_id","activity_id") REFERENCES "public"."activities"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_participant_fk" FOREIGN KEY ("tenant_id","participant_id","activity_id") REFERENCES "public"."activity_participants"("tenant_id","id","activity_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_group_fk" FOREIGN KEY ("tenant_id","group_id","activity_id") REFERENCES "public"."activity_groups"("tenant_id","id","activity_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_shares" ADD CONSTRAINT "feedback_shares_approved_version_fk" FOREIGN KEY ("tenant_id","feedback_version_id","evaluation_id","version_status") REFERENCES "public"."feedback_versions"("tenant_id","id","evaluation_id","status") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_shares" ADD CONSTRAINT "feedback_shares_shared_by_fk" FOREIGN KEY ("tenant_id","shared_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_versions" ADD CONSTRAINT "feedback_versions_note_fk" FOREIGN KEY ("tenant_id","note_id","evaluation_id") REFERENCES "public"."evaluation_notes"("tenant_id","id","evaluation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_versions" ADD CONSTRAINT "feedback_versions_written_by_fk" FOREIGN KEY ("tenant_id","written_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_versions" ADD CONSTRAINT "feedback_versions_decided_by_fk" FOREIGN KEY ("tenant_id","decided_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evaluations_activity_idx" ON "evaluations" USING btree ("tenant_id","activity_id");--> statement-breakpoint
CREATE INDEX "feedback_shares_evaluation_idx" ON "feedback_shares" USING btree ("tenant_id","evaluation_id");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "evaluation_notes" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "evaluations" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "feedback_shares" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "feedback_versions" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);