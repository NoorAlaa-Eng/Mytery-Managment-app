const prisma = require('../config/prisma');
const AppError = require('../utils/app-error');
const { toMoney, round2 } = require('../utils/serialize');
const { completionState } = require('./assignment-rules.service');

function summarise(assignment) {
  const feeAmount = toMoney(assignment.fee_amount);
  const payments = assignment.payments ?? [];
  const visits = assignment.visits ?? [];
  const paidAmount = round2(
    payments
      .filter((payment) => payment.payment_status === 'paid')
      .reduce((sum, payment) => sum + toMoney(payment.amount), 0)
  );
  const pendingAmount = round2(
    payments
      .filter((payment) => payment.payment_status === 'pending')
      .reduce((sum, payment) => sum + toMoney(payment.amount), 0)
  );

  const approvals = visits
    .flatMap((visit) =>
      (visit.reportreviews ?? [])
        .filter((review) => review.decision === 'approved')
        .map((review) => ({ visitId: visit.visit_id, reviewedAt: review.reviewed_at }))
    )
    .sort((a, b) => new Date(b.reviewedAt) - new Date(a.reviewedAt));

  const outstandingBalance = round2(Math.max(0, feeAmount - paidAmount));
  const availableToSchedule = round2(Math.max(0, feeAmount - paidAmount - pendingAmount));
  const completion = completionState(assignment);
  const completed = assignment.status === 'completed';

  return {
    assignmentId: assignment.assignment_id,
    status: assignment.status,
    feeAmount,
    paidAmount,
    pendingAmount,
    outstandingBalance,
    availableToSchedule,
    reportApproved: approvals.length > 0,
    approvedVisitId: approvals.length > 0 ? approvals[0].visitId : null,
    completed,
    allVisitsApproved: completion.eligible,
    completionBlockers: completion.blockers,
    eligibleForPayment: completed && completion.eligible && availableToSchedule > 0,
  };
}

async function getAssignmentFinance(assignmentId) {
  const assignment = await prisma.assignments.findUnique({
    where: { assignment_id: assignmentId },
    include: {
      visits: {
        include: {
          reportreviews: { select: { decision: true, reviewed_at: true, visit_id: true, review_round: true } },
        },
      },
      payments: true,
    },
  });

  if (!assignment) {
    throw new AppError(404, 'ASSIGNMENT_NOT_FOUND', 'The requested assignment does not exist.');
  }

  return summarise(assignment);
}

module.exports = { summarise, getAssignmentFinance };
