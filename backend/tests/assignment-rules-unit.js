/**
 * Unit checks for assignment completion and payment eligibility (no API, no database).
 *
 * Run: node tests/assignment-rules-unit.js
 * Prints one PASS/FAIL line per rule and exits non-zero on any failure.
 */

const assert = require('node:assert/strict');
const rules = require('../src/services/assignment-rules.service');
const finance = require('../src/services/finance.service');

const results = [];

function check(label, fn) {
  try {
    fn();
    results.push([true, label]);
  } catch (error) {
    results.push([false, `${label} -> ${error.message}`]);
  }
}

function visit(number, decisions) {
  return {
    visit_id: number,
    visit_number: number,
    reportreviews: decisions.map((decision, index) => ({
      decision,
      review_round: index + 1,
      reviewed_at: `2026-12-0${index + 1}T10:00:00.000Z`,
    })),
  };
}

function assignment({ status = 'in_progress', visits = [], fee = 1000, payments = [] } = {}) {
  return {
    assignment_id: 1,
    status,
    fee_amount: fee,
    visits,
    payments,
  };
}

check('an assignment without visits cannot be completed', () => {
  const state = rules.completionState(assignment());
  assert.equal(state.eligible, false);
  assert.equal(state.blockers[0].reason, 'no_visits');
});

check('a draft visit blocks completion', () => {
  const state = rules.completionState(assignment({ visits: [visit(1, [])] }));
  assert.equal(state.eligible, false);
  assert.equal(state.blockers[0].reason, 'not_reviewed');
});

check('a correction request blocks completion', () => {
  const state = rules.completionState(assignment({ visits: [visit(1, ['correction_required'])] }));
  assert.equal(state.eligible, false);
  assert.equal(state.blockers[0].reason, 'correction_required');
});

check('a rejected visit blocks completion', () => {
  const state = rules.completionState(assignment({ visits: [visit(1, ['rejected'])] }));
  assert.equal(state.eligible, false);
  assert.equal(state.blockers[0].reason, 'rejected');
});

check('one unapproved visit blocks completion of a multi-visit assignment', () => {
  const state = rules.completionState(
    assignment({ visits: [visit(1, ['approved']), visit(2, ['correction_required'])] })
  );
  assert.equal(state.eligible, false);
  assert.equal(state.blockers.length, 1);
  assert.equal(state.blockers[0].visitNumber, 2);
});

check('the latest review round decides whether a corrected visit is approved', () => {
  const state = rules.completionState(
    assignment({ visits: [visit(1, ['correction_required', 'approved'])] })
  );
  assert.equal(state.eligible, true);
});

check('every approved visit makes the assignment completable', () => {
  const state = rules.completionState(
    assignment({ visits: [visit(1, ['approved']), visit(2, ['approved'])] })
  );
  assert.equal(state.eligible, true);
  assert.deepEqual(state.blockers, []);
});

check('payment eligibility needs a completed assignment', () => {
  const summary = finance.summarise(
    assignment({ status: 'in_progress', visits: [visit(1, ['approved'])] })
  );
  assert.equal(summary.reportApproved, true);
  assert.equal(summary.completed, false);
  assert.equal(summary.allVisitsApproved, true);
  assert.equal(summary.eligibleForPayment, false);
});

check('payment eligibility needs every visit approved', () => {
  const summary = finance.summarise(
    assignment({
      status: 'completed',
      visits: [visit(1, ['approved']), visit(2, ['correction_required'])],
    })
  );
  assert.equal(summary.completed, true);
  assert.equal(summary.allVisitsApproved, false);
  assert.equal(summary.eligibleForPayment, false);
});

check('a completed fully approved assignment with a balance is payable', () => {
  const summary = finance.summarise(
    assignment({
      status: 'completed',
      visits: [visit(1, ['approved'])],
      payments: [
        { amount: 200, payment_status: 'paid' },
        { amount: 100, payment_status: 'pending' },
      ],
    })
  );
  assert.equal(summary.eligibleForPayment, true);
  assert.equal(summary.availableToSchedule, 700);
});

check('a fully paid assignment is not payable again', () => {
  const summary = finance.summarise(
    assignment({
      status: 'completed',
      visits: [visit(1, ['approved'])],
      payments: [{ amount: 1000, payment_status: 'paid' }],
    })
  );
  assert.equal(summary.eligibleForPayment, false);
  assert.equal(summary.availableToSchedule, 0);
});

for (const [passed, label] of results) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
}

const failed = results.filter((row) => !row[0]);
console.log('');
console.log(`RESULT: ${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
