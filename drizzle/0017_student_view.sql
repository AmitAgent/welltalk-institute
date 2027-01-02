ALTER TABLE "batches" ADD COLUMN "show_marks" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "batches" ADD COLUMN "group_feedback" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "activities" DROP COLUMN "show_marks";--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_group_feedback_check" CHECK ("batches"."group_feedback" in ('both', 'group', 'own'));