const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toDateOnly, toIsoString, toNumber, round2 } = require('../../utils/serialize');
const finance = require('../../services/finance.service');
const auditService = require('../../services/audit.service');

const paymentInclude = {
  assignments: {
    select: {
      assignment_id: true,
      status: true,
      fee_amount: true,
      deadline: true,
      shoppers: { select: { shopper_id: true, full_name: true } },
      campaignbranches: {
        select: {
          campaigns: { select: { campaign_id: true, campaign_name: true, status: true } },
          branches: { select: { branch_name: true, brands: { select: { brand_name: true } } } },
        },
      },
    },
  },
};

function mapPayment(payment) {
  return {
    paymentId: payment.payment_id,
    assignmentId: payment.assignments.assignment_id,
    assignmentStatus: payment.assignments.status,
    amount: toNumber(payment.amount),
    paymentStatus: payment.payment_status,
    paymentMethod: payment.payment_method,
    paymentDate: toIsoString(payment.payment_date),
    transactionReference: payment.transaction_reference,
    campaignId: payment.assignments.campaignbranches.campaigns.campaign_id,
    campaignName: payment.assignments.campaignbranches.campaigns.campaign_name,
    brandName: payment.assignments.campaignbranches.branches.brands.brand_name,
    branchName: payment.assignments.campaignbranches.branches.branch_name,
    shopperId: payment.assignments.shoppers.shopper_id,
    shopperName: payment.assignments.shoppers.full_name,
    feeAmount: toNumber(payment.assignments.fee_amount),
    deadline: toDateOnly(payment.assignments.deadline),
  };
}

async function list({ assignmentId, campaignId, shopperId, status, search, skip, take }) {
  const where = {
    ...(assignmentId ? { assignment_id: assignmentId } : {}),
    ...(status ? { payment_status: status } : {}),
    ...(campaignId || shopperId
      ? {
          assignments: {
            ...(shopperId ? { shopper_id: shopperId } : {}),
            ...(campaignId ? { campaignbranches: { campaign_id: campaignId } } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { transaction_reference: { contains: search } },
            { assignments: { shoppers: { full_name: { contains: search } } } },
            { assignments: { campaignbranches: { campaigns: { campaign_name: { contains: search } } } } },
            { assignments: { campaignbranches: { branches: { branch_name: { contains: search } } } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.payments.count({ where }),
    prisma.payments.findMany({
      where,
      orderBy: [{ payment_id: 'desc' }],
      skip,
      take,
      include: paymentInclude,
    }),
  ]);

  return { total, items: rows.map(mapPayment) };
}

async function getById(paymentId) {
  const payment = await prisma.payments.findUnique({
    where: { payment_id: paymentId },
    include: paymentInclude,
  });
  if (!payment) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'The requested payment does not exist.');
  }
  return mapPayment(payment);
}

async function create(payload, audit) {
  const summary = await finance.getAssignmentFinance(payload.assignmentId);
  const status = payload.paymentStatus ?? 'pending';

  if (!summary.reportApproved) {
    throw new AppError(
      409,
      'PAYMENT_NOT_ELIGIBLE',
      'This assignment has no approved report yet, so a payment cannot be recorded or scheduled.'
    );
  }

  if (!summary.allVisitsApproved) {
    throw new AppError(
      409,
      'ASSIGNMENT_VISITS_NOT_APPROVED',
      'Every visit on this assignment must have an approved review before a payment can be recorded.',
      { blockers: summary.completionBlockers }
    );
  }

  if (!summary.completed) {
    throw new AppError(
      409,
      'ASSIGNMENT_NOT_COMPLETED',
      'Complete the assignment before recording a payment against it.',
      { assignmentStatus: summary.status }
    );
  }

  if (round2(payload.amount) > summary.availableToSchedule) {
    throw new AppError(
      422,
      'PAYMENT_EXCEEDS_FEE',
      'The amount exceeds what is still available on the assignment fee.',
      { feeAmount: summary.feeAmount, paidAmount: summary.paidAmount, pendingAmount: summary.pendingAmount, availableToSchedule: summary.availableToSchedule }
    );
  }

  // The payment and its audit record commit together: if the audit insert fails the
  // payment is rolled back and the caller receives an error.
  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payments.create({
      data: {
        assignment_id: payload.assignmentId,
        amount: payload.amount.toFixed(2),
        payment_status: status,
        payment_method: payload.paymentMethod ?? null,
        payment_date: payload.paymentDate ? new Date(payload.paymentDate) : null,
        transaction_reference: payload.transactionReference ?? null,
      },
      include: paymentInclude,
    });

    await auditService.recordInTransaction(tx, {
      ...audit,
      resource: 'payments',
      action: 'record',
      resourceId: created.payment_id,
      outcome: 'success',
    });

    return created;
  });

  return mapPayment(payment);
}

async function update(paymentId, payload, audit) {
  const existing = await prisma.payments.findUnique({ where: { payment_id: paymentId } });
  if (!existing) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'The requested payment does not exist.');
  }

  if (['paid', 'failed', 'cancelled'].includes(existing.payment_status)) {
    throw new AppError(
      409,
      'PAYMENT_FINAL',
      `A payment in status "${existing.payment_status}" is final and cannot be modified.`
    );
  }

  const nextStatus = payload.paymentStatus ?? existing.payment_status;
  if (nextStatus !== 'pending' && !['paid', 'failed', 'cancelled'].includes(nextStatus)) {
    throw new AppError(422, 'PAYMENT_STATUS_INVALID', 'Unsupported payment status.');
  }

  const nextMethod = payload.paymentMethod !== undefined ? payload.paymentMethod : existing.payment_method;
  const nextDate = payload.paymentDate !== undefined ? payload.paymentDate : existing.payment_date;

  if (nextStatus === 'paid' && (!nextMethod || !nextDate)) {
    throw new AppError(
      422,
      'PAYMENT_DETAILS_REQUIRED',
      'Marking a payment as paid requires both a payment date and a payment method.'
    );
  }

  const data = {};
  if (payload.paymentStatus !== undefined) data.payment_status = payload.paymentStatus;
  if (payload.paymentMethod !== undefined) data.payment_method = payload.paymentMethod;
  if (payload.paymentDate !== undefined) data.payment_date = payload.paymentDate ? new Date(payload.paymentDate) : null;
  if (payload.transactionReference !== undefined) data.transaction_reference = payload.transactionReference;

  const payment = await prisma.$transaction(async (tx) => {
    const updated = await tx.payments.update({
      where: { payment_id: paymentId },
      data,
      include: paymentInclude,
    });

    await auditService.recordInTransaction(tx, {
      ...audit,
      resource: 'payments',
      action: 'update',
      resourceId: paymentId,
      outcome: 'success',
    });

    return updated;
  });

  return mapPayment(payment);
}

module.exports = { list, getById, create, update, getAssignmentSummary: finance.getAssignmentFinance };
