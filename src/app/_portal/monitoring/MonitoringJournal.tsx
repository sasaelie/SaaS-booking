import type { MonitoringEvent } from '../../../core/ports/monitoring';
import { MONITORING as M } from '../../../config/monitoring';
import { ADMIN_ACTIONS, ADMIN_JOBS, ADMIN } from '../../../config/administration';
import { StatusBadge } from '../StatusBadge';
import { portalDate } from '../date-label';
const labels: Readonly<Record<string, string>> = M.EVENT_LABELS;
export function MonitoringJournal({ entries }: { readonly entries: readonly MonitoringEvent[] }) {
  if (!entries.length) return <p className="portal-muted">{M.EMPTY}</p>;
  return (
    <ol className="monitoring-list monitoring-journal">
      {entries.map((entry) => (
        <JournalRow key={entry.id} entry={entry} />
      ))}
    </ol>
  );
}

function JournalRow({ entry }: { readonly entry: MonitoringEvent }) {
  return (
    <li>
      <div className="monitoring-row-title">
        <strong>{labels[entry.code] ?? ADMIN_ACTIONS[entry.code] ?? ADMIN.UNKNOWN_ACTION}</strong>
        <StatusBadge
          status={{
            tone:
              entry.level === 'critical' ? 'red' : entry.level === 'warning' ? 'orange' : 'neutral',
            label:
              entry.level === 'critical'
                ? M.CRITICAL
                : entry.level === 'warning'
                  ? M.WARNING
                  : M.INFO,
          }}
        />
      </div>
      <p>
        {entry.type ? `${ADMIN_JOBS[entry.type] ?? ADMIN.ERROR} · ` : ''}
        {entry.organizationName ?? M.PLATFORM}
      </p>
      <p className="portal-muted">
        <time dateTime={new Date(entry.occurredAt).toISOString()}>
          {portalDate(entry.occurredAt)}
        </time>{' '}
        · {M.CATEGORY_LABELS[entry.category]}
      </p>
    </li>
  );
}
