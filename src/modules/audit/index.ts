import { z } from "zod";
import type { TenantScope } from "@/db";
import { auditLogs } from "@/db/schema";

const entrySchema = z.strictObject({
  /** The membership of the person acting, or null for a script or scheduled job. */
  actorMembershipId: z.uuid().nullable(),
  /** For example `batch.created`. */
  action: z.string().regex(/^[a-z_]+(\.[a-z_]+)+$/),
  resourceType: z.string().regex(/^[a-z_]+$/),
  resourceId: z.uuid(),
  /** Field names only. The pattern refuses anything that looks like a value. */
  changedFields: z.array(z.string().regex(/^[a-z][a-z0-9_]*$/)).default([]),
  requestId: z.uuid().optional(),
});

export type AuditEntry = z.input<typeof entrySchema>;

/**
 * Takes the caller's scope, so the change and its record are saved together or not at all.
 * The institute comes from the scope; a caller cannot name another one.
 */
export async function writeAudit(scope: TenantScope, entry: AuditEntry) {
  await scope.tx
    .insert(auditLogs)
    .values({ ...entrySchema.parse(entry), tenantId: scope.tenantId });
}
