DROP TRIGGER guardian_consents_no_truncate ON "guardian_consents";
DROP TRIGGER guardian_consents_append_only ON "guardian_consents";
DROP FUNCTION guardian_consents_refuse_change();
REVOKE ALL ON "guardian_consents" FROM welltalk_app;
ALTER TABLE "guardian_consents" NO FORCE ROW LEVEL SECURITY;
