import type { OperationalAlertRepositoryPort, MonitoringConfiguration } from '../ports/monitoring';
import type { TransactionalMailPort } from '../ports/transactional-mail.port';
import { monitoringChecks } from '../domain/monitoring';
import { MONITORING as M } from '../../config/monitoring';
import { ok } from '../../lib/result';
import { guardUseCase } from '../../lib/guard-use-case';
export class NotifyPlatformAnomaliesUseCase {
  constructor(
    private readonly repository: OperationalAlertRepositoryPort,
    private readonly mail: TransactionalMailPort,
    private readonly config: MonitoringConfiguration,
    private readonly appUrl: string,
  ) {}
  execute(now = new Date()) {
    return guardUseCase('Monitoring', 'notify', async () => {
      const state = await this.repository.state();
      if (!state.ok) return state;
      const { snapshot, settings } = state.value;
      if (!settings?.enabled) return ok(undefined);
      const critical = monitoringChecks(snapshot, this.config, now).filter(
        (check) => check.level === 'critical',
      );
      if (!critical.length) return ok(undefined);
      const key = `${M.ALERT_KEY_PREFIX}${now.toISOString().slice(0, M.DATE_PREFIX_LENGTH)}`;
      const claimed = await this.repository.claim(key);
      if (!claimed.ok) return claimed;
      if (!claimed.value) return ok(undefined);
      const sent = await this.mail.send({
        to: settings.email,
        subject: this.config.mailMode === 'test' ? M.TEST_SUBJECT : M.SUBJECT,
        idempotencyKey: key,
        text: [
          ...critical
            .slice(0, M.MAX_CHECKS_IN_MAIL)
            .map((check) => `${check.title} : ${check.detail}`),
          '',
          new URL(M.PATH, this.appUrl).href,
        ].join('\n'),
      });
      const stored = await this.repository.finish(claimed.value, sent.ok ? sent.value.id : null);
      return stored.ok ? (sent.ok ? ok(undefined) : sent) : stored;
    });
  }
}
