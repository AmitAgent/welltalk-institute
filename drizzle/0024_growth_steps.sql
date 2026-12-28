CREATE TABLE "growth_step_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"key" text NOT NULL,
	"change" text NOT NULL,
	"text" text,
	"changed_by_membership_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "growth_step_changes_change_check" CHECK ("growth_step_changes"."change" in ('changed', 'removed', 'restored') and ("growth_step_changes"."change" = 'changed') = ("growth_step_changes"."text" is not null))
);
--> statement-breakpoint
ALTER TABLE "growth_step_changes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "growth_step_changes" ADD CONSTRAINT "growth_step_changes_student_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "growth_step_changes" ADD CONSTRAINT "growth_step_changes_by_fk" FOREIGN KEY ("tenant_id","changed_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "growth_step_changes_student_idx" ON "growth_step_changes" USING btree ("tenant_id","membership_id","created_at");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "growth_step_changes" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);