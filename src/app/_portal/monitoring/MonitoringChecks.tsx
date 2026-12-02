import type { MonitoringCheck, OperationalRun } from '../../../core/ports/monitoring';
import { MONITORING as M } from '../../../config/monitoring';
import { StatusBadge } from '../StatusBadge';
import { PressableLink as Link } from '../../_ui/PressableLink';
import { portalDate } from '../date-label';
export function MonitoringChecks({
  checks,
  lastRun,
}: {
  readonly checks: readonly MonitoringCheck[];
  readonly lastRun: OperationalRun | null;
}) {
  const critical = checks.filter((check) => check.level === 'critical').length;
  const warning = checks.filter((check) => check.level === 'warning').length;
  return (
    <section className="portal-panel monitoring-checks" aria-labelledby="monitoring-checks-title">
      <div className="monitoring-section-heading">
        <h2 id="monitoring-checks-title">{M.CHECKS}</h2>
        <p>
          {critical} {M.CRITICAL.toLowerCase()} · {warning} {M.WARNING.toLowerCase()}
        </p>
      </div>
      <p className="portal-muted">
        {M.LAST_RUN} : {lastRun ? portalDate(lastRun.startedAt) : M.NOT_OBSERVED}
      </p>
      <MonitoringCheckList checks={checks.filter((check) => check.level !== 'info')} />
      <details className="portal-details">
        <summary>
          {M.NORMAL_CHECKS} ({checks.filter((check) => check.level === 'info').length})
        </summary>
        <MonitoringCheckList checks={checks.filter((check) => check.level === 'info')} />
      </details>
    </section>
  );
}

function MonitoringCheckList({ checks }: { readonly checks: readonly MonitoringCheck[] }) {
  return (
    <ul className="monitoring-list">
      {checks.map((check) => (
        <MonitoringCheckRow key={check.code} check={check} />
      ))}
    </ul>
  );
}
function MonitoringCheckRow({ check }: { readonly check: MonitoringCheck }) {
  return (
    <li>
      <div className="monitoring-row-title">
        <strong>{check.title}</strong>
        <StatusBadge
          status={{
            tone:
              check.level === 'critical' ? 'red' : check.level === 'warning' ? 'orange' : 'green',
            label:
              check.level === 'critical'
                ? M.CRITICAL
                : check.level === 'warning'
                  ? M.WARNING
                  : M.OK,
          }}
        />
      </div>
      <p className="portal-muted">{check.detail}</p>
      {check.level !== 'info' && check.href !== M.PATH ? (
        <Link className="portal-text-link" href={check.href}>
          {M.OPEN_TRACKING}
        </Link>
      ) : null}
    </li>
  );
}
