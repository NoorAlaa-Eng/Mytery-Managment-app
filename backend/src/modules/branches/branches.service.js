const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');

function mapBranch(branch) {
  return {
    branchId: branch.branch_id,
    brandId: branch.brand_id,
    brandName: branch.brands ? branch.brands.brand_name : undefined,
    branchName: branch.branch_name,
    city: branch.city,
    address: branch.address,
    status: branch.status,
    ...(branch._count ? { campaignCount: branch._count.campaignbranches } : {}),
  };
}

async function list({ brandId, search, city, status, skip, take }) {
  const where = {
    ...(brandId ? { brand_id: brandId } : {}),
    ...(city ? { city } : {}),
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { branch_name: { contains: search } },
            { address: { contains: search } },
            { city: { contains: search } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.branches.count({ where }),
    prisma.branches.findMany({
      where,
      orderBy: [{ city: 'asc' }, { branch_name: 'asc' }],
      skip,
      take,
      include: {
        brands: { select: { brand_name: true } },
        _count: { select: { campaignbranches: true } },
      },
    }),
  ]);

  return { total, items: rows.map(mapBranch) };
}

async function getById(branchId) {
  const branch = await prisma.branches.findUnique({
    where: { branch_id: branchId },
    include: {
      brands: { select: { brand_id: true, brand_name: true } },
      campaignbranches: {
        include: { campaigns: { select: { campaign_id: true, campaign_name: true, status: true } } },
      },
      _count: { select: { campaignbranches: true } },
    },
  });

  if (!branch) {
    throw new AppError(404, 'BRANCH_NOT_FOUND', 'The requested branch does not exist.');
  }

  return {
    ...mapBranch(branch),
    campaigns: branch.campaignbranches.map((link) => ({
      campaignId: link.campaigns.campaign_id,
      campaignName: link.campaigns.campaign_name,
      status: link.campaigns.status,
      plannedVisitCount: link.planned_visit_count,
    })),
  };
}

async function create(payload) {
  const brand = await prisma.brands.findUnique({ where: { brand_id: payload.brandId } });
  if (!brand) {
    throw new AppError(422, 'BRAND_NOT_FOUND', 'The selected brand does not exist.');
  }

  const branch = await prisma.branches.create({
    data: {
      brand_id: payload.brandId,
      branch_name: payload.branchName,
      city: payload.city,
      address: payload.address,
      status: payload.status ?? 'active',
    },
    include: { brands: { select: { brand_name: true } } },
  });

  return mapBranch(branch);
}

async function update(branchId, payload) {
  const existing = await prisma.branches.findUnique({
    where: { branch_id: branchId },
    include: { _count: { select: { campaignbranches: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'BRANCH_NOT_FOUND', 'The requested branch does not exist.');
  }

  if (payload.brandId !== undefined && payload.brandId !== existing.brand_id) {
    if (existing._count.campaignbranches > 0) {
      throw new AppError(
        409,
        'BRANCH_BRAND_LOCKED',
        'This branch is already attached to a campaign, so its brand cannot change.'
      );
    }
    const brand = await prisma.brands.findUnique({ where: { brand_id: payload.brandId } });
    if (!brand) {
      throw new AppError(422, 'BRAND_NOT_FOUND', 'The selected brand does not exist.');
    }
  }

  const data = {};
  if (payload.brandId !== undefined) data.brand_id = payload.brandId;
  if (payload.branchName !== undefined) data.branch_name = payload.branchName;
  if (payload.city !== undefined) data.city = payload.city;
  if (payload.address !== undefined) data.address = payload.address;
  if (payload.status !== undefined) data.status = payload.status;

  const branch = await prisma.branches.update({
    where: { branch_id: branchId },
    data,
    include: { brands: { select: { brand_name: true } } },
  });

  return mapBranch(branch);
}

module.exports = { list, getById, create, update };
