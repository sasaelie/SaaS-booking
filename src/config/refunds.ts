export const REFUND_STATES = {
  SUCCEEDED: 'SUCCEEDED',
  PENDING: 'PENDING',
  FAILED: 'FAILED',
} as const;
export type RefundState = (typeof REFUND_STATES)[keyof typeof REFUND_STATES];
export const REFUND_RULES = { SAFE_RETRY_HOURS: 23 } as const;
export const REFUND_EVENTS = {
  TYPES: ['refund.failed', 'refund.updated'],
  FAILED: ['failed', 'canceled'],
  SOURCE_PREFIX: 'refund:',
  REVERSAL_PREFIX: 'refund-reversal:',
  REVIEW_PREFIX: 'refund-review:',
  RECONCILE_PREFIX: 'financial-refund-failure:',
  REVERSAL_KIND: 'REFUND_REVERSAL',
} as const;
