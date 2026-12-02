import type { MonitoringPage } from '../../../core/ports/monitoring';
import { MONITORING as M } from '../../../config/monitoring';
import { MonitoringFilter, type MonitoringSearch } from './MonitoringFilter';
import { MonitoringJournal } from './MonitoringJournal';
import { AdministrationPagination } from '../AdministrationPagination';
import { PressableLink as Link } from '../../_ui/PressableLink';
export function MonitoringEvents({
  data,
  filter,
}: {
  readonly data: MonitoringPage;
  readonly filter: MonitoringSearch;
}) {
  return (
    <section className="portal-panel monitoring-events" aria-labelledby="monitoring-journal-title">
      <h2 id="monitoring-journal-title">{filter.category === 'MAIL' ? M.EMAILS : M.JOURNAL}</h2>
      <p className="portal-muted">{filter.category === 'MAIL' ? M.EMAIL_HINT : M.JOURNAL_HINT}</p>
      <nav className="portal-inline-links" aria-label={M.JOURNAL}>
        <Link href={M.PATH} aria-current={!filter.category ? 'page' : undefined}>
          {M.ALL}
        </Link>
        <Link
          href={`${M.PATH}?category=MAIL`}
          aria-current={filter.category === 'MAIL' ? 'page' : undefined}
        >
          {M.EMAILS}
        </Link>
      </nav>
      <MonitoringFilter filter={filter} />
      <MonitoringJournal entries={data.entries} />
      <AdministrationPagination
        page={data.page}
        total={data.total}
        path={M.PATH}
        filter={{ ...filter, pageSize: String(data.pageSize) }}
      />
    </section>
  );
}
