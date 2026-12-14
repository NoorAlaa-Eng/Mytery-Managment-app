const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toDateOnly, toIsoString, toNumber, dateOnlyToDate, dateTimeToDate, businessToday } = require('../../utils/serialize');

function deriveStatus(visit) {
  if (!visit.submitted_at) return 'draft';
  const latest = [...visit.reportreviews].sort((a, b) => b.review_round - a.review_round)[0];
  return latest ? latest.decision : 'awaiting_review';
}

const visitInclude = {
  assignments: {
    select: {
      assignment_id: true,
      deadline: true,
      status: true,
      campaign_branch_id: true,
      campaignbranches: {
        select: {
          campaigns: { select: { campaign_id: true, campaign_name: true } },
          branches: {
            select: { branch_id: true, branch_name: true, city: true, brands: { select: { brand_name: true } } },
          },
        },
      },
      shoppers: { select: { shopper_id: true, full_name: true } },
    },
  },
  reportreviews: { select: { decision: true, review_round: true, reviewed_at: true } },
  _count: { select: { visitresponses: true } },
};

function mapVisit(visit) {
  const latest = [...visit.reportreviews].sort((a, b) => b.review_round - a.review_round)[0] ?? null;
  return {
    visitId: visit.visit_id,
    assignmentId: visit.assignments.assignment_id,
    campaignId: visit.assignments.campaignbranches.campaigns.campaign_id,
    campaignName: visit.assignments.campaignbranches.campaigns.campaign_name,
    brandName: visit.assignments.campaignbranches.branches.brands.brand_name,
    branchName: visit.assignments.campaignbranches.branches.branch_name,
    city: visit.assignments.campaignbranches.branches.city,
    shopperId: visit.assignments.shoppers.shopper_id,
    shopperName: visit.assignments.shoppers.full_name,
    assignmentStatus: visit.assignments.status,
    deadline: toDateOnly(visit.assignments.deadline),
    visitNumber: visit.visit_number,
    visitDate: toDateOnly(visit.visit_date),
    submittedAt: toIsoString(visit.submitted_at),
    generalNotes: visit.general_notes,
    responseCount: visit._count ? visit._count.visitresponses : undefined,
    latestDecision: latest ? latest.decision : null,
    reviewCount: visit.reportreviews.length,
    status: deriveStatus(visit),
  };
}

// A final decision (approved or rejected) is always the latest round, because the review
// service refuses another round after one. A correction is current only while no final
// decision has been recorded.
const REVIEW_STATUS_FILTERS = {
  approved: { some: { decision: 'approved' } },
  rejected: { some: { decision: 'rejected' } },
  correction_required: {
    some: { decision: 'correction_required' },
    none: { decision: { in: ['approved', 'rejected'] } },
  },
  awaiting_review: { none: {} },
};

async function list({ assignmentId, campaignId, shopperId, status, search, skip, take }) {
  const where = {
    ...(assignmentId ? { assignment_id: assignmentId } : {}),
    ...(shopperId ? { assignments: { shopper_id: shopperId } } : {}),
    ...(campaignId ? { assignments: { campaignbranches: { campaign_id: campaignId } } } : {}),
    ...(status === 'draft' ? { submitted_at: null } : {}),
    ...(status && status !== 'draft'
      ? { submitted_at: { not: null }, reportreviews: REVIEW_STATUS_FILTERS[status] }
      : {}),
    ...(search
      ? {
          OR: [
            { assignments: { shoppers: { full_name: { contains: search } } } },
            { assignments: { campaignbranches: { campaigns: { campaign_name: { contains: search } } } } },
            { assignments: { campaignbranches: { branches: { branch_name: { contains: search } } } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.visits.count({ where }),
    prisma.visits.findMany({
      where,
      orderBy: [{ visit_date: 'desc' }, { visit_id: 'desc' }],
      skip,
      take,
      include: visitInclude,
    }),
  ]);

  return { total, items: rows.map(mapVisit) };
}

async function getById(visitId) {
  const visit = await prisma.visits.findUnique({
    where: { visit_id: visitId },
    include: {
      assignments: {
        select: {
          assignment_id: true,
          deadline: true,
          status: true,
          fee_amount: true,
          campaignbranches: {
            select: {
              campaign_id: true,
              campaigns: { select: { campaign_id: true, campaign_name: true, status: true } },
              branches: {
                select: { branch_id: true, branch_name: true, city: true, brands: { select: { brand_name: true } } },
              },
            },
          },
          shoppers: { select: { shopper_id: true, full_name: true, phone: true, city: true } },
        },
      },
      reportreviews: {
        orderBy: { review_round: 'asc' },
        include: { employees: { select: { full_name: true, role: true } } },
      },
      visitresponses: {
        include: { campaigncriteria: { include: { evaluationcriteria: true } } },
      },
    },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'The requested visit does not exist.');
  }

  const campaignId = visit.assignments.campaignbranches.campaign_id;
  const configured = await prisma.campaigncriteria.findMany({
    where: { campaign_id: campaignId },
    orderBy: { display_order: 'asc' },
    include: { evaluationcriteria: true },
  });

  const responseByCriterion = new Map(
    visit.visitresponses.map((response) => [response.campaign_criterion_id, response])
  );

  const latest = [...visit.reportreviews].sort((a, b) => b.review_round - a.review_round)[0] ?? null;

  return {
    visitId: visit.visit_id,
    visitNumber: visit.visit_number,
    visitDate: toDateOnly(visit.visit_date),
    submittedAt: toIsoString(visit.submitted_at),
    generalNotes: visit.general_notes,
    status: !visit.submitted_at ? 'draft' : latest ? latest.decision : 'awaiting_review',
    assignment: {
      assignmentId: visit.assignments.assignment_id,
      status: visit.assignments.status,
      deadline: toDateOnly(visit.assignments.deadline),
      feeAmount: toNumber(visit.assignments.fee_amount),
      campaignId,
      campaignName: visit.assignments.campaignbranches.campaigns.campaign_name,
      campaignStatus: visit.assignments.campaignbranches.campaigns.status,
      brandName: visit.assignments.campaignbranches.branches.brands.brand_name,
      branchName: visit.assignments.campaignbranches.branches.branch_name,
      city: visit.assignments.campaignbranches.branches.city,
      shopperId: visit.assignments.shoppers.shopper_id,
      shopperName: visit.assignments.shoppers.full_name,
      shopperPhone: visit.assignments.shoppers.phone,
    },
    criteria: configured.map((criterion) => {
      const response = responseByCriterion.get(criterion.campaign_criterion_id);
      return {
        campaignCriterionId: criterion.campaign_criterion_id,
        criterionId: criterion.criterion_id,
        criterionName: criterion.evaluationcriteria.criterion_name,
        description: criterion.evaluationcriteria.description,
        responseType: criterion.evaluationcriteria.response_type,
        maxScore: toNumber(criterion.evaluationcriteria.max_score),
        weight: toNumber(criterion.weight),
        isRequired: criterion.is_required,
        displayOrder: criterion.display_order,
        response: response
          ? {
              responseId: response.response_id,
              score: toNumber(response.score),
              answerValue: response.answer_value,
              comments: response.comments,
            }
          : null,
      };
    }),
    reviews: visit.reportreviews.map((review) => ({
      reviewId: review.review_id,
      reviewRound: review.review_round,
      decision: review.decision,
      feedback: review.feedback,
      reviewedAt: toIsoString(review.reviewed_at),
      reviewerName: review.employees.full_name,
      reviewerRole: review.employees.role,
    })),
  };
}

async function create(payload) {
  const assignment = await prisma.assignments.findUnique({
    where: { assignment_id: payload.assignmentId },
    include: {
      visits: { select: { visit_number: true } },
      campaignbranches: { select: { campaigns: { select: { start_date: true, end_date: true } } } },
    },
  });

  if (!assignment) {
    throw new AppError(422, 'ASSIGNMENT_NOT_FOUND', 'The selected assignment does not exist.');
  }
  if (['completed', 'cancelled'].includes(assignment.status)) {
    throw new AppError(409, 'ASSIGNMENT_CLOSED', 'New visits cannot be recorded against a closed assignment.');
  }

  const nextNumber =
    payload.visitNumber ??
    assignment.visits.reduce((max, visit) => Math.max(max, visit.visit_number), 0) + 1;

  const duplicate = assignment.visits.some((visit) => visit.visit_number === nextNumber);
  if (duplicate) {
    throw new AppError(409, 'DUPLICATE_VISIT_NUMBER', `Visit number ${nextNumber} already exists for this assignment.`);
  }

  const visitDate = payload.visitDate ?? businessToday();
  const campaign = assignment.campaignbranches.campaigns;
  if (visitDate < toDateOnly(campaign.start_date) || visitDate > toDateOnly(campaign.end_date)) {
    throw new AppError(422, 'VISIT_OUTSIDE_CAMPAIGN', 'The visit date must fall inside the campaign window.');
  }

  const created = await prisma.$transaction(async (tx) => {
    const visit = await tx.visits.create({
      data: {
        assignment_id: payload.assignmentId,
        visit_number: nextNumber,
        visit_date: dateOnlyToDate(visitDate),
        general_notes: payload.generalNotes ?? null,
      },
    });

    if (assignment.status === 'assigned') {
      await tx.assignments.update({
        where: { assignment_id: payload.assignmentId },
        data: { status: 'in_progress' },
      });
    }

    return visit;
  });

  return getById(created.visit_id);
}

async function update(visitId, payload) {
  const visit = await prisma.visits.findUnique({
    where: { visit_id: visitId },
    include: {
      assignments: {
        select: {
          campaignbranches: { select: { campaigns: { select: { start_date: true, end_date: true } } } },
        },
      },
    },
  });
  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'The requested visit does not exist.');
  }
  if (visit.submitted_at) {
    throw new AppError(
      409,
      'VISIT_LOCKED',
      'A submitted visit cannot be edited. Record a new visit or request a correction instead.'
    );
  }

  if (payload.visitDate !== undefined) {
    const campaign = visit.assignments.campaignbranches.campaigns;
    const start = toDateOnly(campaign.start_date);
    const end = toDateOnly(campaign.end_date);
    if (payload.visitDate < start || payload.visitDate > end) {
      throw new AppError(
        422,
        'VISIT_OUTSIDE_CAMPAIGN',
        `The visit date must fall inside the campaign window (${start} to ${end}).`
      );
    }
  }

  const data = {};
  if (payload.visitDate !== undefined) data.visit_date = dateOnlyToDate(payload.visitDate);
  if (payload.generalNotes !== undefined) data.general_notes = payload.generalNotes;

  await prisma.visits.update({ where: { visit_id: visitId }, data });
  return getById(visitId);
}

function normalizeAnswer(value) {
  if (value === null || value === undefined) return null;
  return String(value).trim().toLowerCase();
}

async function saveResponses(visitId, responses) {
  const visit = await prisma.visits.findUnique({
    where: { visit_id: visitId },
    include: {
      assignments: { select: { campaignbranches: { select: { campaign_id: true } } } },
    },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'The requested visit does not exist.');
  }
  if (visit.submitted_at) {
    throw new AppError(409, 'VISIT_LOCKED', 'Responses cannot change after the visit has been submitted.');
  }

  const campaignId = visit.assignments.campaignbranches.campaign_id;
  const ids = responses.map((response) => response.campaignCriterionId);
  if (new Set(ids).size !== ids.length) {
    throw new AppError(422, 'DUPLICATE_RESPONSE', 'The same criterion appears more than once in the payload.');
  }

  const configured = await prisma.campaigncriteria.findMany({
    where: { campaign_id: campaignId, campaign_criterion_id: { in: ids } },
    include: { evaluationcriteria: true },
  });

  if (configured.length !== ids.length) {
    throw new AppError(
      422,
      'CRITERION_NOT_IN_CAMPAIGN',
      'Every response must reference a criterion configured for this visit\u2019s campaign.'
    );
  }

  const byId = new Map(configured.map((row) => [row.campaign_criterion_id, row]));
  const prepared = responses.map((response) => {
    const criterion = byId.get(response.campaignCriterionId);
    const type = criterion.evaluationcriteria.response_type;
    const score = response.score === undefined ? null : response.score;
    const answerValue = response.answerValue === undefined ? null : response.answerValue;

    if (type === 'score') {
      if (score !== null && score !== undefined) {
        const max = toNumber(criterion.evaluationcriteria.max_score) ?? 5;
        if (score > max) {
          throw new AppError(
            422,
            'RESPONSE_SCORE_OUT_OF_RANGE',
            `Score for "${criterion.evaluationcriteria.criterion_name}" must be between 0 and ${max}.`
          );
        }
      }
      if (answerValue) {
        throw new AppError(422, 'RESPONSE_VALUE_INVALID', 'A score criterion accepts a numeric score only.');
      }
    }

    if (type === 'yes_no') {
      const normalized = normalizeAnswer(answerValue);
      if (normalized !== null && !['yes', 'no'].includes(normalized)) {
        throw new AppError(422, 'RESPONSE_VALUE_INVALID', 'A yes/no criterion accepts only "yes" or "no".');
      }
      if (score !== null && score !== undefined) {
        throw new AppError(422, 'RESPONSE_VALUE_INVALID', 'A yes/no criterion cannot carry a numeric score.');
      }
    }

    if (type === 'text' && score !== null && score !== undefined) {
      throw new AppError(422, 'RESPONSE_VALUE_INVALID', 'A text criterion cannot carry a numeric score.');
    }

    const storedAnswer =
      type === 'score' || answerValue === null || answerValue === undefined
        ? null
        : type === 'yes_no'
          ? normalizeAnswer(answerValue)
          : String(answerValue).trim();

    return {
      campaignCriterionId: response.campaignCriterionId,
      score: type === 'score' && score !== null ? score.toFixed(2) : null,
      answerValue: storedAnswer,
      comments: response.comments ?? null,
    };
  });

  await prisma.$transaction(async (tx) => {
    for (const response of prepared) {
      const cleared = response.score === null && !response.answerValue && !response.comments;

      if (cleared) {
        await tx.visitresponses.deleteMany({
          where: { visit_id: visitId, campaign_criterion_id: response.campaignCriterionId },
        });
        continue;
      }

      await tx.visitresponses.upsert({
        where: {
          visit_id_campaign_criterion_id: {
            visit_id: visitId,
            campaign_criterion_id: response.campaignCriterionId,
          },
        },
        update: {
          score: response.score,
          answer_value: response.answerValue,
          comments: response.comments,
        },
        create: {
          visit_id: visitId,
          campaign_criterion_id: response.campaignCriterionId,
          score: response.score,
          answer_value: response.answerValue,
          comments: response.comments,
        },
      });
    }
  });

  return getById(visitId);
}

async function submit(visitId) {
  const visit = await prisma.visits.findUnique({
    where: { visit_id: visitId },
    include: {
      assignments: { select: { campaignbranches: { select: { campaign_id: true } } } },
      visitresponses: true,
    },
  });

  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'The requested visit does not exist.');
  }
  if (visit.submitted_at) {
    throw new AppError(409, 'VISIT_ALREADY_SUBMITTED', 'This visit has already been submitted.');
  }

  const campaignId = visit.assignments.campaignbranches.campaign_id;
  const configured = await prisma.campaigncriteria.findMany({
    where: { campaign_id: campaignId },
    include: { evaluationcriteria: true },
  });

  const responseByCriterion = new Map(
    visit.visitresponses.map((response) => [response.campaign_criterion_id, response])
  );

  const missing = [];
  for (const criterion of configured) {
    if (!criterion.is_required) continue;
    const response = responseByCriterion.get(criterion.campaign_criterion_id);
    const type = criterion.evaluationcriteria.response_type;

    if (!response) {
      missing.push(criterion.evaluationcriteria.criterion_name);
      continue;
    }
    if (type === 'score' && response.score === null) {
      missing.push(`${criterion.evaluationcriteria.criterion_name} (score)`);
    }
    if (type !== 'score' && !response.answer_value) {
      missing.push(`${criterion.evaluationcriteria.criterion_name} (answer)`);
    }
  }

  if (missing.length > 0) {
    throw new AppError(422, 'VISIT_INCOMPLETE', 'Every required criterion needs an answer before submission.', {
      missing,
    });
  }

  await prisma.visits.update({ where: { visit_id: visitId }, data: { submitted_at: new Date() } });
  return getById(visitId);
}

module.exports = { list, getById, create, update, saveResponses, submit, visitInclude, mapVisit };
