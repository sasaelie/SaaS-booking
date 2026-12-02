'use client';
import { useMonitoringAlerts } from './use-monitoring-alerts';
import type { MonitoringSettings } from '../../../core/ports/monitoring';
import { MONITORING as M } from '../../../config/monitoring';
import { INPUT_LIMITS } from '../../../config/constants';
import { PortalField } from '../PortalField';
export function MonitoringAlertSettings({ settings }: { readonly settings: MonitoringSettings }) {
  const { pending, message, submit } = useMonitoringAlerts();
  return (
    <details className="portal-details monitoring-settings">
      <summary>{M.SETTINGS}</summary>
      <form className="portal-form" onSubmit={submit}>
        <p className="portal-muted">{M.SETTINGS_HINT}</p>
        <label className="portal-check">
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={settings.enabled}
            disabled={pending}
          />
          {M.ENABLE}
        </label>
        <PortalField
          label={M.RECIPIENT}
          hint={M.USE_ACCOUNT}
          name="email"
          type="email"
          defaultValue={settings.email}
          maxLength={INPUT_LIMITS.EMAIL_MAX}
          disabled={pending}
        />
        <button className="liquid-ice-button portal-button" disabled={pending}>
          {M.SAVE}
        </button>
        {message ? <p role="status">{message}</p> : null}
        <p className="portal-muted">{M.OUTAGE_NOTE}</p>
      </form>
    </details>
  );
}
