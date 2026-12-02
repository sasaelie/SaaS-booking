export const REFUND_STATES = {
  SUCCEEDED: 'SUCCEEDED',
  PENDING: 'PENDING',
  FAILED: 'FAILED',
} as const;
export type RefundState = (typeof REFUND_STATES)[keyof typeof REFUND_STATES];
export const REFUND_RULES = { SAFE_RETRY_HOURS: 23 } as const;
export const REFUND_UI = {
  LABEL: 'Remboursement',
  STATES: {
    REFUNDED: { tone: 'green', label: 'Remboursement effectué' },
    PENDING: { tone: 'orange', label: 'Remboursement en cours' },
    MANUAL_PENDING: { tone: 'orange', label: 'Remboursement manuel à effectuer' },
    MANUAL_DONE: { tone: 'green', label: 'Remboursement manuel enregistré' },
    FAILED: { tone: 'red', label: 'Remboursement à vérifier' },
  } satisfies Readonly<
    Record<string, { readonly tone: 'green' | 'orange' | 'red'; readonly label: string }>
  >,
} as const;
export const REFUND_EVENTS = {
  TYPES: ['refund.failed', 'refund.updated'],
  FAILED: ['failed', 'canceled'],
  SOURCE_PREFIX: 'refund:',
  REVERSAL_PREFIX: 'refund-reversal:',
  REVIEW_PREFIX: 'refund-review:',
  RECONCILE_PREFIX: 'financial-refund-failure:',
  REVERSAL_KIND: 'REFUND_REVERSAL',
} as const;
