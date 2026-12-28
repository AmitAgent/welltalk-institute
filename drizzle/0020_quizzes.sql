CREATE TABLE "oral_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"asked_on" date NOT NULL,
	"topic" text NOT NULL,
	"question" text DEFAULT '' NOT NULL,
	"result" text NOT NULL,
	"asked_by_membership_id" uuid NOT NULL,
	"withdrawn_at" timestamp with time zone,
	"withdrawn_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oral_questions_result_check" CHECK ("oral_questions"."result" in ('right', 'partly', 'wrong')),
	CONSTRAINT "oral_questions_withdrawn_check" CHECK (("oral_questions"."withdrawn_at" is null) = ("oral_questions"."withdrawn_reason" is null))
);
--> statement-breakpoint
ALTER TABLE "oral_questions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "question_keys" (
	"tenant_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"key" jsonb NOT NULL,
	CONSTRAINT "question_keys_tenant_id_question_id_pk" PRIMARY KEY("tenant_id","question_id")
);
--> statement-breakpoint
ALTER TABLE "question_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"topic" text NOT NULL,
	"difficulty" text NOT NULL,
	"prompt" text NOT NULL,
	"choices" jsonb,
	"created_by_membership_id" uuid NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "questions_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "questions_kind_check" CHECK (("questions"."kind" in ('mcq', 'true_false', 'vocabulary') and "questions"."choices" is not null)
        or ("questions"."kind" in ('short_answer', 'correction', 'scenario') and "questions"."choices" is null)),
	CONSTRAINT "questions_difficulty_check" CHECK ("questions"."difficulty" in ('easy', 'medium', 'hard'))
);
--> statement-breakpoint
ALTER TABLE "questions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "quiz_answers" (
	"tenant_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"choice" smallint,
	"text" text,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quiz_answers_tenant_id_attempt_id_question_id_pk" PRIMARY KEY("tenant_id","attempt_id","question_id"),
	CONSTRAINT "quiz_answers_one_check" CHECK (num_nonnulls("quiz_answers"."choice", "quiz_answers"."text") = 1)
);
--> statement-breakpoint
ALTER TABLE "quiz_answers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "quiz_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quiz_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"number" smallint NOT NULL,
	"started_at" timestamp with time zone,
	"due_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"allowed_by_membership_id" uuid,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quiz_attempts_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "quiz_attempts_number_key" UNIQUE("tenant_id","quiz_id","membership_id","number"),
	CONSTRAINT "quiz_attempts_reason_check" CHECK (("quiz_attempts"."number" = 1) = ("quiz_attempts"."allowed_by_membership_id" is null) and ("quiz_attempts"."allowed_by_membership_id" is null) = ("quiz_attempts"."reason" is null)),
	CONSTRAINT "quiz_attempts_times_check" CHECK (("quiz_attempts"."started_at" is null) = ("quiz_attempts"."due_at" is null) and ("quiz_attempts"."submitted_at" is null or "quiz_attempts"."started_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "quiz_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "quiz_keys" (
	"tenant_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"keys" jsonb NOT NULL,
	CONSTRAINT "quiz_keys_tenant_id_variant_id_pk" PRIMARY KEY("tenant_id","variant_id")
);
--> statement-breakpoint
ALTER TABLE "quiz_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "quiz_marks" (
	"tenant_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"result" text NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"reason" text,
	"marked_by_membership_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quiz_marks_tenant_id_attempt_id_question_id_version_pk" PRIMARY KEY("tenant_id","attempt_id","question_id","version"),
	CONSTRAINT "quiz_marks_result_check" CHECK ("quiz_marks"."result" in ('right', 'partly', 'wrong')),
	CONSTRAINT "quiz_marks_reason_check" CHECK (("quiz_marks"."version" = 1) = ("quiz_marks"."reason" is null))
);
--> statement-breakpoint
ALTER TABLE "quiz_marks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "quiz_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"quiz_id" uuid NOT NULL,
	"label" text NOT NULL,
	"questions" jsonb NOT NULL,
	CONSTRAINT "quiz_variants_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "quiz_variants_quiz_key" UNIQUE("tenant_id","id","quiz_id"),
	CONSTRAINT "quiz_variants_label_key" UNIQUE("tenant_id","quiz_id","label")
);
--> statement-breakpoint
ALTER TABLE "quiz_variants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "quizzes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"title" text NOT NULL,
	"minutes" smallint NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"parts" jsonb NOT NULL,
	"created_by_membership_id" uuid NOT NULL,
	"published_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quizzes_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "quizzes_minutes_check" CHECK ("quizzes"."minutes" between 1 and 180),
	CONSTRAINT "quizzes_times_check" CHECK ("quizzes"."closes_at" > "quizzes"."opens_at")
);
--> statement-breakpoint
ALTER TABLE "quizzes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "oral_questions" ADD CONSTRAINT "oral_questions_batch_fk" FOREIGN KEY ("tenant_id","batch_id") REFERENCES "public"."batches"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oral_questions" ADD CONSTRAINT "oral_questions_student_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oral_questions" ADD CONSTRAINT "oral_questions_asked_by_fk" FOREIGN KEY ("tenant_id","asked_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_keys" ADD CONSTRAINT "question_keys_question_fk" FOREIGN KEY ("tenant_id","question_id") REFERENCES "public"."questions"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_course_fk" FOREIGN KEY ("tenant_id","course_id") REFERENCES "public"."courses"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_created_by_fk" FOREIGN KEY ("tenant_id","created_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_answers" ADD CONSTRAINT "quiz_answers_attempt_fk" FOREIGN KEY ("tenant_id","attempt_id") REFERENCES "public"."quiz_attempts"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_variant_fk" FOREIGN KEY ("tenant_id","variant_id","quiz_id") REFERENCES "public"."quiz_variants"("tenant_id","id","quiz_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_student_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_allowed_by_fk" FOREIGN KEY ("tenant_id","allowed_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_keys" ADD CONSTRAINT "quiz_keys_variant_fk" FOREIGN KEY ("tenant_id","variant_id") REFERENCES "public"."quiz_variants"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_marks" ADD CONSTRAINT "quiz_marks_answer_fk" FOREIGN KEY ("tenant_id","attempt_id","question_id") REFERENCES "public"."quiz_answers"("tenant_id","attempt_id","question_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_marks" ADD CONSTRAINT "quiz_marks_marked_by_fk" FOREIGN KEY ("tenant_id","marked_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_variants" ADD CONSTRAINT "quiz_variants_quiz_fk" FOREIGN KEY ("tenant_id","quiz_id") REFERENCES "public"."quizzes"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_batch_fk" FOREIGN KEY ("tenant_id","batch_id") REFERENCES "public"."batches"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_created_by_fk" FOREIGN KEY ("tenant_id","created_by_membership_id") REFERENCES "public"."memberships"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "oral_questions_batch_idx" ON "oral_questions" USING btree ("tenant_id","batch_id","asked_on");--> statement-breakpoint
CREATE INDEX "questions_course_idx" ON "questions" USING btree ("tenant_id","course_id","topic");--> statement-breakpoint
CREATE INDEX "quiz_attempts_student_idx" ON "quiz_attempts" USING btree ("tenant_id","membership_id");--> statement-breakpoint
CREATE INDEX "quizzes_batch_idx" ON "quizzes" USING btree ("tenant_id","batch_id");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "oral_questions" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "question_keys" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "questions" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "quiz_answers" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "quiz_attempts" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "quiz_keys" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "quiz_marks" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "quiz_variants" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "quizzes" AS PERMISSIVE FOR ALL TO public USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);