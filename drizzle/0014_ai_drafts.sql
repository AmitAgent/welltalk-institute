ALTER TABLE "feedback_versions" ADD CONSTRAINT "feedback_versions_tenant_id_id_key" UNIQUE("tenant_id","id");--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"evaluation_id" uuid NOT NULL,
	"requested_by_membership_id" uuid NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"status" text DEFAULT 'reserved' NOT NULL,
	"reserved_cost" bigint NOT NULL,
	"cost" bigint,
	"input_tokens" integer,
	"output_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "ai_usage_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "ai_usage_status_check" CHECK ("ai_usage"."status" in ('reserved', 'done', 'failed')),
	CONSTRAINT "ai_usage_cost_check" CHECK ("ai_usage"."reserved_cost" >= 0 and ("ai_usage"."cost" is null or "ai_usage"."cost" >= 0))
);
--> statement-breakpoint
ALTER TABLE "ai_usage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "feedback_ai_details" (
	"tenant_id" uuid NOT NULL,
	"feedback_version_id" uuid NOT NULL,
	"usage_id" uuid NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"points" jsonb NOT NULL,
	"removed" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_ai_details_tenant_id_feedback_version_id_pk" PRIMARY KEY("tenant_id","feedback_version_id")
);
--> statement-breakpoint
ALTER TABLE "feedback_ai_details" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_evaluation_fk" FOREIGN KEY ("tenant_id","evaluation_id") REFERENCES "public"."evaluations"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_requested_by_fk" FOREIGN KEY ("tenant_id","requested_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_ai_details" ADD CONSTRAINT "feedback_ai_details_version_fk" FOREIGN KEY ("tenant_id","feedback_version_id") REFERENCES "public"."feedback_versions"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_ai_details" ADD CONSTRAINT "feedback_ai_details_usage_fk" FOREIGN KEY ("tenant_id","usage_id") REFERENCES "public"."ai_usage"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_usage_month_idx" ON "ai_usage" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "ai_usage" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "feedback_ai_details" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);