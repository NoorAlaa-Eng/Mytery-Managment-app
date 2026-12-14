const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toDateOnly, toNumber, dateOnlyToDate, round2 } = require('../../utils/serialize');

const WEIGHT_TOLERANCE = 0.01;

function mapCampaign(campaign) {
  const assignmentCount = (campaign.campaignbranches ?? []).reduce(
    (total, link) => total + (link._count ? link._count.assignments : 0),
    0
  );

  return {
    campaignId: campaign.campaign_id,
    brandId: campaign.brand_id,
    brandName: campaign.brands ? campaign.brands.brand_name : undefined,
    campaignName: campaign.campaign_name,
    description: campaign.description,
    startDate: toDateOnly(campaign.start_date),
    endDate: toDateOnly(campaign.end_date),
    status: campaign.status,
    branchCount: (campaign.campaignbranches ?? []).length,
    criteriaCount: (campaign.campaigncriteria ?? []).length,
    assignmentCount,
  };
}

function mapCampaignBranch(link) {
  return {
    campaignBranchId: link.campaign_branch_id,
    branchId: link.branch_id,
    branchName: link.branches.branch_name,
    city: link.branches.city,
    address: link.branches.address,
    brandId: link.branches.brand_id,
    plannedVisitCount: link.planned_visit_count,
    scheduledStartDate: toDateOnly(link.scheduled_start_date),
    scheduledEndDate: toDateOnly(link.scheduled_end_date),
    assignmentCount: link._count ? link._count.assignments : undefined,
  };
}

function mapCampaignCriterion(row) {
  return {
    campaignCriterionId: row.campaign_criterion_id,
    criterionId: row.criterion_id,
    criterionName: row.evaluationcriteria.criterion_name,
    responseType: row.evaluationcriteria.response_type,
    maxScore: toNumber(row.evaluationcriteria.max_score),
    weight: toNumber(row.weight),
    isRequired: row.is_required,
    displayOrder: row.display_order,
  };
}

async function assertCriteriaConfiguration(criteria) {
  if (!criteria || criteria.length === 0) return;

  const ids = criteria.map((item) => item.criterionId);
  if (new Set(ids).size !== ids.length) {
    throw new AppError(422, 'DUPLICATE_CRITERION', 'The same criterion is configured more than once.');
  }

  const library = await prisma.evaluationcriteria.findMany({ where: { criterion_id: { in: ids } } });
  if (library.length !== ids.length) {
    throw new AppError(422, 'CRITERION_NOT_FOUND', 'One or more selected criteria do not exist.');
  }

  const inactive = library.filter((criterion) => criterion.status !== 'active');
  if (inactive.length > 0) {
    throw new AppError(422, 'CRITERION_INACTIVE', 'Inactive criteria cannot be configured on a campaign.', {
      criteria: inactive.map((criterion) => criterion.criterion_name),
    });
  }

  const textIds = new Set(
    library.filter((criterion) => criterion.response_type === 'text').map((criterion) => criterion.criterion_id)
  );

  const scored = criteria.filter((item) => !textIds.has(item.criterionId));
  const textWithWeight = criteria.filter((item) => textIds.has(item.criterionId) && Number(item.weight) !== 0);
  if (textWithWeight.length > 0) {
    throw new AppError(422, 'CRITERIA_WEIGHT_INVALID', 'Narrative (text) criteria must carry a weight of 0.');
  }

  const total = round2(scored.reduce((sum, item) => sum + Number(item.weight), 0));
  if (scored.length === 0 || Math.abs(total - 100) > WEIGHT_TOLERANCE) {
    throw new AppError(
      422,
      'CRITERIA_WEIGHT_TOTAL_INVALID',
      'Weights of scored criteria must add up to exactly 100.',
      { total }
    );
  }
}

function assertBranchWindow(campaign, scheduledStartDate, scheduledEndDate) {
  const start = campaign.start_date.toISOString().slice(0, 10);
  const end = campaign.end_date.toISOString().slice(0, 10);

  if (scheduledStartDate && scheduledStartDate < start) {
    throw new AppError(422, 'SCHEDULE_OUTSIDE_CAMPAIGN', 'A branch schedule cannot start before the campaign starts.');
  }
  if (scheduledEndDate && scheduledEndDate > end) {
    throw new AppError(422, 'SCHEDULE_OUTSIDE_CAMPAIGN', 'A branch schedule cannot end after the campaign ends.');
  }
  if (scheduledStartDate && scheduledEndDate && scheduledEndDate < scheduledStartDate) {
    throw new AppError(422, 'SCHEDULE_INVALID', 'The branch schedule end date must be on or after its start date.');
  }
}

async function assertReadyForActivation(campaignId) {
  const criteria = await prisma.campaigncriteria.findMany({
    where: { campaign_id: campaignId },
    include: { evaluationcriteria: { select: { response_type: true } } },
  });
  if (criteria.length === 0) {
    throw new AppError(422, 'CRITERIA_REQUIRED', 'A campaign cannot be activated before its criteria are configured.');
  }

  const total = round2(
    criteria
      .filter((row) => row.evaluationcriteria.response_type !== 'text')
      .reduce((sum, row) => sum + Number(row.weight), 0)
  );
  if (Math.abs(total - 100) > WEIGHT_TOLERANCE) {
    throw new AppError(
      422,
      'CRITERIA_WEIGHT_TOTAL_INVALID',
      'Weights of scored criteria must add up to exactly 100 before the campaign is activated.',
      { total }
    );
  }
}

async function list({ brandId, status, search, skip, take }) {
  const where = {
    ...(brandId ? { brand_id: brandId } : {}),
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { campaign_name: { contains: search } },
            { description: { contains: search } },
            { brands: { brand_name: { contains: search } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.campaigns.count({ where }),
    prisma.campaigns.findMany({
      where,
      orderBy: [{ start_date: 'desc' }, { campaign_id: 'desc' }],
      skip,
      take,
      include: {
        brands: { select: { brand_name: true } },
        campaignbranches: { select: { _count: { select: { assignments: true } } } },
        campaigncriteria: { select: { campaign_criterion_id: true } },
      },
    }),
  ]);

  return { total, items: rows.map(mapCampaign) };
}

async function getById(campaignId) {
  const campaign = await prisma.campaigns.findUnique({
    where: { campaign_id: campaignId },
    include: {
      brands: { select: { brand_id: true, brand_name: true, industry_type: true } },
      campaignbranches: {
        include: {
          branches: { select: { branch_id: true, branch_name: true, city: true, address: true, brand_id: true } },
          _count: { select: { assignments: true } },
        },
        orderBy: { campaign_branch_id: 'asc' },
      },
      campaigncriteria: {
        include: { evaluationcriteria: true },
        orderBy: { display_order: 'asc' },
      },
    },
  });

  if (!campaign) {
    throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'The requested campaign does not exist.');
  }

  const scoredWeight = campaign.campaigncriteria
    .filter((row) => row.evaluationcriteria.response_type !== 'text')
    .reduce((sum, row) => sum + Number(row.weight), 0);

  return {
    ...mapCampaign(campaign),
    brand: {
      brandId: campaign.brands.brand_id,
      brandName: campaign.brands.brand_name,
      industryType: campaign.brands.industry_type,
    },
    scoredWeightTotal: round2(scoredWeight),
    branches: campaign.campaignbranches.map(mapCampaignBranch),
    criteria: campaign.campaigncriteria.map(mapCampaignCriterion),
  };
}

async function create(payload) {
  const brand = await prisma.brands.findUnique({ where: { brand_id: payload.brandId } });
  if (!brand) {
    throw new AppError(422, 'BRAND_NOT_FOUND', 'The selected brand does not exist.');
  }

  const branches = payload.branches ?? [];
  if (branches.length > 0) {
    const branchIds = branches.map((item) => item.branchId);
    if (new Set(branchIds).size !== branchIds.length) {
      throw new AppError(422, 'DUPLICATE_BRANCH', 'The same branch is added more than once.');
    }
    const rows = await prisma.branches.findMany({ where: { branch_id: { in: branchIds } } });
    if (rows.length !== branchIds.length) {
      throw new AppError(422, 'BRANCH_NOT_FOUND', 'One or more selected branches do not exist.');
    }
    const mismatched = rows.filter((branch) => branch.brand_id !== payload.brandId);
    if (mismatched.length > 0) {
      throw new AppError(
        422,
        'BRANCH_BRAND_MISMATCH',
        'Every campaign branch must belong to the brand that owns the campaign.',
        { branches: mismatched.map((branch) => branch.branch_name) }
      );
    }
  }

  await assertCriteriaConfiguration(payload.criteria);

  const status = payload.status ?? 'draft';
  if (status === 'active' && (payload.criteria ?? []).length === 0) {
    throw new AppError(422, 'CRITERIA_REQUIRED', 'A campaign cannot be activated before its criteria are configured.');
  }

  const created = await prisma.$transaction(async (tx) => {
    const campaign = await tx.campaigns.create({
      data: {
        brand_id: payload.brandId,
        campaign_name: payload.campaignName,
        description: payload.description ?? null,
        start_date: dateOnlyToDate(payload.startDate),
        end_date: dateOnlyToDate(payload.endDate),
        status,
      },
    });

    for (const branch of branches) {
      assertBranchWindow(campaign, branch.scheduledStartDate, branch.scheduledEndDate);
      await tx.campaignbranches.create({
        data: {
          campaign_id: campaign.campaign_id,
          branch_id: branch.branchId,
          planned_visit_count: branch.plannedVisitCount ?? 2,
          scheduled_start_date: branch.scheduledStartDate ? dateOnlyToDate(branch.scheduledStartDate) : null,
          scheduled_end_date: branch.scheduledEndDate ? dateOnlyToDate(branch.scheduledEndDate) : null,
        },
      });
    }

    let order = 0;
    for (const criterion of payload.criteria ?? []) {
      order += 1;
      await tx.campaigncriteria.create({
        data: {
          campaign_id: campaign.campaign_id,
          criterion_id: criterion.criterionId,
          weight: criterion.weight.toFixed(2),
          is_required: criterion.isRequired ?? true,
          display_order: criterion.displayOrder ?? order,
        },
      });
    }

    return campaign;
  });

  return getById(created.campaign_id);
}

async function update(campaignId, payload) {
  const existing = await prisma.campaigns.findUnique({
    where: { campaign_id: campaignId },
    include: {
      campaignbranches: {
        include: {
          _count: { select: { assignments: true } },
          assignments: { select: { deadline: true, visits: { select: { visit_date: true } } } },
        },
      },
    },
  });
  if (!existing) {
    throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'The requested campaign does not exist.');
  }

  if (payload.brandId !== undefined && payload.brandId !== existing.brand_id) {
    if (existing.campaignbranches.length > 0) {
      throw new AppError(
        409,
        'CAMPAIGN_BRAND_LOCKED',
        'The brand cannot change while the campaign still has branches attached.'
      );
    }
    const brand = await prisma.brands.findUnique({ where: { brand_id: payload.brandId } });
    if (!brand) throw new AppError(422, 'BRAND_NOT_FOUND', 'The selected brand does not exist.');
  }

  if (payload.status === 'active') {
    await assertReadyForActivation(campaignId);
  }

  const nextStart = payload.startDate ?? existing.start_date.toISOString().slice(0, 10);
  const nextEnd = payload.endDate ?? existing.end_date.toISOString().slice(0, 10);
  if (nextEnd < nextStart) {
    throw new AppError(422, 'CAMPAIGN_DATES_INVALID', 'The campaign end date must be on or after its start date.');
  }

  const deadlines = existing.campaignbranches.flatMap((link) => link.assignments.map((a) => a.deadline));
  const outsideWindow = deadlines.filter((deadline) => {
    const value = deadline.toISOString().slice(0, 10);
    return value < nextStart || value > nextEnd;
  });
  if (outsideWindow.length > 0) {
    throw new AppError(
      409,
      'ASSIGNMENTS_OUTSIDE_WINDOW',
      'The new campaign dates would leave existing assignment deadlines outside the campaign window.'
    );
  }

  const visitDates = existing.campaignbranches.flatMap((link) =>
    link.assignments.flatMap((assignment) => assignment.visits.map((visit) => visit.visit_date))
  );
  const outsideVisits = visitDates.filter((visitDate) => {
    const value = toDateOnly(visitDate);
    return value < nextStart || value > nextEnd;
  });
  if (outsideVisits.length > 0) {
    throw new AppError(
      409,
      'VISITS_OUTSIDE_WINDOW',
      'The new campaign dates would leave existing visit dates outside the campaign window.'
    );
  }

  const outsideSchedule = existing.campaignbranches.filter((link) => {
    const start = link.scheduled_start_date ? toDateOnly(link.scheduled_start_date) : null;
    const end = link.scheduled_end_date ? toDateOnly(link.scheduled_end_date) : null;
    return (start && start < nextStart) || (end && end > nextEnd);
  });
  if (outsideSchedule.length > 0) {
    throw new AppError(
      409,
      'BRANCH_SCHEDULE_OUTSIDE_WINDOW',
      'The new campaign dates would leave existing branch schedules outside the campaign window.',
      { campaignBranchIds: outsideSchedule.map((link) => link.campaign_branch_id) }
    );
  }

  const data = {};
  if (payload.brandId !== undefined) data.brand_id = payload.brandId;
  if (payload.campaignName !== undefined) data.campaign_name = payload.campaignName;
  if (payload.description !== undefined) data.description = payload.description;
  if (payload.startDate !== undefined) data.start_date = dateOnlyToDate(payload.startDate);
  if (payload.endDate !== undefined) data.end_date = dateOnlyToDate(payload.endDate);
  if (payload.status !== undefined) data.status = payload.status;

  await prisma.campaigns.update({ where: { campaign_id: campaignId }, data });
  return getById(campaignId);
}

async function addBranch(campaignId, payload) {
  const campaign = await prisma.campaigns.findUnique({ where: { campaign_id: campaignId } });
  if (!campaign) throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'The requested campaign does not exist.');

  const branch = await prisma.branches.findUnique({ where: { branch_id: payload.branchId } });
  if (!branch) throw new AppError(422, 'BRANCH_NOT_FOUND', 'The selected branch does not exist.');

  if (branch.brand_id !== campaign.brand_id) {
    throw new AppError(
      422,
      'BRANCH_BRAND_MISMATCH',
      `${branch.branch_name} belongs to a different brand and cannot be added to this campaign.`
    );
  }

  const duplicate = await prisma.campaignbranches.findFirst({
    where: { campaign_id: campaignId, branch_id: payload.branchId },
  });
  if (duplicate) {
    throw new AppError(409, 'DUPLICATE_CAMPAIGN_BRANCH', 'This branch is already part of the campaign.');
  }

  assertBranchWindow(campaign, payload.scheduledStartDate, payload.scheduledEndDate);

  const link = await prisma.campaignbranches.create({
    data: {
      campaign_id: campaignId,
      branch_id: payload.branchId,
      planned_visit_count: payload.plannedVisitCount ?? 2,
      scheduled_start_date: payload.scheduledStartDate ? dateOnlyToDate(payload.scheduledStartDate) : null,
      scheduled_end_date: payload.scheduledEndDate ? dateOnlyToDate(payload.scheduledEndDate) : null,
    },
    include: {
      branches: { select: { branch_id: true, branch_name: true, city: true, address: true, brand_id: true } },
      _count: { select: { assignments: true } },
    },
  });

  return mapCampaignBranch(link);
}

async function updateBranch(campaignId, campaignBranchId, payload) {
  const link = await prisma.campaignbranches.findFirst({
    where: { campaign_branch_id: campaignBranchId, campaign_id: campaignId },
    include: { campaigns: true },
  });
  if (!link) {
    throw new AppError(404, 'CAMPAIGN_BRANCH_NOT_FOUND', 'The requested campaign branch does not exist.');
  }

  const start =
    payload.scheduledStartDate !== undefined
      ? payload.scheduledStartDate
      : link.scheduled_start_date
        ? toDateOnly(link.scheduled_start_date)
        : undefined;
  const end =
    payload.scheduledEndDate !== undefined
      ? payload.scheduledEndDate
      : link.scheduled_end_date
        ? toDateOnly(link.scheduled_end_date)
        : undefined;

  assertBranchWindow(link.campaigns, start ?? undefined, end ?? undefined);

  const data = {};
  if (payload.plannedVisitCount !== undefined) data.planned_visit_count = payload.plannedVisitCount;
  if (payload.scheduledStartDate !== undefined) {
    data.scheduled_start_date = payload.scheduledStartDate ? dateOnlyToDate(payload.scheduledStartDate) : null;
  }
  if (payload.scheduledEndDate !== undefined) {
    data.scheduled_end_date = payload.scheduledEndDate ? dateOnlyToDate(payload.scheduledEndDate) : null;
  }

  const updated = await prisma.campaignbranches.update({
    where: { campaign_branch_id: campaignBranchId },
    data,
    include: {
      branches: { select: { branch_id: true, branch_name: true, city: true, address: true, brand_id: true } },
      _count: { select: { assignments: true } },
    },
  });

  return mapCampaignBranch(updated);
}

async function removeBranch(campaignId, campaignBranchId) {
  const link = await prisma.campaignbranches.findFirst({
    where: { campaign_branch_id: campaignBranchId, campaign_id: campaignId },
    include: { _count: { select: { assignments: true } } },
  });
  if (!link) {
    throw new AppError(404, 'CAMPAIGN_BRANCH_NOT_FOUND', 'The requested campaign branch does not exist.');
  }
  if (link._count.assignments > 0) {
    throw new AppError(
      409,
      'CAMPAIGN_BRANCH_IN_USE',
      'This branch already has assignments and cannot be removed from the campaign.'
    );
  }

  await prisma.campaignbranches.delete({ where: { campaign_branch_id: campaignBranchId } });
}

async function setCriteria(campaignId, criteria) {
  const campaign = await prisma.campaigns.findUnique({ where: { campaign_id: campaignId } });
  if (!campaign) throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'The requested campaign does not exist.');

  await assertCriteriaConfiguration(criteria);

  const existing = await prisma.campaigncriteria.findMany({
    where: { campaign_id: campaignId },
    include: { _count: { select: { visitresponses: true } } },
  });

  const existingById = new Map(existing.map((row) => [row.criterion_id, row]));
  const requestedIds = new Set(criteria.map((item) => item.criterionId));
  const removedWithResponses = existing.filter(
    (row) => !requestedIds.has(row.criterion_id) && row._count.visitresponses > 0
  );
  if (removedWithResponses.length > 0) {
    throw new AppError(
      409,
      'CRITERION_HAS_RESPONSES',
      'A criterion that already has recorded responses cannot be removed from the campaign.'
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.campaigncriteria.deleteMany({
      where: { campaign_id: campaignId, criterion_id: { notIn: [...requestedIds] } },
    });

    let order = 0;
    for (const criterion of criteria) {
      order += 1;
      const current = existingById.get(criterion.criterionId);
      const isRequired = criterion.isRequired ?? current?.is_required ?? true;
      const displayOrder = criterion.displayOrder ?? current?.display_order ?? order;

      await tx.campaigncriteria.upsert({
        where: {
          campaign_id_criterion_id: { campaign_id: campaignId, criterion_id: criterion.criterionId },
        },
        update: {
          weight: criterion.weight.toFixed(2),
          is_required: isRequired,
          display_order: displayOrder,
        },
        create: {
          campaign_id: campaignId,
          criterion_id: criterion.criterionId,
          weight: criterion.weight.toFixed(2),
          is_required: isRequired,
          display_order: displayOrder,
        },
      });
    }
  });

  return getById(campaignId);
}

module.exports = { list, getById, create, update, addBranch, updateBranch, removeBranch, setCriteria };
