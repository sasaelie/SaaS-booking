import 'server-only';
import { runtime, type Runtime } from './runtime';
import { DrizzleRateLimit } from '../adapters/db/drizzle-rate-limit';
import { DrizzleTicketRecovery } from '../adapters/db/participant/ticket-recovery';
import { RequestTicketRecoveryUseCase } from '../core/use-cases/request-ticket-recovery.use-case';
import { TICKET_RECOVERY as RULES } from '../config/ticket-recovery';
import { ok } from '../lib/result';
export function ticketRecovery() {
  const app = runtime();
  return app.ok ? ok(assemble(app.value)) : app;
}
function assemble(app: Runtime) {
  return {
    request: new RequestTicketRecoveryUseCase(
      new DrizzleTicketRecovery(app.db),
      new DrizzleRateLimit(app.db, { max: RULES.SOURCE_MAX, windowSeconds: RULES.WINDOW_SECONDS }),
      new DrizzleRateLimit(app.db, { max: RULES.EMAIL_MAX, windowSeconds: RULES.WINDOW_SECONDS }),
    ),
    runner: app.runner,
  };
}
