import { z } from 'zod';
import { MONITORING as M } from '../../config/monitoring';
import { SAAS, INPUT_LIMITS } from '../../config/constants';
export const MonitoringFilterSchema = z.object({
  page: z.coerce.number().int().min(1).max(M.PAGE_MAX).default(1),
  pageSize: z.literal(M.PAGE_SIZE).default(M.PAGE_SIZE),
  days: z.coerce
    .number()
    .refine((value) => M.PERIOD_DAYS.some((days) => days === value))
    .default(M.PERIOD_DAYS[0]),
  category: z.enum(['', ...M.CATEGORIES]).default(''),
  level: z.enum(['', ...M.LEVELS]).default(''),
  search: z.string().trim().max(SAAS.SEARCH_MAX).default(''),
});
export const MonitoringSettingsSchema = z.object({
  enabled: z.boolean(),
  email: z.union([z.literal(''), z.email().max(INPUT_LIMITS.EMAIL_MAX)]),
});
export type MonitoringFilter = z.infer<typeof MonitoringFilterSchema>;
export type MonitoringSettingsInput = z.infer<typeof MonitoringSettingsSchema>;
