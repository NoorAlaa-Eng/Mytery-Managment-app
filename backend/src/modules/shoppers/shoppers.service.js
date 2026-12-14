const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toDateOnly, toNumber, toMoney, dateOnlyToDate, toIsoString } = require('../../utils/serialize');

function mapShopper(shopper) {
  return {
    shopperId: shopper.shopper_id,
    fullName: shopper.full_name,
    phone: shopper.phone,
    email: shopper.email,
    city: shopper.city,
    status: shopper.status,
    joinDate: toDateOnly(shopper.join_date),
    ...(shopper._count ? { assignmentCount: shopper._count.assignments } : {}),
  };
}

async function list({ search, city, status, skip, take }) {
  const where = {
    ...(city ? { city } : {}),
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { full_name: { contains: search } },
            { phone: { contains: search } },
            { email: { contains: search } },
            { city: { contains: search } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.shoppers.count({ where }),
    prisma.shoppers.findMany({
      where,
      orderBy: { full_name: 'asc' },
      skip,
      take,
      include: { _count: { select: { assignments: true } } },
    }),
  ]);

  return { total, items: rows.map(mapShopper) };
}

async function getById(shopperId) {
  const shopper = await prisma.shoppers.findUnique({
    where: { shopper_id: shopperId },
    include: {
      _count: { select: { assignments: true } },
      assignments: {
        orderBy: { assigned_date: 'desc' },
        include: {
          campaignbranches: {
            include: {
              campaigns: { select: { campaign_id: true, campaign_name: true, status: true } },
              branches: { select: { branch_name: true, city: true } },
            },
          },
          visits: {
            include: { reportreviews: { select: { decision: true, review_round: true } } },
          },
          payments: { select: { amount: true, payment_status: true } },
        },
      },
    },
  });

  if (!shopper) {
    throw new AppError(404, 'SHOPPER_NOT_FOUND', 'The requested shopper does not exist.');
  }

  const history = shopper.assignments.map((assignment) => {
    const paid = assignment.payments
      .filter((payment) => payment.payment_status === 'paid')
      .reduce((sum, payment) => sum + toMoney(payment.amount), 0);
    const latestDecision = assignment.visits
      .flatMap((visit) => visit.reportreviews)
      .sort((a, b) => b.review_round - a.review_round)[0];

    return {
      assignmentId: assignment.assignment_id,
      campaignId: assignment.campaignbranches.campaigns.campaign_id,
      campaignName: assignment.campaignbranches.campaigns.campaign_name,
      campaignStatus: assignment.campaignbranches.campaigns.status,
      branchName: assignment.campaignbranches.branches.branch_name,
      city: assignment.campaignbranches.branches.city,
      assignedDate: toDateOnly(assignment.assigned_date),
      deadline: toDateOnly(assignment.deadline),
      status: assignment.status,
      feeAmount: toNumber(assignment.fee_amount),
      paidAmount: paid,
      visitCount: assignment.visits.length,
      latestDecision: latestDecision ? latestDecision.decision : null,
    };
  });

  return {
    ...mapShopper(shopper),
    totalPaid: history.reduce((sum, item) => sum + item.paidAmount, 0),
    history,
  };
}

async function assertPhoneAvailable(phone, ignoreShopperId) {
  const existing = await prisma.shoppers.findFirst({ where: { phone } });
  if (existing && existing.shopper_id !== ignoreShopperId) {
    throw new AppError(409, 'DUPLICATE_SHOPPER_PHONE', 'Another shopper already uses this phone number.');
  }
}

async function create(payload) {
  await assertPhoneAvailable(payload.phone);

  const shopper = await prisma.shoppers.create({
    data: {
      full_name: payload.fullName,
      phone: payload.phone,
      email: payload.email ?? null,
      city: payload.city,
      join_date: payload.joinDate ? dateOnlyToDate(payload.joinDate) : new Date(),
      status: payload.status ?? 'active',
    },
  });

  return mapShopper(shopper);
}

async function update(shopperId, payload) {
  const existing = await prisma.shoppers.findUnique({ where: { shopper_id: shopperId } });
  if (!existing) {
    throw new AppError(404, 'SHOPPER_NOT_FOUND', 'The requested shopper does not exist.');
  }
  if (payload.phone !== undefined) {
    await assertPhoneAvailable(payload.phone, shopperId);
  }

  const data = {};
  if (payload.fullName !== undefined) data.full_name = payload.fullName;
  if (payload.phone !== undefined) data.phone = payload.phone;
  if (payload.email !== undefined) data.email = payload.email;
  if (payload.city !== undefined) data.city = payload.city;
  if (payload.joinDate !== undefined) data.join_date = dateOnlyToDate(payload.joinDate);
  if (payload.status !== undefined) data.status = payload.status;

  const shopper = await prisma.shoppers.update({ where: { shopper_id: shopperId }, data });
  return mapShopper(shopper);
}

module.exports = { list, getById, create, update };
