import type { PlatformOperation } from '../../core/ports/platform-monitoring';
import { ADMIN, ADMIN_JOBS } from '../../config/administration';
import { ERROR_CODES } from '../../config/constants';
import { portalDate } from './date-label';
import { StatusBadge } from './StatusBadge';
import { TRANSACTIONAL_MAIL as M } from '../../config/transactional-mail';
export function PlatformOperationCards({
  entries,
}: {
  readonly entries: readonly PlatformOperation[];
}) {
  return (
    <div className="portal-list portal-panel portal-record-list">
      {entries.map((entry) => (
        <article key={entry.id} className="administration-entry administration-compact-row">
          <div className="administration-entry-heading">
            <strong>{entry.organizationName}</strong>
            <StatusBadge status={operationStatus(entry)} />
          </div>
          <h2>{ADMIN_JOBS[entry.type] ?? ADMIN.ERROR}</h2>
          <details className="administration-row-details">
            <summary>
              {ADMIN.ATTEMPTS} : {entry.attempts} · {ADMIN.NEXT} : {nextAttempt(entry)}
            </summary>
            <dl>
              <dt>{ADMIN.ATTEMPTS}</dt>
              <dd>{entry.attempts}</dd>
              <dt>{ADMIN.CREATED}</dt>
              <dd>{portalDate(entry.createdAt)}</dd>
              <dt>{ADMIN.NEXT}</dt>
              <dd>{nextAttempt(entry)}</dd>
            </dl>
            <p className="portal-muted">{errorLabel(entry.lastError)}</p>
          </details>
        </article>
      ))}
    </div>
  );
}
function errorLabel(code: string | null) {
  if (!code) return ADMIN.NO_ERROR;
  if (code === ERROR_CODES.CONFIGURATION_ERROR) return ADMIN.CONFIG_ERROR;
  if (code === ERROR_CODES.PAYMENT_PROVIDER_ERROR) return ADMIN.PROVIDER_ERROR;
  if (code === M.RETRY_STOP_ERROR) return M.REVIEW_HINT;
  return ADMIN.ERROR;
}
function operationStatus(entry: PlatformOperation) {
  return {
    tone:
      entry.attempts || entry.lastError === M.RETRY_STOP_ERROR
        ? ('red' as const)
        : ('orange' as const),
    label:
      entry.lastError === M.RETRY_STOP_ERROR
        ? M.REVIEW_LABEL
        : entry.attempts
          ? ADMIN.RETRY
          : ADMIN.PENDING,
  };
}
function nextAttempt(entry: PlatformOperation) {
  return entry.lastError === M.RETRY_STOP_ERROR ? M.REVIEW_NEXT : portalDate(entry.availableAt);
}
