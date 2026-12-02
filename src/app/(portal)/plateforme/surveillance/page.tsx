import { headers } from 'next/headers';
import { portal } from '../../../../composition/portal';
import { MONITORING as M } from '../../../../config/monitoring';
import { PLATFORM_UI, ERROR_CODES } from '../../../../config/constants';
import { PortalHeading } from '../../../_portal/PortalHeading';
import { PortalError } from '../../../_portal/PortalError';
import { MonitoringChecks } from '../../../_portal/monitoring/MonitoringChecks';
import type { MonitoringSearch } from '../../../_portal/monitoring/MonitoringFilter';
import { MonitoringEvents } from '../../../_portal/monitoring/MonitoringEvents';
import { MonitoringAlertSettings } from '../../../_portal/monitoring/MonitoringAlertSettings';
import { portalDate } from '../../../_portal/date-label';
import './monitoring.css';
export default async function Page({
  searchParams,
}: {
  readonly searchParams: Promise<MonitoringSearch>;
}) {
  const filter = await searchParams;
  const services = portal(new Headers(await headers()));
  const result = services.ok ? await services.value.monitoring.read(filter) : services;
  if (!result.ok)
    return (
      <PortalError
        message={
          result.error.code === ERROR_CODES.UNAUTHORIZED ||
          result.error.code === ERROR_CODES.MFA_REQUIRED
            ? PLATFORM_UI.DENIED
            : M.UNAVAILABLE
        }
      />
    );
  const data = result.value;
  return (
    <>
      <PortalHeading title={M.TITLE} description={M.HINT} />
      <p className="portal-muted">
        {M.CHECKED} {portalDate(data.checkedAt)}
      </p>
      <MonitoringChecks checks={data.checks} lastRun={data.snapshot.lastRun} />
      <MonitoringAlertSettings settings={data.settings} />
      <MonitoringEvents data={data} filter={filter} />
    </>
  );
}
