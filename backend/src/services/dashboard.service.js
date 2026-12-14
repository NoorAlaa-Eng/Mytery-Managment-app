const prisma = require('../config/prisma');

function toDateOnly(value) {
  if (!value) return null;
  return new Date(value).toISOString().slice(0, 10);
}

function toAmount(value) {
  return value === null || value === undefined ? 0 : Number(value);
}

function mapDeadlineRow(assignment, includeFinancialData) {
  const row = {
    assignmentId: assignment.assignment_id,
    shopper: assignment.shoppers.full_name,
    campaign: assignment.campaignbranches.campaigns.campaign_name,
    branch: assignment.campaignbranches.branches.branch_name,
    deadline: toDateOnly(assignment.deadline),
    status: assignment.status,
  };
  if (includeFinancialData) {
    row.feeAmount = toAmount(assignment.fee_amount);
  }
  return row;
}

async function getSummary({ includeFinancialData = true } = {}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    brands,
    branches,
    campaigns,
    shoppers,
    assignments,
    openAssignments,
    visits,
    reviews,
    campaignGroups,
    paidAggregate,
    pendingAggregate,
    recentCampaigns,
    upcomingDeadlines,
    activeCampaigns,
    overdueAssignmentCount,
    overdueRows,
    visitsAwaitingReview,
    reportsRequiringCorrections,
  ] = await Promise.all([
    prisma.brands.count(),
    prisma.branches.count(),
    prisma.campaigns.count(),
    prisma.shoppers.count(),
    prisma.assignments.count(),
    prisma.assignments.count({ where: { status: { in: ['assigned', 'in_progress'] } } }),
    prisma.visits.count(),
    prisma.reportreviews.count(),
    prisma.campaigns.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.payments.aggregate({
      where: { payment_status: 'paid' },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payments.aggregate({
      where: { payment_status: 'pending' },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.campaigns.findMany({
      orderBy: { start_date: 'desc' },
      take: 5,
      include: {
        brands: { select: { brand_name: true } },
        _count: { select: { campaignbranches: true } },
      },
    }),
    prisma.assignments.findMany({
      where: {
        deadline: { gte: today },
        status: { notIn: ['completed', 'cancelled'] },
      },
      orderBy: { deadline: 'asc' },
      take: 6,
      include: {
        shoppers: { select: { full_name: true } },
        campaignbranches: {
          select: {
            campaigns: { select: { campaign_name: true } },
            branches: { select: { branch_name: true } },
          },
        },
      },
    }),
    prisma.campaigns.count({ where: { status: 'active' } }),
    prisma.assignments.count({
      where: { deadline: { lt: today }, status: { in: ['assigned', 'in_progress'] } },
    }),
    prisma.assignments.findMany({
      where: { deadline: { lt: today }, status: { in: ['assigned', 'in_progress'] } },
      orderBy: { deadline: 'asc' },
      take: 5,
      include: {
        shoppers: { select: { full_name: true } },
        campaignbranches: {
          select: {
            campaigns: { select: { campaign_name: true } },
            branches: { select: { branch_name: true } },
          },
        },
      },
    }),
    prisma.visits.count({ where: { submitted_at: { not: null }, reportreviews: { none: {} } } }),
    prisma.visits.count({
      where: {
        submitted_at: { not: null },
        reportreviews: {
          some: { decision: 'correction_required' },
          none: { decision: { in: ['approved', 'rejected'] } },
        },
      },
    }),
  ]);

  const summary = {
    generatedAt: new Date().toISOString(),
    counts: {
      brands,
      branches,
      campaigns,
      shoppers,
      assignments,
      openAssignments,
      visits,
      reviews,
      activeCampaigns,
      overdueAssignments: overdueAssignmentCount,
      visitsAwaitingReview,
      reportsRequiringCorrections,
    },
    campaignsByStatus: campaignGroups
      .map((group) => ({ status: group.status, count: group._count._all }))
      .sort((a, b) => a.status.localeCompare(b.status)),
    recentCampaigns: recentCampaigns.map((campaign) => ({
      campaignId: campaign.campaign_id,
      name: campaign.campaign_name,
      brand: campaign.brands.brand_name,
      status: campaign.status,
      startDate: toDateOnly(campaign.start_date),
      endDate: toDateOnly(campaign.end_date),
      branchCount: campaign._count.campaignbranches,
    })),
    upcomingDeadlines: upcomingDeadlines.map((assignment) => mapDeadlineRow(assignment, includeFinancialData)),
    overdueAssignments: overdueRows.map((assignment) => mapDeadlineRow(assignment, includeFinancialData)),
  };

  return includeFinancialData ? withFinancials(summary, paidAggregate, pendingAggregate) : summary;
}

// Financial aggregates are only attached for callers holding payments.read. The
// property is omitted entirely (not nulled) so a role without the permission cannot
// distinguish a zero balance from a hidden one.
function withFinancials(summary, paidAggregate, pendingAggregate) {
  return {
    ...summary,
    payments: {
      paidTotal: toAmount(paidAggregate._sum.amount),
      paidCount: paidAggregate._count._all,
      pendingTotal: toAmount(pendingAggregate._sum.amount),
      pendingCount: pendingAggregate._count._all,
    },
  };
}

module.exports = { getSummary };
