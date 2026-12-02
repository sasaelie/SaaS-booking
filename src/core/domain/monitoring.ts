import { MONITORING as M, MONITORING_COUNT_RULES } from '../../config/monitoring';
import { TIME } from '../../config/constants';
import type {
  MonitoringCheck,
  MonitoringConfiguration,
  MonitoringSnapshot,
} from '../ports/monitoring';
export function monitoringChecks(
  snapshot: MonitoringSnapshot,
  config: MonitoringConfiguration,
  now = new Date(),
): readonly MonitoringCheck[] {
  return [
    workerCheck(snapshot, config, now),
    ...MONITORING_COUNT_RULES.map((rule) =>
      countCheck(rule.code, rule.title, snapshot[rule.key], rule.label, rule.href, rule.level),
    ),
    ...configurationChecks(config),
  ];
}
function configurationChecks(config: MonitoringConfiguration): readonly MonitoringCheck[] {
  return [
    {
      code: 'MODE',
      title: 'Automatisation financière',
      level: config.jobsMode === 'all' ? 'info' : 'warning',
      detail:
        config.jobsMode === 'all'
          ? 'E-mails et traitements financiers autorisés.'
          : 'Les remboursements et rapprochements automatiques ne sont pas activés.',
      href: '/plateforme/operations',
    },
    {
      code: 'MAIL_MODE',
      title: 'Configuration d’envoi des e-mails',
      level: config.mailMode === 'disabled' ? 'warning' : 'info',
      detail:
        config.mailMode === 'disabled'
          ? 'L’envoi des e-mails est désactivé.'
          : config.mailMode === 'test'
            ? 'Mode TEST : seuls les destinataires autorisés peuvent recevoir les messages.'
            : 'Envoi réel configuré. Le journal indique les envois acceptés et les erreurs.',
      href: `${M.PATH}?category=MAIL`,
    },
  ];
}
function countCheck(
  code: string,
  title: string,
  count: number,
  label: string,
  href: string,
  level: MonitoringCheck['level'] = 'critical',
): MonitoringCheck {
  return {
    code,
    title,
    level: count ? level : 'info',
    detail: count ? `${count} ${label}.` : 'Aucune anomalie détectée.',
    href,
  };
}
function workerCheck(
  snapshot: MonitoringSnapshot,
  config: MonitoringConfiguration,
  now: Date,
): MonitoringCheck {
  if (!config.cronConfigured || config.jobsMode === 'disabled')
    return workerStatus('warning', 'Ordonnanceur non configuré ou traitements désactivés.');
  const run = snapshot.lastRun;
  if (!run)
    return workerStatus(
      'warning',
      'Aucun passage enregistré. Le fonctionnement reste à confirmer.',
    );
  const age = now.getTime() - run.startedAt.getTime();
  if (run.status === 'FAILED') return workerStatus('critical', 'Le dernier passage a échoué.');
  if (run.status === 'RUNNING' && age > M.STUCK_RUN_MINUTES * TIME.MINUTE_MS)
    return workerStatus(
      'critical',
      'Un passage semble interrompu ou bloqué depuis plus de quinze minutes.',
    );
  if (age > M.STALE_WORKER_HOURS * TIME.HOUR_MS)
    return workerStatus(
      'critical',
      'Aucun nouveau passage enregistré depuis plus de trente heures.',
    );
  return workerStatus(
    run.deferred ? 'warning' : 'info',
    run.status === 'RUNNING'
      ? 'Un passage est en cours.'
      : `${run.completed} tâche(s) terminée(s), ${run.deferred} à reprendre.`,
  );
}
function workerStatus(level: MonitoringCheck['level'], detail: string): MonitoringCheck {
  return {
    code: 'WORKER',
    title: 'Passage des traitements automatiques',
    href: M.PATH,
    level,
    detail,
  };
}
