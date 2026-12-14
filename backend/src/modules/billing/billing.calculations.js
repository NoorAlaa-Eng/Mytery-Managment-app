/**
 * Pure financial calculations for client billing.
 *
 * Kept free of Prisma and Express so the rules can be unit-tested and explained on their
 * own (tests/billing-unit.js). Every money value is a number rounded half-up to two
 * decimals, matching DECIMAL(12,2) in MySQL.
 */

function toAmount(value) {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function round2(value) {
  // Number.EPSILON guards the classic 1.005 -> 1.00 binary rounding surprise.
  return Math.round((toAmount(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Line total for an invoice item. The quantity may be fractional (per-visit billing of
 * 2.5 visits), the unit price may be zero for a complimentary line, never negative.
 */
function lineTotal(quantity, unitPrice) {
  const qty = toAmount(quantity);
  const price = toAmount(unitPrice);
  if (!(qty > 0)) throw new Error('quantity must be greater than zero');
  if (price < 0) throw new Error('unit price must not be negative');
  return round2(qty * price);
}

/**
 * Invoice state shown in the interface.
 *
 * Only draft/issued/void are stored. Everything else is derived so the badge can never
 * disagree with the money:
 *   draft | issued | partially_paid | paid | overdue | void
 * A fully paid invoice is 'paid' even when its due date has passed; an issued invoice
 * past its due date with money still outstanding is 'overdue', not 'partially_paid'.
 */
function deriveInvoiceState({ documentStatus, invoiceTotal, paidTotal, dueDate, today = new Date() }) {
  const total = round2(invoiceTotal);
  const paid = round2(paidTotal);

  if (documentStatus === 'draft') return 'draft';
  if (documentStatus === 'void') return 'void';
  if (documentStatus !== 'issued') return 'draft';
  if (total > 0 && paid >= total) return 'paid';

  const due = dueDate ? new Date(dueDate) : null;
  const reference = new Date(today);
  reference.setHours(0, 0, 0, 0);
  if (due && due < reference) return 'overdue';

  return paid > 0 ? 'partially_paid' : 'issued';
}

/** Days past the due date for an invoice that is still short; 0 otherwise. */
function daysOverdue({ documentStatus, invoiceTotal, paidTotal, dueDate, today = new Date() }) {
  if (documentStatus !== 'issued') return 0;
  if (round2(paidTotal) >= round2(invoiceTotal)) return 0;
  if (!dueDate) return 0;
  const reference = new Date(today);
  reference.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  if (due >= reference) return 0;
  return Math.round((reference.getTime() - due.getTime()) / 86_400_000);
}

/** Standard receivables ageing buckets, based on days past due. */
function ageingBucket(days) {
  if (!days || days <= 0) return 'current';
  if (days <= 30) return '1-30';
  if (days <= 60) return '31-60';
  return '61+';
}

const AGEING_BUCKETS = ['current', '1-30', '31-60', '61+'];

/**
 * Checks a payment allocation plan before anything is written.
 *
 * A receipt is always applied in full, so there is no unapplied balance to carry:
 *   * every allocation must be positive,
 *   * an allocation may not exceed the invoice balance,
 *   * the lines must add up to exactly the amount received,
 *   * one invoice may appear once.
 * Rounding happens per line and the total is re-checked after rounding.
 */
function planAllocations(paymentAvailable, allocations, balancesByInvoice = null) {
  const available = round2(paymentAvailable);
  if (!(available > 0)) throw new Error('the payment amount must be greater than zero');

  const seen = new Set();
  const lines = allocations.map((line) => {
    const invoiceId = Number(line.invoiceId);
    const amount = round2(line.amount);
    if (!Number.isInteger(invoiceId) || invoiceId <= 0) throw new Error('invoice id must be a positive integer');
    if (!(amount > 0)) throw new Error('an allocation must be greater than zero');
    if (seen.has(invoiceId)) throw new Error(`invoice ${invoiceId} appears twice`);
    seen.add(invoiceId);
    if (balancesByInvoice && balancesByInvoice.has(invoiceId) && amount > round2(balancesByInvoice.get(invoiceId))) {
      throw new Error(`invoice ${invoiceId} cannot receive more than its outstanding balance`);
    }
    return { invoiceId, amount };
  });

  if (lines.length === 0) throw new Error('provide at least one allocation');

  const total = round2(lines.reduce((sum, line) => sum + line.amount, 0));
  if (total !== available) {
    throw new Error('the allocations must add up to the amount received');
  }
  return { lines, total };
}

/**
 * Spreads an invoice's paid amount over its items in proportion to their value, so the
 * revenue of a multi-campaign invoice can be attributed without double counting.
 * The last item absorbs the rounding remainder so the parts always add up exactly.
 */
function attributeCollected(invoiceTotal, paidTotal, items) {
  const total = round2(invoiceTotal);
  const paid = round2(paidTotal);
  if (!(total > 0) || paid <= 0) {
    return items.map((item) => ({ ...item, collected: 0 }));
  }

  let attributed = 0;
  return items.map((item, index) => {
    const isLast = index === items.length - 1;
    const share = isLast ? round2(paid - attributed) : round2((paid * round2(item.lineTotal)) / total);
    attributed = round2(attributed + share);
    return { ...item, collected: share };
  });
}

/** Gross campaign margin. Not profit: operating expenses are outside the system. */
function grossMargin(revenue, cost) {
  return round2(round2(revenue) - round2(cost));
}

module.exports = {
  toAmount,
  round2,
  lineTotal,
  deriveInvoiceState,
  daysOverdue,
  ageingBucket,
  AGEING_BUCKETS,
  planAllocations,
  attributeCollected,
  grossMargin,
};
