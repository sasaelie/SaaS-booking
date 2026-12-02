import type { PortalIdentityPort } from '../../ports/portal-identity.port';
import type { MonitoringConfiguration, MonitoringRepositoryPort } from '../../ports/monitoring';
import { MonitoringFilterSchema, MonitoringSettingsSchema } from '../../validation/monitoring';
import { monitoringChecks } from '../../domain/monitoring';
import { withPortalActor } from './actor';
import { ERROR_CODES } from '../../../config/constants';
import { failure } from '../../../lib/errors';
import { ok } from '../../../lib/result';
export class MonitoringUseCase {
  constructor(
    private readonly identity: PortalIdentityPort,
    private readonly repository: MonitoringRepositoryPort,
    private readonly config: MonitoringConfiguration,
  ) {}
  read(raw: unknown) {
    return withPortalActor(this.identity, 'Monitoring', async (actor) => {
      const parsed = MonitoringFilterSchema.safeParse(raw);
      if (!parsed.success) return failure(ERROR_CODES.VALIDATION_FAILED, 'Monitoring', 'filter');
      const data = await this.repository.read(actor, parsed.data);
      return data.ok
        ? ok({
            ...data.value,
            checks: monitoringChecks(data.value.snapshot, this.config),
            checkedAt: new Date(),
          })
        : data;
    });
  }
  save(raw: unknown) {
    return withPortalActor(this.identity, 'Monitoring', async (actor) => {
      const parsed = MonitoringSettingsSchema.safeParse(raw);
      return parsed.success
        ? this.repository.saveSettings(actor, parsed.data)
        : failure(ERROR_CODES.VALIDATION_FAILED, 'Monitoring', 'settings');
    });
  }
}
