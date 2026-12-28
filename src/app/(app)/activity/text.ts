/** What each entry of the audit log means. A test fails when the code writes an action that is not here. */
export const ACTION_TEXT: Record<string, string> = {
  "institute.created": "Institute created",
  "person.created": "Person added",
  "person.imported": "Student imported",
  "person.changed": "Details changed",
  "invitation.created": "Invitation link made",
  "invitation.accepted": "Invitation accepted",
  "password_reset.link_created": "Reset link made",
  "password_reset.used": "Password reset",
  "password.changed": "Password changed",
  "access.removed": "Access removed",
  "access.restored": "Access given again",
  "two_factor.enabled": "Two-factor turned on",
  "two_factor.backup_codes_renewed": "New backup codes made",
  "two_factor.backup_code_used": "Signed in with a backup code",
  "two_factor.removed_by_script": "Two-factor removed on the server",
  "consent.given": "Parent's consent recorded",
  "consent.withdrawn": "Parent's consent withdrawn",
  "course.created": "Course added",
  "course.changed": "Course changed",
  "course.archived": "Course archived",
  "course.restored": "Course restored",
  "batch.created": "Batch added",
  "batch.changed": "Batch changed",
  "batch.archived": "Batch archived",
  "batch.restored": "Batch restored",
  "teacher_assignment.created": "Teacher added to a batch",
  "teacher_assignment.changed": "Teacher's dates changed",
  "teacher_assignment.ended": "Teacher's time in a batch ended",
  "enrollment.created": "Student added to a batch",
  "enrollment.changed": "Student's dates changed",
  "enrollment.ended": "Student's time in a batch ended",
  "enrollment.moved": "Student moved to this batch",
  "activity.created": "Speaking activity added",
  "activity.changed": "Speaking activity changed",
  "activity.status_changed": "Speaking activity moved on",
  "activity.people_changed": "Groups or people of an activity changed",
  "activity.archived": "Speaking activity archived",
  "activity.restored": "Speaking activity restored",
  "activity.deleted": "Speaking activity without notes deleted",
  "note.saved": "Teacher's note saved",
  "note.corrected": "Teacher's note corrected",
  "feedback.drafted": "Feedback draft written",
  "feedback.ai_drafted": "Feedback draft asked from AI",
  "feedback.shared": "Feedback approved and shared",
  "feedback.corrected": "Shared feedback changed",
  "feedback.rejected": "Feedback draft rejected",
};

const FIELD_TEXT: Record<string, string> = {
  course_id: "course",
  batch_id: "batch",
  guardian_name: "parent's name",
  guardian_phone: "parent's phone",
  starts_on: "first day",
  ends_on: "last day",
  ends_before: "last day",
  held_on: "day",
  max_mark: "highest mark",
};
/** Only for changes: a new record has every field, which says nothing. */
export const fieldsText = (action: string, fields: string[]) =>
  action.endsWith(".changed") && fields.length > 0
    ? fields
        .map((field) => FIELD_TEXT[field] ?? field.replaceAll("_", " "))
        .join(", ")
    : null;
