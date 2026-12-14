const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toDateOnly, toNumber, dateOnlyToDate, toIsoString, businessToday } = require('../../utils/serialize');
const finance = require('../../services/finance.service');
const { completionState } = require('../../services/assignment-rules.service');

const STATUS_TRANSITIONS = {
  assigned: ['assigned', 'in_progress', 'cancelled'],
  in_progress: ['in_progress', 'completed', 'cancelled'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};

const assignmentInclude = {
  shoppers: { select: { shopper_id: true, full_name: true, phone: true, city: true } },
  campaignbranches: {
    select: {
      campaign_branch_id: true,
      campaign_id: true,
      branch_id: true,
      planned_visit_count: true,
      campaigns: { select: { campaign_id: true, campaign_name: true, status: true, start_date: true, end_date: true } },
      branches: {
        select: { branch_id: true, branch_name: true, city: true, brands: { select: { brand_name: true } } },
      },
    },
  },
  visits: {
    select: {
      visit_id: true,
      visit_number: true,
      submitted_at: true,
      reportreviews: { select: { decision: true, review_round: true, visit_id: true, reviewed_at: true } },
    },
  },
  payments: { select: { amount: true, payment_status: true } },
};

function isOverdue(assignment) {
  if (!['assigned', 'in_progress'].includes(assignment.status)) return false;
  const today = businessToday();
  return toDateOnly(assignment.deadline) < today;
}

function mapAssignment(assignment) {
  const money = finance.summarise(assignment);
  const completion = completionState(assignment);
  const latestDecision =
    assignment.visits
      .flatMap((visit) => visit.reportreviews)
      .sort((a, b) => b.review_round - a.review_round)[0] ?? null;

  return {
    assignmentId: assignment.assignment_id,
    campaignId: assignment.campaignbranches.campaigns.campaign_id,
    campaignName: assignment.campaignbranches.campaigns.campaign_name,
    campaignStatus: assignment.campaignbranches.campaigns.status,
    brandName: assignment.campaignbranches.branches.brands.brand_name,
    branchId: assignment.campaignbranches.branches.branch_id,
    branchName: assignment.campaignbranches.branches.branch_name,
    city: assignment.campaignbranches.branches.city,
    shopperId: assignment.shoppers.shopper_id,
    shopperName: assignment.shoppers.full_name,
    shopperPhone: assignment.shoppers.phone,
    assignedDate: toDateOnly(assignment.assigned_date),
    deadline: toDateOnly(assignment.deadline),
    feeAmount: toNumber(assignment.fee_amount),
    status: assignment.status,
    visitCount: assignment.visits.length,
    submittedVisitCount: assignment.visits.filter((visit) => visit.submitted_at).length,
    latestDecision: latestDecision ? latestDecision.decision : null,
    overdue: isOverdue(assignment),
    paidAmount: money.paidAmount,
    pendingAmount: money.pendingAmount,
    outstandingBalance: money.outstandingBalance,
    availableToSchedule: money.availableToSchedule,
    reportApproved: money.reportApproved,
    completionEligible: completion.eligible,
    completionBlockers: completion.blockers,
    eligibleForPayment: money.eligibleForPayment,
  };
}

async function list({ campaignId, branchId, shopperId, status, overdue, search, skip, take }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const where = {
    ...(shopperId ? { shopper_id: shopperId } : {}),
    ...(status ? { status } : {}),
    ...(campaignId || branchId
      ? {
          campaignbranches: {
            ...(campaignId ? { campaign_id: campaignId } : {}),
            ...(branchId ? { branch_id: branchId } : {}),
          },
        }
      : {}),
    ...(overdue === 'true'
      ? { deadline: { lt: today }, status: { in: ['assigned', 'in_progress'] } }
      : {}),
    ...(search
      ? {
          OR: [
            { shoppers: { full_name: { contains: search } } },
            { campaignbranches: { branches: { branch_name: { contains: search } } } },
            { campaignbranches: { campaigns: { campaign_name: { contains: search } } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.assignments.count({ where }),
    prisma.assignments.findMany({
      where,
      orderBy: [{ deadline: 'asc' }, { assignment_id: 'asc' }],
      skip,
      take,
      include: assignmentInclude,
    }),
  ]);

  return { total, items: rows.map(mapAssignment) };
}

async function getById(assignmentId) {
  const assignment = await prisma.assignments.findUnique({
    where: { assignment_id: assignmentId },
    include: {
      ...assignmentInclude,
      visits: {
        orderBy: { visit_number: 'asc' },
        include: {
          reportreviews: { orderBy: { review_round: 'asc' }, include: { employees: { select: { full_name: true } } } },
          _count: { select: { visitresponses: true } },
        },
      },
      payments: { orderBy: { payment_id: 'asc' } },
    },
  });

  if (!assignment) {
    throw new AppError(404, 'ASSIGNMENT_NOT_FOUND', 'The requested assignment does not exist.');
  }

  const money = finance.summarise(assignment);

  return {
    ...mapAssignment(assignment),
    visits: assignment.visits.map((visit) => ({
      visitId: visit.visit_id,
      visitNumber: visit.visit_number,
      visitDate: toDateOnly(visit.visit_date),
      submittedAt: toIsoString(visit.submitted_at),
      generalNotes: visit.general_notes,
      responseCount: visit._count.visitresponses,
      reviews: visit.reportreviews.map((review) => ({
        reviewId: review.review_id,
        reviewRound: review.review_round,
        decision: review.decision,
        feedback: review.feedback,
        reviewedAt: toIsoString(review.reviewed_at),
        reviewerName: review.employees.full_name,
      })),
    })),
    payments: assignment.payments.map((payment) => ({
      paymentId: payment.payment_id,
      amount: toNumber(payment.amount),
      paymentStatus: payment.payment_status,
      paymentMethod: payment.payment_method,
      paymentDate: toIsoString(payment.payment_date),
      transactionReference: payment.transaction_reference,
    })),
    finance: money,
  };
}

async function create(payload) {
  const campaignBranch = await prisma.campaignbranches.findUnique({
    where: { campaign_branch_id: payload.campaignBranchId },
    include: {
      campaigns: { select: { campaign_id: true, campaign_name: true, status: true, start_date: true, end_date: true } },
      branches: { select: { branch_id: true, branch_name: true, brand_id: true } },
    },
  });

  if (!campaignBranch) {
    throw new AppError(422, 'CAMPAIGN_BRANCH_NOT_FOUND', 'The selected campaign branch does not exist.');
  }

  const campaign = campaignBranch.campaigns;
  if (campaign.status !== 'active') {
    throw new AppError(
      422,
      'CAMPAIGN_NOT_ACTIVE',
      `Assignments can only be created for active campaigns. This campaign is ${campaign.status}.`
    );
  }

  const shopper = await prisma.shoppers.findUnique({ where: { shopper_id: payload.shopperId } });
  if (!shopper) {
    throw new AppError(422, 'SHOPPER_NOT_FOUND', 'The selected shopper does not exist.');
  }
  if (shopper.status !== 'active') {
    throw new AppError(422, 'SHOPPER_INACTIVE', 'Inactive shoppers cannot receive new assignments.');
  }

  const assignedDate = payload.assignedDate ?? businessToday();
  if (payload.deadline < assignedDate) {
    throw new AppError(422, 'DEADLINE_BEFORE_ASSIGNMENT', 'The deadline cannot be earlier than the assignment date.');
  }

  const status = payload.status ?? 'assigned';
  if (status !== 'assigned') {
    throw new AppError(
      422,
      'ASSIGNMENT_STATUS_INVALID',
      'A new assignment starts as "assigned"; completion is confirmed only after its visits are approved.'
    );
  }

  const windowStart = toDateOnly(campaign.start_date);
  const windowEnd = toDateOnly(campaign.end_date);
  if (assignedDate < windowStart || payload.deadline > windowEnd) {
    throw new AppError(
      422,
      'ASSIGNMENT_OUTSIDE_CAMPAIGN',
      `Assignment dates must fall inside the campaign window (${windowStart} to ${windowEnd}).`
    );
  }

  const duplicate = await prisma.assignments.findFirst({
    where: { campaign_branch_id: payload.campaignBranchId, shopper_id: payload.shopperId },
  });
  if (duplicate) {
    throw new AppError(
      409,
      'DUPLICATE_ASSIGNMENT',
      `${shopper.full_name} is already assigned to ${campaignBranch.branches.branch_name} for this campaign.`
    );
  }

  const assignment = await prisma.assignments.create({
    data: {
      campaign_branch_id: payload.campaignBranchId,
      shopper_id: payload.shopperId,
      assigned_date: dateOnlyToDate(assignedDate),
      deadline: dateOnlyToDate(payload.deadline),
      fee_amount: payload.feeAmount.toFixed(2),
      status,
    },
    include: assignmentInclude,
  });

  return mapAssignment(assignment);
}

async function update(assignmentId, payload) {
  const existing = await prisma.assignments.findUnique({
    where: { assignment_id: assignmentId },
    include: {
      ...assignmentInclude,
      campaignbranches: { include: { campaigns: true, branches: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, 'ASSIGNMENT_NOT_FOUND', 'The requested assignment does not exist.');
  }

  if (payload.status !== undefined) {
    const allowed = STATUS_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(payload.status)) {
      throw new AppError(
        409,
        'ASSIGNMENT_STATUS_INVALID',
        `An assignment in status "${existing.status}" cannot move to "${payload.status}".`
      );
    }
  }

  if (payload.status === 'completed' && existing.status !== 'completed') {
    const completion = completionState(existing);
    if (!completion.eligible) {
      throw new AppError(
        409,
        'ASSIGNMENT_NOT_COMPLETABLE',
        'An assignment can be completed only when it has at least one visit and every visit has an approved review.',
        { blockers: completion.blockers }
      );
    }
  }

  if (payload.deadline !== undefined) {
    const assignedDate = toDateOnly(existing.assigned_date);
    const windowStart = toDateOnly(existing.campaignbranches.campaigns.start_date);
    const windowEnd = toDateOnly(existing.campaignbranches.campaigns.end_date);

    if (payload.deadline < assignedDate) {
      throw new AppError(422, 'DEADLINE_BEFORE_ASSIGNMENT', 'The deadline cannot be earlier than the assignment date.');
    }
    if (payload.deadline < windowStart || payload.deadline > windowEnd) {
      throw new AppError(
        422,
        'ASSIGNMENT_OUTSIDE_CAMPAIGN',
        `The deadline must fall inside the campaign window (${windowStart} to ${windowEnd}).`
      );
    }
  }

  if (payload.feeAmount !== undefined) {
    const committed = existing.payments
      .filter((payment) => ['paid', 'pending'].includes(payment.payment_status))
      .reduce((sum, payment) => sum + Number(payment.amount), 0);

    if (payload.feeAmount < committed) {
      throw new AppError(
        409,
        'FEE_BELOW_PAYMENTS',
        'The fee cannot be lowered below the amount already recorded in payments.'
      );
    }
  }

  const data = {};
  if (payload.deadline !== undefined) data.deadline = dateOnlyToDate(payload.deadline);
  if (payload.feeAmount !== undefined) data.fee_amount = payload.feeAmount.toFixed(2);
  if (payload.status !== undefined) data.status = payload.status;

  await prisma.assignments.update({ where: { assignment_id: assignmentId }, data });
  return getById(assignmentId);
}

module.exports = { list, getById, create, update, mapAssignment };
