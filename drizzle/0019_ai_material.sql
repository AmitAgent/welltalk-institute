ALTER TABLE "ai_usage" ALTER COLUMN "evaluation_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD COLUMN "resource_id" uuid;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_resource_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."learning_resources"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_purpose_check" CHECK (num_nonnulls("ai_usage"."evaluation_id", "ai_usage"."resource_id") = 1);