const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toDateOnly, toIsoString, toNumber } = require('../../utils/serialize');
const auditService = require('../../services/audit.service');

function latestReview(visit) {
  return [...visit.reportreviews].sort((a, b) => b.review_round - a.review_round)[0] ?? null;
}

function mapReview(review) {
  const visit = review.visits;
  return {
    reviewId: review.review_id,
    reviewRound: review.review_round,
    decision: review.decision,
    feedback: review.feedback,
    reviewedAt: toIsoString(review.reviewed_at),
    reviewerId: review.reviewer_id,
    reviewerName: review.employees.full_name,
    visitId: review.visit_id,
    visitNumber: visit.visit_number,
    visitDate: toDateOnly(visit.visit_date),
    submittedAt: toIsoString(visit.submitted_at),
    assignmentId: visit.assignments.assignment_id,
    campaignId: visit.assignments.campaignbranches.campaigns.campaign_id,
    campaignName: visit.assignments.campaignbranches.campaigns.campaign_name,
    brandName: visit.assignments.campaignbranches.branches.brands.brand_name,
    branchName: visit.assignments.campaignbranches.branches.branch_name,
    shopperName: visit.assignments.shoppers.full_name,
    feeAmount: toNumber(visit.assignments.fee_amount),
  };
}

const reviewInclude = {
  employees: { select: { full_name: true, role: true } },
  visits: {
    select: {
      visit_id: true,
      visit_number: true,
      visit_date: true,
      submitted_at: true,
      assignments: {
        select: {
          assignment_id: true,
          fee_amount: true,
          shoppers: { select: { full_name: true } },
          campaignbranches: {
            select: {
              campaigns: { select: { campaign_id: true, campaign_name: true } },
              branches: { select: { branch_name: true, brands: { select: { brand_name: true } } } },
            },
          },
        },
      },
    },
  },
};

async function getQueue({ skip, take }) {
  const visits = await prisma.visits.findMany({
    where: { submitted_at: { not: null } },
    orderBy: { submitted_at: 'asc' },
    include: {
      assignments: {
        select: {
          assignment_id: true,
          status: true,
          deadline: true,
          fee_amount: true,
          shoppers: { select: { full_name: true } },
          campaignbranches: {
            select: {
              campaigns: { select: { campaign_id: true, campaign_name: true } },
              branches: { select: { branch_name: true, brands: { select: { brand_name: true } } } },
            },
          },
        },
      },
      reportreviews: { select: { decision: true, review_round: true } },
      _count: { select: { visitresponses: true } },
    },
  });

  const pending = visits
    .filter((visit) => {
      const latest = latestReview(visit);
      return !latest || latest.decision !== 'approved';
    })
    .map((visit) => {
      const latest = latestReview(visit);
      return {
        visitId: visit.visit_id,
        visitNumber: visit.visit_number,
        visitDate: toDateOnly(visit.visit_date),
        submittedAt: toIsoString(visit.submitted_at),
        responseCount: visit._count.visitresponses,
        assignmentId: visit.assignments.assignment_id,
        assignmentStatus: visit.assignments.status,
        deadline: toDateOnly(visit.assignments.deadline),
        feeAmount: toNumber(visit.assignments.fee_amount),
        campaignId: visit.assignments.campaignbranches.campaigns.campaign_id,
        campaignName: visit.assignments.campaignbranches.campaigns.campaign_name,
        brandName: visit.assignments.campaignbranches.branches.brands.brand_name,
        branchName: visit.assignments.campaignbranches.branches.branch_name,
        shopperName: visit.assignments.shoppers.full_name,
        latestDecision: latest ? latest.decision : null,
        awaitingReview: !latest,
      };
    });

  return { total: pending.length, items: pending.slice(skip, skip + take) };
}

async function list({ decision, visitId, reviewerId, skip, take }) {
  const where = {
    ...(decision ? { decision } : {}),
    ...(visitId ? { visit_id: visitId } : {}),
    ...(reviewerId ? { reviewer_id: reviewerId } : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.reportreviews.count({ where }),
    prisma.reportreviews.findMany({
      where,
      orderBy: { reviewed_at: 'desc' },
      skip,
      take,
      include: reviewInclude,
    }),
  ]);

  return { total, items: rows.map(mapReview) };
}

async function historyForVisit(visitId) {
  const visit = await prisma.visits.findUnique({
    where: { visit_id: visitId },
    include: {
      reportreviews: { orderBy: { review_round: 'asc' }, include: { employees: true } },
    },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'The requested visit does not exist.');
  }

  return visit.reportreviews.map((review) => ({
    reviewId: review.review_id,
    reviewRound: review.review_round,
    decision: review.decision,
    feedback: review.feedback,
    reviewedAt: toIsoString(review.reviewed_at),
    reviewerId: review.reviewer_id,
    reviewerName: review.employees.full_name,
  }));
}

async function create(payload, audit, reviewerEmployeeId) {
  const visit = await prisma.visits.findUnique({
    where: { visit_id: payload.visitId },
    include: { reportreviews: true },
  });

  if (!visit) {
    throw new AppError(422, 'VISIT_NOT_FOUND', 'The selected visit does not exist.');
  }
  if (!visit.submitted_at) {
    throw new AppError(409, 'VISIT_NOT_SUBMITTED', 'A report can only be reviewed after the visit is submitted.');
  }

  const latest = latestReview(visit);
  if (latest && ['approved', 'rejected'].includes(latest.decision)) {
    throw new AppError(
      409,
      'REVIEW_FINAL',
      `This report already has a final decision ("${latest.decision}") and cannot be reviewed again.`
    );
  }

  const nextRound = visit.reportreviews.reduce((max, review) => Math.max(max, review.review_round), 0) + 1;

  // The decision and its audit record commit together; a failed audit insert rolls the
  // decision back so a final approval can never be invisible in the audit trail.
  const review = await prisma.$transaction(async (tx) => {
    const created = await tx.reportreviews.create({
      data: {
        visit_id: payload.visitId,
        reviewer_id: reviewerEmployeeId,
        decision: payload.decision,
        feedback: payload.feedback ?? null,
        review_round: nextRound,
        reviewed_at: new Date(),
      },
      include: reviewInclude,
    });

    await auditService.recordInTransaction(tx, {
      ...audit,
      resource: 'reviews',
      action: 'decide',
      resourceId: created.review_id,
      outcome: 'success',
    });

    return created;
  });

  return mapReview(review);
}

module.exports = { getQueue, list, historyForVisit, create };
