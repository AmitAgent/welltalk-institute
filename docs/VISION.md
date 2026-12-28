# WellTalk Institute — Complete Product Vision & Implementation Roadmap

**Status:** Product discovery baseline and implementation guide  
**Prepared:** 28 December 2026  
**Purpose:** Source of truth for product decisions and phased implementation with terminal-based coding agents such as Claude Code.

## 1. Executive vision

WellTalk is an English communication institute. The proposed platform should help students improve communication skills, help teachers spend less time on repetitive preparation and record-keeping, make progress easier to understand, and support institute growth.

The central learning cycle is:

**Teach → Practise → Perform → Evaluate → Improve → Repeat**

This is not merely an ERP, chatbot or collection of AI features. It is a connected learning platform supported by lightweight institute operations and growth tools.

### Outcomes
1. **Student growth:** meaningful practice, constructive feedback and visible progress.
2. **Teaching efficiency:** less avoidable preparation and feedback administration.
3. **Teaching quality:** useful evidence for teachers, without replacing teacher judgement.
4. **Institute growth:** enquiries, admissions, events, alumni showcase and promotion.
5. **Operational clarity:** simple, permission-controlled batch, people and activity management.

### Product principles
- Solve observed problems, not imagined ones.
- Teachers remain responsible for classroom teaching and evaluation.
- AI drafts, assists and recommends; it must not invent observations, policies, fees or outcomes.
- Keep teacher evaluation separate from AI feedback on virtual practice.
- Design for ordinary mobile phones and practical classroom use.
- Complement WhatsApp initially rather than forcing an abrupt migration.
- Build complete workflows, not disconnected demos.
- Keep the product simple, useful, secure and affordable.
- Measure value before expanding features.

---

## 2. Known WellTalk workflows and discovery context

These are working observations from product discussions, not a complete or formally confirmed institute policy.

### Teaching and activities
WellTalk provides English communication training. Teachers create activities according to what a particular class or batch needs; activity types are flexible.

Examples discussed:
- Public speaking and presentations
- Debates and group discussions
- Podcasts and storytelling
- Impromptu speaking
- Public speaking in a public area
- Role-play, scenarios and group activities

Activities may be individual or group-based. A group may nominate one presenter to explain the group's work, topic or scenario.

### Teacher observations and feedback
Teachers observe students and may record short notes. Feedback may cover content, fluency, grammar, vocabulary, expression, confidence, pronunciation, gestures/body language, audience engagement, presentation, time management and teamwork.

Sometimes teachers give marks out of 10; sometimes they give descriptive feedback only. Not every activity needs every criterion or a numerical score. Feedback may be shared through WhatsApp.

### Practice material and questioning
Teachers share PDFs and practice material through WhatsApp groups. Students practise the material. Before a later class begins, teachers may ask individual students questions based on the material. This is individual questioning, not necessarily a whole-class quiz.

The platform should support approved resources, short quizzes and individual practice records without assuming every PDF is used identically.

### Communication
WhatsApp is already used. Initially, the platform should complement it through approved links, notifications or sharing workflows.

### Validate with the Director and teachers
- Current batch names, levels and learning objectives
- How teachers plan activities and record feedback
- Whether marks out of 10 are consistent or activity-specific
- Whether shared rubrics exist
- What happens when a student cannot answer practice questions
- How practice outside class is assigned and reviewed
- What records students may see
- Staff roles and access rights
- Recording consent, storage and retention
- Approved course, fee, duration and schedule information
- Enquiry/admission workflow
- Social account types and publishing permissions

Do not invent answers. Keep unresolved items configurable and record decisions.

---

## 3. Scope and boundaries

### In scope
1. Learning preparation
2. Classroom intelligence and teacher evaluation
3. Student practice and development
4. Institute growth and promotion
5. Lightweight institute operations

### Not in scope by default
WellTalk is an English communication institute, not a generic school ERP. Do not import requirements from other institute projects.

Do not build by default:
- Parent portals
- School exams, report cards or school sections
- Monthly school fee ledgers
- Transport management
- Complex payroll/accounting
- Heavy multi-branch management
- An alumni social network
- AI scoring that replaces teachers
- Automatic penalties from quiz-integrity signals
- Complex analytics before reliable data exists

Add these only if WellTalk explicitly confirms a need.

---

## 4. Users and permissions

The exact role model must be validated. Initial roles:

### Director / administrator
- Manage institute configuration, approved public information and users
- Manage courses, batches, teachers and students
- View authorised learning and operational summaries, on clear pages and without an AI assistant
- Manage enquiries and follow-ups
- Manage promotion workflows and connected accounts
- Configure permissions and retention

### Teacher
- View assigned batches and students
- Create classroom activities and resources
- Create/review quizzes
- Record observations and optional marks
- Edit and approve AI-drafted feedback
- Assign practice and review student progress

### Student
- View own profile, batch resources and assigned work
- Complete quizzes and practice
- Record speaking attempts where enabled and consented
- View own approved teacher feedback and AI practice feedback
- View own learning history and recommendations

### Optional admissions/content staff
- Handle approved enquiries and follow-ups
- Prepare promotional content and submit it for approval
- Access only data needed for their role

Enforce permissions on the server/API and data-access layer, not only by hiding UI controls.

---

## 5. Complete functional product vision

## 5.1 Learning preparation

### AI-assisted lesson and practice material generation
Teacher selects a batch, describes what was taught or provides a source PDF, chooses the material type and optional difficulty, then AI drafts a resource. Teacher previews, edits, regenerates selected sections or rejects it, and approves before sharing.

Possible content:
- Vocabulary and contextual usage
- Grammar and sentence construction
- Speaking prompts and role-play
- Debate and group-discussion prompts
- Interview questions
- Storytelling and real-life scenarios
- Questions grounded in uploaded PDFs or teacher descriptions

Requirements:
- Ground content in teacher-provided material and approved institute information.
- Do not invent what was taught or institute policies.
- Teacher approval before publication.
- Keep source, author, batch, version, approval state and date.
- Support PDF export and mobile-friendly viewing.
- Match the batch's actual level.

### Class-start quiz generator
Teacher selects batch, lesson/PDF, learning objectives, difficulty, question types, question count and duration (for example, five minutes).

Question types may include MCQ, true/false, short answer, sentence correction, vocabulary-in-context and scenario questions.

Requirements:
- Auto-mark objective questions.
- Keep answer keys hidden.
- Generate varied sets where practical while preserving common learning objectives and comparable difficulty.
- Show individual and batch results to authorised teachers.
- Allow teacher review of open-ended answers.
- Use results to identify topics needing clarification.

### Quiz integrity signals — later enhancement
Browser visibility, blur/focus and page-switch events can be logged as review signals. A website cannot reliably know that a student opened a particular app or used another device. Notifications and calls may create legitimate events.

Flags are not proof of cheating. Never automatically accuse, fail or penalise a student. Keep this out of the first MVP unless teachers validate a need.

## 5.2 Classroom intelligence and teacher evaluation

### Flexible classroom activity manager
Teachers create activities to suit the batch rather than being forced into a rigid list.

Potential fields: title, description, batch, date, participants, groups, presenter, instructions, optional rubric and status.

Support individual activities, group activities, nominated presenters, multiple presenters, activities without marks and activities with optional marks.

Keep group-level teamwork/output feedback separate from individual participation and presenter feedback. One presenter's performance does not prove that all group members performed equally.

### Teacher Evaluation Engine
Example teacher note:

> “Content good, grammar mistakes, expression needs improvement, confidence good.”

Workflow:
1. Teacher selects activity and student.
2. Teacher enters a short note, optional tags/criteria and optional mark.
3. AI drafts strengths, improvement areas and a suggested next step.
4. Teacher edits, approves or rejects.
5. Approved feedback is shared with the student and stored.

Rules:
- Teacher is the evaluator for real classroom performance.
- Numerical marks are optional.
- AI must not invent observations.
- Preserve original teacher note and teacher-assigned mark.
- Clearly label AI-expanded wording.
- Nothing is shared before teacher approval.
- Support descriptive-only feedback and activity-specific rubrics.

Possible criteria: content/relevance, structure, fluency, grammar, vocabulary, expression, pronunciation, teacher-observed confidence, gestures/body language, audience engagement, time management and teamwork. Criteria and weights must be configurable; do not assume a universal rubric.

## 5.3 Student practice and development

### Student Practice Lab
Potential modes:
- AI conversation partner
- Speak and record
- Grammar and sentence-formation challenges
- Vocabulary in context
- Interview simulator
- Debate and group-discussion practice
- Public-speaking prompts
- Real-life situation simulator
- Think-in-English prompts
- Storytelling with random words
- Pronunciation practice
- Impromptu speaking with countdown
- Self-review of recordings

Support student-selected and teacher-assigned practice, short sessions, batch-appropriate objectives, retry, attempt history and progress comparison. Launch only modes validated as useful.

### Separate AI Virtual Practice Evaluation Engine
Evaluates only platform-based virtual practice, not real classroom performance.

Potential feedback:
- Response relevance and structure
- Grammar and sentence construction
- Vocabulary
- Duration and pace
- Observable pauses/hesitation
- Pronunciation guidance where reliable

Rules:
- Label as AI-generated.
- Do not claim to know internal confidence from a recording.
- Describe observable evidence, not hidden mental states.
- Do not treat automated pronunciation/accents as definitive.
- Never convert AI feedback into teacher marks.
- Preserve task, date, source, evaluator/model version and original attempt reference.

### Student Growth Profile / Speaking Portfolio
A shared student history can display, while preserving source:
- Classroom activity records
- Teacher observations and approved feedback
- Teacher marks, if assigned
- Virtual practice attempts
- AI practice feedback
- Practice history
- Evidence-backed strengths and recurring improvement areas
- Teacher-assigned and AI-suggested next steps
- Permitted portfolio samples and achievements

It should answer: What am I doing well? What should I improve? What should I practise next? What progress is visible across comparable attempts?

Do not present unvalidated AI-generated percentages as precise skill measurements.

### Personalised practice recommendations
Use teacher feedback and virtual practice evidence to suggest relevant tasks. Examples: grammar errors → sentence construction; limited vocabulary → contextual vocabulary practice; need for more speaking practice → gradual short prompts.

Respect batch curriculum and teacher assignments. Teachers can edit or override suggestions. Avoid overwhelming students and explain why a recommendation appears.

### Rankings, achievements and motivation
Potential features: activity leaderboards, batch recognition, achievements, certificates, events and student portfolio.

Fairness rules:
- Official activity rankings use teacher-assigned marks only.
- Compare the same activity or genuinely comparable rubrics.
- Show the number of assessments behind a position.
- Never invent marks from descriptive feedback.
- Never mix AI practice scores with teacher marks.
- Avoid public shaming and permanent labels.
- Public display is optional and policy-based.
- Obtain consent for student stories and media.

## 5.4 Institute growth

> **Replaced:** `docs/DECISIONS.md` now replaces the reuse of Institute OS and AI CarryON described here. WellTalk is independent: no copied code, no shared database and no connection.

### Events and alumni showcase
A public-facing showcase, not a social network:
- Anniversary celebrations
- Debates, competitions and workshops
- Student achievements
- Alumni career stories
- Testimonials and communication milestones

Require staff approval and permission for names, images, recordings, career details and testimonials. Provide correction/withdrawal process. Never invent outcomes or guarantee jobs/placements.

### AI enquiry and admission assistant
- Hindi and English responses
- Course, batch, duration, schedule, fee and location answers from approved information
- Capture prospect interest/contact with consent
- Follow-up tracking
- Staff handoff for uncertain questions

Never invent fees, schedules, policies, guarantees or outcomes. Make automation clear and store only necessary prospect data.

### Promotion Studio using AI CarryON
AI CarryON is an existing AI video/content automation project. Reuse supported capabilities after inspecting the actual code.

Two workflows:

**Generate a promotional video**
- Select campaign goal, audience, language, duration and assets.
- AI CarryON drafts supported script/video/voice/captions.
- Staff reviews, edits and approves.

**Upload an existing video**
- Upload finished video.
- Add title, caption, description, thumbnail and platform metadata.
- Preview, approve and schedule/publish where supported.

### Publishing calendar and social integrations
Flexible cadence: daily, weekly, fortnightly or one-off date/time. Support pause/edit of upcoming schedules.

Statuses: Draft, Awaiting Approval, Scheduled, Publishing, Published, Failed.

Requirements:
- WellTalk authorises Instagram/YouTube accounts.
- Use official supported APIs.
- Automation depends on account type, media format and permissions.
- Manual fallback when unsupported.
- Mark Published only after platform confirmation.
- Store returned post URL/status.
- Secure tokens and provide disconnect/revocation.
- Require approval for AI claims, offers, fees and student media.

### Content and Growth Intelligence — later
Content calendar, basic video performance, audience retention where available, content comparisons and enquiry attribution where reliable. Do not build elaborate analytics before trustworthy data exists.

## 5.5 Lightweight institute operations
- Student, teacher, course and batch records
- Batch allocation
- Announcements and resources
- Lightweight attendance if useful
- Activity records
- Assignments/submissions if validated
- Enquiry/admission follow-up
- Director overview of learning and operations

Potential director metrics: active batches, enrolment, activity workload, feedback completion, practice participation, enquiry pipeline and promotion status. Show only reliable data.

---

## 6. Existing project reuse and integration

> **Replaced:** `docs/DECISIONS.md` now replaces the reuse of Institute OS and AI CarryON described here. WellTalk is independent: no copied code, no shared database and no connection.

### Institute OS
Repository: https://github.com/AmitAgent/institute-os

Potential reusable foundations after code review:
- Authentication and roles/permissions
- Student, teacher and batch records
- Announcements/resource distribution
- Assignment/submission patterns
- Lightweight attendance
- Admin reporting and operational workflows

Reuse process:
1. Inspect actual code, schema, APIs, tests, permissions and deployment.
2. Identify stable modules.
3. Adapt to WellTalk's English communication workflows.
4. Keep learning features modular.
5. Do not assume README claims mean production-ready implementation.
6. Do not import irrelevant school ERP features.

### AI CarryON
Inspect actual capabilities and service boundaries before integrating. Confirm multi-tenant suitability, API contracts, supported video/voice features, platform permissions and token handling. Avoid duplicating the core video-generation pipeline.

WellTalk is separate from Amit Coaching Institute Hansi and other institute ERP requirements. Reuse code, not unrelated business assumptions.

---

## 7. Suggested architecture

Treat this as a conceptual modular design. Inspect the current repository before choosing or changing stack.

Logical modules:
- Identity/access management
- Institute configuration
- Student/teacher/course/batch management
- Learning resources and generation
- Quiz and assessment
- Classroom activities
- Teacher evaluation
- Virtual practice and AI evaluation
- Student growth profile
- Recommendations
- Enquiry/admission
- Events/alumni
- Promotion Studio and publishing scheduler
- Reporting/director overview
- Audit, consent and retention

Keep teacher evaluation, AI virtual-practice evaluation, quiz results, group results, individual results, public content and private student records distinct.

Minimum evaluation record fields, as appropriate:
- Student, batch and activity/session IDs
- Timestamp
- Source: teacher or AI
- Evaluator identity or AI system/version
- Original note or attempt reference
- Rubric/criteria
- Score only if actually assigned
- Feedback
- Approval state
- Visibility/access policy

AI should be used for grounded resource drafting, quiz drafting, teacher-note rewriting, virtual practice feedback, recommendations, approved enquiry responses and promotional drafts. Use structured outputs, validation, timeouts, error handling, usage limits and human review where needed. Do not create a complex multi-agent architecture unless the workflow requires it.

---

## 8. Privacy, consent and trust

1. Collect minimum necessary data.
2. Enforce role-based access server-side.
3. Students see only their permitted records.
4. Staff access only what their role requires.
5. Obtain appropriate consent before recording/storing student audio or video.
6. Obtain explicit permission before publishing student/alumni names, images, voices, career details or testimonials.
7. Label AI feedback.
8. Preserve original teacher notes and approval history.
9. Provide correction processes for inaccurate records.
10. Define retention and deletion rules.
11. Never use quiz-integrity flags as proof or automatic punishment.
12. Do not infer hidden confidence/personality from recordings.
13. Protect API keys and social tokens.
14. Audit important edits, approvals and publication actions.
15. Validate applicable privacy and child-safety obligations with the institute before deployment.

---

## 9. Large phased implementation roadmap

> **Replaced:** `docs/DECISIONS.md` now replaces the reuse of Institute OS and AI CarryON described here. WellTalk is independent: no copied code, no shared database and no connection.

These are substantial milestones, not tiny releases. Each phase must deliver coherent, demonstrable end-to-end workflows. A phase may contain internal sprints, but do not stop at scaffolding or placeholder screens.

### Phase 0 — Repository audit, product decisions and technical foundation

**Objective:** Understand the real starting point and create a safe foundation without unnecessary rebuilds.

Scope:
- Audit the current WellTalk repository/project.
- Inspect Institute OS and AI CarryON where available.
- Document actual stack, routes, components, APIs, database, auth, deployment and tests.
- Identify reusable modules and gaps.
- Define WellTalk domain model and role matrix.
- Confirm boundaries: not a school ERP.
- Establish environment variable conventions and secrets handling.
- Define migrations, seed data and local setup.
- Establish lint, type-check, tests and build checks.
- Design audit logs, error handling and observability.
- Create architecture diagrams, product decision log and unresolved questions.

Deliverables:
- Repository/codebase audit
- Reuse assessment
- Domain model and initial schema
- Role/permission matrix
- Architecture decision records
- Local setup instructions
- Test/build baseline
- Phase 1 backlog

Exit criteria:
- Team understands what exists and what is missing.
- No module is copied blindly.
- Permissions and data model are documented.
- Local setup and migrations work.
- First vertical slice is clearly scoped.

### Phase 1 — Core institute workspace, classroom activity and teacher feedback

**Objective:** Deliver the first meaningful teacher/student workflow.

Scope:
- Authentication and role-based access for director/admin, teacher and student.
- Institute, course, batch, teacher and student records.
- Teacher/student batch assignment.
- Teacher dashboard and student dashboard.
- Flexible activity creation and management.
- Individual and group participation.
- Presenter/nominated representative support.
- Optional activity criteria/rubrics and marks.
- Teacher quick-note entry.
- AI-assisted feedback draft: strengths, improvement areas, next step.
- Teacher edit/approve/reject.
- Preserve original note and mark.
- Student feedback view after approval.
- Activity and feedback history.
- Basic announcements/resource links if needed.
- Audit trail.
- Mobile-responsive teacher/student workflows.

Complete workflow:
1. Admin creates batch and assigns teacher/students.
2. Teacher creates speaking activity.
3. Teacher records individual/group participation.
4. Teacher enters observation and optional mark.
5. AI drafts feedback.
6. Teacher reviews and approves.
7. Student sees approved feedback.
8. Teacher revisits original note and history.

Exit criteria:
- A real teacher completes workflow without developer help.
- Students see only authorised feedback.
- Teacher remains evaluator.
- Group and individual evidence remain separate.
- AI failure does not block manual feedback.
- Permissions, validation, tests and audit trail work.
- Phone usability is acceptable.

### Phase 2 — Learning preparation, student practice, assessment and growth

**Objective:** Connect classroom feedback to structured practice and evidence of improvement.

Scope:
- Lesson-to-practice resource generation from teacher descriptions/source PDFs.
- PDF-ready exercises and mobile resource view.
- Teacher preview/edit/regenerate/approve.
- Batch-specific resource publication.
- Quiz generation from lesson/PDF/topic.
- Question bank, quiz configuration and objective auto-marking.
- Varied quiz sets with comparable objectives/difficulty.
- Quiz availability, attempts and summaries.
- Teacher review of open-ended responses.
- Initial Practice Lab modes: speak/record, grammar/sentence formation, vocabulary in context and speaking prompts.
- Separate AI virtual-practice feedback.
- Attempt history.
- Student Growth Profile combining classroom and virtual evidence while preserving source.
- Grounded next-step recommendations.
- Teacher assignment and override.
- Consent/retention for recordings.

Complete workflow:
1. Teacher creates approved practice material from lesson.
2. Students access material.
3. Teacher creates quiz.
4. Students attempt quiz.
5. Teacher reviews results and addresses gaps.
6. Student completes speaking/grammar practice.
7. AI provides labelled virtual-practice feedback.
8. Student history shows quiz, teacher feedback and AI feedback separately.
9. Teacher/student identifies a next practice step.

Exit criteria:
- Generated material is grounded and approved.
- Quiz marking and visibility are correct.
- Variants maintain comparable learning objectives.
- AI feedback is separate from teacher marks.
- Student history is accurate and access-controlled.
- Recording consent and retention work.
- End-to-end learning loop is demonstrable.

### Phase 3 — Institute growth, operations, promotion and motivation

**Objective:** Expand into a practical institute platform without losing learning focus.

Scope:
- Director overview based on validated needs.
- Enquiry and admission tracking.
- Approved knowledge base for course/batch/duration/fee/location.
- Hindi/English enquiry assistant and staff handoff.
- Consent-based prospect capture and follow-up.
- Events and achievement management.
- Alumni/student showcase with approval and consent.
- Portfolio publishing controls.
- Fair leaderboards from comparable teacher-marked activities only.
- Promotion Studio integration with AI CarryON.
- Generate drafts using existing supported capabilities.
- Upload finished promotional videos.
- Metadata, caption, thumbnail and preview.
- Staff approval.
- Daily/weekly/fortnightly/one-off publishing calendar.
- Instagram/YouTube integration where official permissions allow.
- Publishing status and confirmed post URLs.
- Manual fallback.
- Secure token management/disconnect.
- Basic reliable content performance.
- Selective Institute OS reuse after code review.

Exit criteria:
- Enquiry answers use approved information and uncertain cases escalate.
- Public content requires approval.
- Student/alumni media has documented consent.
- Publishing status reflects platform confirmation.
- AI CarryON integration avoids unnecessary duplication.
- Director metrics are reliable.
- Leaderboards compare like with like and do not mix AI and teacher scores.

### Phase 4 — Optimisation, validation and scale

**Objective:** Improve reliability, usability, cost and learning impact using real usage.

Scope:
- Observe real teacher/student workflows.
- Improve mobile usability/accessibility.
- Tune AI prompts and feedback quality using reviewed examples.
- Improve resource/quiz quality.
- Add Practice Lab modes based on demand.
- Improve recommendation relevance and teacher controls.
- Add quiz integrity signals only if validated.
- Add analytics only with reliable data.
- Monitor AI usage, latency and cost.
- Improve caching/background jobs/media processing when needed.
- Backups and restore testing.
- Security/privacy/consent/retention review.
- Appropriate performance/load tests.
- Social API/token expiry handling.
- Measure outcomes and remove features that do not add value.

Exit criteria:
- Teacher time and student engagement are understood.
- Learning progress uses comparable tasks and teacher judgement.
- Reliability, cost and support needs are documented.
- Data handling and access have been reviewed.
- Roadmap decisions are based on actual use.

---

## 10. Pilot measurement framework

Initial pilot proposal: one teacher, one batch, four weeks, if the Director agrees.

Record the current workflow first. Measure:
- Teacher time per evaluation compared with current method
- Time to prepare/share practice material
- Feedback approved and delivered
- Student participation in assigned practice
- Quiz participation and common learning gaps
- Teacher/student usability feedback
- Performance on comparable speaking activities, judged by the teacher

Four weeks can test usability and early signals; it cannot prove long-term communication improvement. Do not invent numeric targets before a baseline. Agree scope, cost, responsibilities, consent and data access before starting.

---

## 11. UI/UX direction

- Calm, professional, modern and approachable.
- Mobile-first student experience.
- Minimise teacher typing and clicks.
- Clear states: Draft, Awaiting Approval, Approved, Shared, Completed.
- Accessible typography, contrast and touch targets.
- Avoid crowded dashboards.
- Show only relevant actions for each role.
- Make next action clear.
- Visually distinguish teacher feedback from AI feedback.
- Show source and date for progress evidence.
- Useful empty, loading, error, retry and slow-network states.
- Avoid decorative AI graphics without product meaning.

---

## 12. Candidate domain entities

Derive the actual schema from existing code and confirmed workflows. Candidate entities:
- Institute, User, Role, Permission
- TeacherProfile, StudentProfile
- Course, Batch, BatchEnrollment, TeacherAssignment
- Activity, ActivityParticipant, ActivityGroup, GroupMembership
- ActivityRubric, Evaluation, EvaluationCriterion, FeedbackDraft
- LearningResource, ResourceVersion, ResourcePublication
- Quiz, Question, QuizVariant, QuizAttempt, QuizAnswer
- PracticeTask, PracticeAttempt, MediaAsset, ConsentRecord
- StudentGrowthEvent, Recommendation, Achievement
- Event, AlumniStory
- Enquiry, EnquiryConversation, FollowUp
- PromotionCampaign, PromotionalAsset, PublishingSchedule
- SocialAccountConnection, PublishingJob, AuditEvent

Do not create every table at once. Implement entities when required by a workflow. Prefer explicit relationships and constraints for core records over generic JSON-only modelling.

---

## 13. Instructions for terminal Claude / coding agents

This file is the product baseline. Inspect the repository before editing.

### Mandatory rules
1. Audit before editing.
2. Do not overwrite working code blindly.
3. Do not assume the stack; report what exists.
4. Do not create placeholder-only features.
5. Implement one substantial phase at a time.
6. Preserve data; use safe migrations and backups.
7. Never run destructive database reset commands against data that may matter.
8. Never commit API keys, service-account files, credentials or social tokens.
9. Validate typed API inputs/outputs and handle errors.
10. Enforce permissions server-side.
11. Keep AI grounded and outputs validated.
12. Test end-to-end workflows and role-based access.
13. Keep docs and environment examples current.
14. Report implemented vs partial vs mocked vs planned accurately.
15. Avoid unnecessary agents/microservices.
16. Never invent institute-specific policies or facts.

### At the start of each phase, report
- Repository findings
- Reusable modules
- Gaps and risks
- Data/API changes
- UI workflows
- Security/privacy considerations
- Implementation plan
- Test plan and acceptance criteria

Then implement the approved phase. Do not stop after producing a plan.

### At the end of each phase, report
- Implemented workflows
- Files/modules changed
- Migrations and safe application steps
- Environment variables changed
- Local run commands
- Test/build/lint/type-check results
- Routes/screens to verify
- Known limitations and incomplete work
- Decisions needing institute confirmation
- Documentation updates

### Initial prompt for Claude Code

> Read `WellTalk_Product_Vision_and_Implementation_Roadmap.md` completely. First inspect the current repository and identify the actual technology stack, implemented modules, database, authentication, API structure, tests and deployment setup. Inspect Institute OS and AI CarryON codebases if available. Do not edit or delete anything during this initial audit.
>
> Produce a thorough but concise repository audit and proposed plan for Phase 0 and Phase 1. Identify reusable code, missing capabilities, risks, data model changes, role permissions and end-to-end workflows. Do not assume that features in the product document already exist. Do not invent WellTalk policies or workflows.
>
> Present the audit and plan and wait for my confirmation before changing code. Once approved, implement the phase as a complete, tested vertical workflow, not scaffolding or placeholder screens. Preserve existing data and avoid destructive database commands. At completion, report exactly what works, what is incomplete and how I can verify it.

---

## 14. Product decision log and open questions

Maintain a decision log containing decision, date, confirmer, reason, alternatives and implementation impact.

Priority questions:
1. Which current workflow causes the most friction?
2. How do teachers record and share feedback today?
3. Which activities are most common and valuable?
4. Are marks out of 10 used consistently, and for which activities?
5. Which learning outcomes should be tracked?
6. What practice should students do between classes?
7. What recordings may be collected and for how long?
8. Which information can students see?
9. What are the approved course, batch, duration, fee and location details?
10. Who owns and approves social content?
11. Which social accounts and API permissions are available?
12. What must the pilot prove to be worthwhile?

---

## 15. Definition of success

The product is successful when:
- Students receive useful feedback and know what to practise next.
- Teachers record and retrieve observations without extra burden.
- Teacher evaluation remains trusted and teacher-controlled.
- Students practise beyond class in ways connected to what they learn.
- Progress uses meaningful evidence, not unsupported AI scores.
- Core institute workflows become easier.
- Enquiry and promotion use approved, accurate information.
- The system is reliable, secure, accessible and affordable.
- Features remain because they create value, not because they appeared in a roadmap.

**Ultimate goal:** Build the right system for WellTalk — one that helps students grow, optimises teaching time and promotes the institute.
