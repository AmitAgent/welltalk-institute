CREATE TABLE "practice_ai_feedback" (
	"tenant_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"usage_id" uuid NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"points" jsonb NOT NULL,
	"try_next" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practice_ai_feedback_tenant_id_attempt_id_pk" PRIMARY KEY("tenant_id","attempt_id")
);
--> statement-breakpoint
ALTER TABLE "practice_ai_feedback" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "practice_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"membership_id" uuid,
	"due_on" date,
	"note" text DEFAULT '' NOT NULL,
	"assigned_by_membership_id" uuid NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practice_assignments_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "practice_assignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "practice_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"items" jsonb NOT NULL,
	"answers" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practice_attempts_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "practice_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "practice_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"topic" text NOT NULL,
	"seconds" smallint,
	"items" jsonb NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"opened_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_by_membership_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "practice_tasks_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "practice_tasks_kind_check" CHECK ("practice_tasks"."kind" in ('sentence', 'grammar', 'vocabulary', 'speaking')),
	CONSTRAINT "practice_tasks_seconds_check" CHECK (("practice_tasks"."kind" = 'speaking') = ("practice_tasks"."seconds" is not null) and ("practice_tasks"."seconds" is null or "practice_tasks"."seconds" between 15 and 600))
);
--> statement-breakpoint
ALTER TABLE "practice_tasks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_usage" DROP CONSTRAINT "ai_usage_purpose_check";--> statement-breakpoint
ALTER TABLE "ai_usage" ADD COLUMN "practice_attempt_id" uuid;--> statement-breakpoint
ALTER TABLE "practice_ai_feedback" ADD CONSTRAINT "practice_ai_feedback_attempt_fk" FOREIGN KEY ("tenant_id","attempt_id") REFERENCES "public"."practice_attempts"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_ai_feedback" ADD CONSTRAINT "practice_ai_feedback_usage_fk" FOREIGN KEY ("tenant_id","usage_id") REFERENCES "public"."ai_usage"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_assignments" ADD CONSTRAINT "practice_assignments_task_fk" FOREIGN KEY ("tenant_id","task_id") REFERENCES "public"."practice_tasks"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_assignments" ADD CONSTRAINT "practice_assignments_batch_fk" FOREIGN KEY ("tenant_id","batch_id") REFERENCES "public"."batches"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_assignments" ADD CONSTRAINT "practice_assignments_student_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_assignments" ADD CONSTRAINT "practice_assignments_by_fk" FOREIGN KEY ("tenant_id","assigned_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_task_fk" FOREIGN KEY ("tenant_id","task_id") REFERENCES "public"."practice_tasks"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_student_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_tasks" ADD CONSTRAINT "practice_tasks_course_fk" FOREIGN KEY ("tenant_id","course_id") REFERENCES "public"."courses"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "practice_tasks" ADD CONSTRAINT "practice_tasks_created_by_fk" FOREIGN KEY ("tenant_id","created_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "practice_assignments_one_key" ON "practice_assignments" USING btree ("tenant_id","task_id","batch_id",coalesce("membership_id", '00000000-0000-0000-0000-000000000000'::uuid)) WHERE "practice_assignments"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "practice_attempts_student_idx" ON "practice_attempts" USING btree ("tenant_id","membership_id","created_at");--> statement-breakpoint
CREATE INDEX "practice_tasks_course_idx" ON "practice_tasks" USING btree ("tenant_id","course_id");--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_practice_attempt_fk" FOREIGN KEY ("tenant_id","practice_attempt_id") REFERENCES "public"."practice_attempts"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_purpose_check" CHECK (num_nonnulls("ai_usage"."evaluation_id", "ai_usage"."resource_id", "ai_usage"."practice_attempt_id") = 1);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "practice_ai_feedback" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "practice_assignments" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "practice_attempts" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "practice_tasks" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);