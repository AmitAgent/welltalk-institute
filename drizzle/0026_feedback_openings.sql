ALTER TABLE "feedback_shares" ADD CONSTRAINT "feedback_shares_tenant_id_id_key" UNIQUE("tenant_id","id");--> statement-breakpoint
CREATE TABLE "feedback_openings" (
	"tenant_id" uuid NOT NULL,
	"share_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_openings_pk" PRIMARY KEY("tenant_id","membership_id","share_id")
);
--> statement-breakpoint
ALTER TABLE "feedback_openings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "feedback_openings" ADD CONSTRAINT "feedback_openings_share_fk" FOREIGN KEY ("tenant_id","share_id") REFERENCES "public"."feedback_shares"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_openings" ADD CONSTRAINT "feedback_openings_student_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "feedback_openings" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);