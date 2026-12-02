import { z } from 'zod';
import { INPUT_LIMITS } from '../../config/constants';
export const TicketRecoverySchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(INPUT_LIMITS.EMAIL_MAX)),
  organizationSlug: z
    .string()
    .trim()
    .max(INPUT_LIMITS.KEY_MAX)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
});
export type TicketRecoveryInput = z.output<typeof TicketRecoverySchema>;
export const TicketRecoveryResponseSchema = z.object({ success: z.literal(true) });
