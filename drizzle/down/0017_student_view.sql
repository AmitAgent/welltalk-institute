-- The Director's choices for each batch are lost, and marks are hidden in every activity, as they were at first.
ALTER TABLE "batches" DROP CONSTRAINT "batches_group_feedback_check";
ALTER TABLE "batches" DROP COLUMN "group_feedback";
ALTER TABLE "batches" DROP COLUMN "show_marks";
ALTER TABLE "activities" ADD COLUMN "show_marks" boolean DEFAULT false NOT NULL;
