-- What drizzle-kit cannot generate: forced row-level security, grants, and what may never change.
ALTER TABLE "questions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "question_keys" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quizzes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quiz_variants" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quiz_keys" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quiz_attempts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quiz_answers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "quiz_marks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oral_questions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "questions", "question_keys", "quizzes" TO welltalk_app;--> statement-breakpoint
-- Sets are picked again while the quiz is a draft: removed and added, never changed.
GRANT SELECT, INSERT, DELETE ON "quiz_variants", "quiz_keys" TO welltalk_app;--> statement-breakpoint
GRANT SELECT, INSERT ON "quiz_attempts", "quiz_answers", "quiz_marks", "oral_questions" TO welltalk_app;--> statement-breakpoint
GRANT UPDATE ("started_at", "due_at", "submitted_at") ON "quiz_attempts" TO welltalk_app;--> statement-breakpoint
GRANT UPDATE ("choice", "text", "saved_at") ON "quiz_answers" TO welltalk_app;--> statement-breakpoint
GRANT UPDATE ("withdrawn_at", "withdrawn_reason") ON "oral_questions" TO welltalk_app;--> statement-breakpoint
CREATE FUNCTION quiz_variants_keep_published() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  variant quiz_variants;
BEGIN
  IF TG_TABLE_NAME = 'quiz_variants' THEN
    variant := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  ELSE
    SELECT * INTO variant FROM quiz_variants
      WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.variant_id ELSE NEW.variant_id END;
  END IF;
  IF EXISTS (SELECT FROM quizzes WHERE id = variant.quiz_id AND published_at IS NOT NULL) THEN
    RAISE EXCEPTION 'the questions and answers of a published quiz cannot be changed';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;--> statement-breakpoint
CREATE TRIGGER quiz_variants_published BEFORE INSERT OR UPDATE OR DELETE ON "quiz_variants"
  FOR EACH ROW EXECUTE FUNCTION quiz_variants_keep_published();--> statement-breakpoint
CREATE TRIGGER quiz_keys_published BEFORE INSERT OR UPDATE OR DELETE ON "quiz_keys"
  FOR EACH ROW EXECUTE FUNCTION quiz_variants_keep_published();--> statement-breakpoint
CREATE FUNCTION quizzes_keep_published() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a published quiz keeps its title, minutes, parts and batch';
END
$$;--> statement-breakpoint
CREATE TRIGGER quizzes_published BEFORE UPDATE ON "quizzes" FOR EACH ROW
  -- Column by column, because PostgreSQL writes a comparison of rows differently after a backup and restore.
  WHEN (OLD.published_at IS NOT NULL AND (OLD.published_at IS DISTINCT FROM NEW.published_at
    OR OLD.batch_id IS DISTINCT FROM NEW.batch_id OR OLD.minutes IS DISTINCT FROM NEW.minutes
    OR OLD.parts IS DISTINCT FROM NEW.parts OR OLD.title IS DISTINCT FROM NEW.title))
  EXECUTE FUNCTION quizzes_keep_published();--> statement-breakpoint
CREATE FUNCTION quiz_answers_keep_late() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM quiz_attempts WHERE id = NEW.attempt_id AND submitted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'a submitted attempt takes no more answers';
  END IF;
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER quiz_answers_submitted BEFORE INSERT OR UPDATE ON "quiz_answers"
  FOR EACH ROW EXECUTE FUNCTION quiz_answers_keep_late();--> statement-breakpoint
CREATE TRIGGER quiz_marks_append_only BEFORE UPDATE OR DELETE ON "quiz_marks"
  FOR EACH ROW EXECUTE FUNCTION evaluation_history_refuse_change();
