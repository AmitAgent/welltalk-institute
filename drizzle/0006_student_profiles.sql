CREATE TABLE "student_profiles" (
	"tenant_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"phone" text NOT NULL,
	"date_of_birth" date,
	"guardian_name" text,
	"guardian_phone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_profiles_tenant_id_membership_id_pk" PRIMARY KEY("tenant_id","membership_id"),
	CONSTRAINT "student_profiles_guardian_check" CHECK (("student_profiles"."guardian_name" is null) = ("student_profiles"."guardian_phone" is null))
);
--> statement-breakpoint
ALTER TABLE "student_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_membership_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "student_profiles" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);