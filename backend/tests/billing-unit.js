/**
 * Unit checks for the client-billing calculations (no API, no database).
 *
 * Run: node tests/billing-unit.js
 * Prints one PASS/FAIL line per rule and exits non-zero on any failure.
 */

const assert = require('node:assert/strict');
const calc = require('../src/modules/billing/billing.calculations');

const results = [];

function check(label, fn) {
  try {
    fn();
    results.push([true, label]);
  } catch (error) {
    results.push([false, `${label} -> ${error.message}`]);
  }
}

const TODAY = new Date('2026-12-11T09:00:00.000Z');

check('line totals are quantity x unit price rounded to two decimals', () => {
  assert.equal(calc.lineTotal(2, 1750), 3500);
  assert.equal(calc.lineTotal(2.5, 1750), 4375);
  assert.equal(calc.lineTotal(1, 0), 0);
  assert.equal(calc.lineTotal(3, 0.1), 0.3);
  assert.equal(calc.lineTotal(1.005, 100), 100.5);
});

check('line totals reject a zero/negative quantity and a negative price', () => {
  assert.throws(() => calc.lineTotal(0, 100), /quantity/);
  assert.throws(() => calc.lineTotal(-1, 100), /quantity/);
  assert.throws(() => calc.lineTotal(1, -0.01), /unit price/);
});

check('a draft invoice is never a receivable', () => {
  assert.equal(
    calc.deriveInvoiceState({ documentStatus: 'draft', invoiceTotal: 1600, paidTotal: 0, dueDate: null, today: TODAY }),
    'draft'
  );
});

check('an issued invoice with nothing received is issued, then overdue after its due date', () => {
  assert.equal(
    calc.deriveInvoiceState({ documentStatus: 'issued', invoiceTotal: 3000, paidTotal: 0, dueDate: '2026-12-20', today: TODAY }),
    'issued'
  );
  assert.equal(
    calc.deriveInvoiceState({ documentStatus: 'issued', invoiceTotal: 3000, paidTotal: 0, dueDate: '2026-12-08', today: TODAY }),
    'overdue'
  );
});

check('a partially paid invoice is partially_paid until its due date, then overdue', () => {
  assert.equal(
    calc.deriveInvoiceState({ documentStatus: 'issued', invoiceTotal: 6300, paidTotal: 3000, dueDate: '2027-01-01', today: TODAY }),
    'partially_paid'
  );
  assert.equal(
    calc.deriveInvoiceState({ documentStatus: 'issued', invoiceTotal: 3000, paidTotal: 1200, dueDate: '2026-12-08', today: TODAY }),
    'overdue'
  );
});

check('a fully paid invoice is paid even when its due date has passed', () => {
  assert.equal(
    calc.deriveInvoiceState({ documentStatus: 'issued', invoiceTotal: 3500, paidTotal: 3500, dueDate: '2026-12-01', today: TODAY }),
    'paid'
  );
});

check('a void invoice stays void whatever the money shows', () => {
  assert.equal(
    calc.deriveInvoiceState({ documentStatus: 'void', invoiceTotal: 1200, paidTotal: 0, dueDate: '2026-12-18', today: TODAY }),
    'void'
  );
});

check('days overdue counts calendar days past the due date only when money is short', () => {
  assert.equal(
    calc.daysOverdue({ documentStatus: 'issued', invoiceTotal: 3000, paidTotal: 1200, dueDate: '2026-12-08', today: TODAY }),
    3
  );
  assert.equal(
    calc.daysOverdue({ documentStatus: 'issued', invoiceTotal: 3000, paidTotal: 3000, dueDate: '2026-12-08', today: TODAY }),
    0
  );
  assert.equal(
    calc.daysOverdue({ documentStatus: 'issued', invoiceTotal: 3000, paidTotal: 0, dueDate: '2027-01-08', today: TODAY }),
    0
  );
});

check('ageing buckets follow the standard 30/60 boundary', () => {
  assert.equal(calc.ageingBucket(0), 'current');
  assert.equal(calc.ageingBucket(1), '1-30');
  assert.equal(calc.ageingBucket(30), '1-30');
  assert.equal(calc.ageingBucket(31), '31-60');
  assert.equal(calc.ageingBucket(60), '31-60');
  assert.equal(calc.ageingBucket(61), '61+');
  assert.deepEqual(calc.AGEING_BUCKETS, ['current', '1-30', '31-60', '61+']);
});

check('an allocation plan splits one receipt across invoices', () => {
  const plan = calc.planAllocations(2700, [
    { invoiceId: 3, amount: 1200 },
    { invoiceId: 4, amount: 1500 },
  ]);
  assert.equal(plan.total, 2700);
  assert.deepEqual(plan.lines, [
    { invoiceId: 3, amount: 1200 },
    { invoiceId: 4, amount: 1500 },
  ]);
});

check('an allocation plan refuses a zero, negative or duplicated line', () => {
  assert.throws(() => calc.planAllocations(100, [{ invoiceId: 1, amount: 0 }]), /greater than zero/);
  assert.throws(() => calc.planAllocations(100, [{ invoiceId: 1, amount: -5 }]), /greater than zero/);
  assert.throws(
    () => calc.planAllocations(100, [{ invoiceId: 1, amount: 10 }, { invoiceId: 1, amount: 10 }]),
    /appears twice/
  );
});

check('an allocation plan must apply the whole receipt', () => {
  assert.throws(
    () => calc.planAllocations(100, [{ invoiceId: 1, amount: 60 }]),
    /add up to the amount received/
  );
  assert.throws(
    () => calc.planAllocations(100, [{ invoiceId: 1, amount: 120 }]),
    /add up to the amount received/
  );
  assert.doesNotThrow(() => calc.planAllocations(100, [{ invoiceId: 1, amount: 100 }]));
});

check('an allocation plan never exceeds an invoice balance', () => {
  const balances = new Map([[1, 500], [2, 200]]);
  assert.throws(
    () => calc.planAllocations(600, [{ invoiceId: 1, amount: 600 }], balances),
    /outstanding balance/
  );
  assert.throws(
    () => calc.planAllocations(500, [{ invoiceId: 1, amount: 200 }, { invoiceId: 2, amount: 300 }], balances),
    /outstanding balance/
  );
  assert.doesNotThrow(() =>
    calc.planAllocations(600, [{ invoiceId: 1, amount: 400 }, { invoiceId: 2, amount: 200 }], balances)
  );
});

check('a receipt of zero cannot be allocated', () => {
  assert.throws(() => calc.planAllocations(0, [{ invoiceId: 1, amount: 10 }]), /greater than zero/);
});

check('collected revenue is attributed to invoice items in proportion to their value', () => {
  const items = [
    { campaignId: 1, lineTotal: 4500 },
    { campaignId: 2, lineTotal: 1800 },
  ];
  const attributed = calc.attributeCollected(6300, 3000, items);
  assert.equal(attributed[0].collected, 2142.86);
  assert.equal(attributed[1].collected, 857.14);
  const total = calc.round2(attributed.reduce((sum, item) => sum + item.collected, 0));
  assert.equal(total, 3000);
});

check('the last item absorbs the rounding remainder so the parts match the payment', () => {
  const items = [
    { campaignId: 1, lineTotal: 1000 },
    { campaignId: 2, lineTotal: 1000 },
    { campaignId: 3, lineTotal: 1000 },
  ];
  const attributed = calc.attributeCollected(3000, 1000, items);
  const total = calc.round2(attributed.reduce((sum, item) => sum + item.collected, 0));
  assert.equal(total, 1000);
  assert.deepEqual(attributed.map((item) => item.collected), [333.33, 333.33, 333.34]);
});

check('an unpaid invoice attributes nothing to its items', () => {
  const attributed = calc.attributeCollected(2000, 0, [{ campaignId: 1, lineTotal: 2000 }]);
  assert.equal(attributed[0].collected, 0);
});

check('general items stay unattributed because they carry no campaign id', () => {
  const items = [
    { campaignId: 9, lineTotal: 1500 },
    { campaignId: null, lineTotal: 500 },
  ];
  const attributed = calc.attributeCollected(2000, 1500, items);
  assert.equal(attributed[0].collected, 1125);
  assert.equal(attributed[1].collected, 375);
  assert.equal(attributed[1].campaignId, null);
});

check('gross campaign margin is revenue minus shopper cost, and may be negative', () => {
  assert.equal(calc.grossMargin(9200, 9300), -100);
  assert.equal(calc.grossMargin(3500, 1500), 2000);
  assert.equal(calc.grossMargin(0, 800), -800);
});

for (const [passed, label] of results) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
}
console.log('');
console.log(`RESULT: ${results.filter((row) => row[0]).length} passed, ${results.filter((row) => !row[0]).length} failed`);
process.exit(results.some((row) => !row[0]) ? 1 : 0);
