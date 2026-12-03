import type { Bill } from './types';

// A copied presidential action or an older Act in the title does not enact this row.
export function isEnactedBill(bill: Pick<Bill, 'billStatus'>): boolean {
  return /^republic act\s+(?:no[.:]?\s*)?(?:ra\s*)?\d+\s+enacted\b/i.test(bill.billStatus.trim());
}
