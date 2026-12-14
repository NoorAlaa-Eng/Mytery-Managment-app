const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');

function mapBrand(brand) {
  return {
    brandId: brand.brand_id,
    brandName: brand.brand_name,
    industryType: brand.industry_type,
    contactName: brand.contact_name,
    contactEmail: brand.contact_email,
    contactPhone: brand.contact_phone,
    status: brand.status,
    ...(brand._count
      ? { branchCount: brand._count.branches, campaignCount: brand._count.campaigns }
      : {}),
  };
}

async function list({ search, status, skip, take }) {
  const where = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { brand_name: { contains: search } },
            { industry_type: { contains: search } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.brands.count({ where }),
    prisma.brands.findMany({
      where,
      orderBy: { brand_name: 'asc' },
      skip,
      take,
      include: { _count: { select: { branches: true, campaigns: true } } },
    }),
  ]);

  return { total, items: rows.map(mapBrand) };
}

async function getById(brandId) {
  const brand = await prisma.brands.findUnique({
    where: { brand_id: brandId },
    include: {
      branches: { orderBy: { branch_name: 'asc' } },
      _count: { select: { branches: true, campaigns: true } },
    },
  });

  if (!brand) {
    throw new AppError(404, 'BRAND_NOT_FOUND', 'The requested brand does not exist.');
  }

  return {
    ...mapBrand(brand),
    branches: brand.branches.map((branch) => ({
      branchId: branch.branch_id,
      branchName: branch.branch_name,
      city: branch.city,
      address: branch.address,
      status: branch.status,
    })),
  };
}

async function create(payload) {
  const brand = await prisma.brands.create({
    data: {
      brand_name: payload.brandName,
      industry_type: payload.industryType ?? null,
      contact_name: payload.contactName ?? null,
      contact_email: payload.contactEmail ?? null,
      contact_phone: payload.contactPhone ?? null,
      status: payload.status ?? 'active',
    },
  });

  return mapBrand(brand);
}

async function update(brandId, payload) {
  const existing = await prisma.brands.findUnique({ where: { brand_id: brandId } });
  if (!existing) {
    throw new AppError(404, 'BRAND_NOT_FOUND', 'The requested brand does not exist.');
  }

  const data = {};
  if (payload.brandName !== undefined) data.brand_name = payload.brandName;
  if (payload.industryType !== undefined) data.industry_type = payload.industryType;
  if (payload.contactName !== undefined) data.contact_name = payload.contactName;
  if (payload.contactEmail !== undefined) data.contact_email = payload.contactEmail;
  if (payload.contactPhone !== undefined) data.contact_phone = payload.contactPhone;
  if (payload.status !== undefined) data.status = payload.status;

  const brand = await prisma.brands.update({ where: { brand_id: brandId }, data });
  return mapBrand(brand);
}

module.exports = { list, getById, create, update };
