import { MONITORING as M } from '../../../config/monitoring';
import { PortalField } from '../PortalField';
import { PortalSelect } from '../PortalSelect';
export type MonitoringSearch = Partial<
  Record<'page' | 'days' | 'category' | 'level' | 'search', string>
>;
export function MonitoringFilter({ filter }: { readonly filter: MonitoringSearch }) {
  return (
    <form className="monitoring-filters" action={M.PATH}>
      <PortalField label={M.SEARCH} name="search" defaultValue={filter.search ?? ''} />
      <PortalSelect label={M.CATEGORY} name="category" defaultValue={filter.category ?? ''}>
        <option value="">{M.ALL}</option>
        {M.CATEGORIES.map((value) => (
          <option key={value} value={value}>
            {M.CATEGORY_LABELS[value]}
          </option>
        ))}
      </PortalSelect>
      <PortalSelect label={M.LEVEL} name="level" defaultValue={filter.level ?? ''}>
        <option value="">{M.ALL_LEVELS}</option>
        <option value="critical">{M.CRITICAL}</option>
        <option value="warning">{M.WARNING}</option>
        <option value="info">{M.INFO}</option>
      </PortalSelect>
      <PortalSelect
        label={M.PERIOD}
        name="days"
        defaultValue={filter.days ?? String(M.PERIOD_DAYS[0])}
      >
        {M.PERIOD_DAYS.map((days) => (
          <option key={days} value={days}>
            {days} derniers jours
          </option>
        ))}
      </PortalSelect>
      <button className="liquid-ice-button portal-button">{M.FILTER}</button>
    </form>
  );
}
