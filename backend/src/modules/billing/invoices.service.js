const { Prisma } = require('@prisma/client');
const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toDateOnly, toIsoString, toNumber, dateOnlyToDate, businessToday } = require('../../utils/serialize');
const auditService = require('../../services/audit.service');
const calc = require('./billing.calculations');

const DEFAULT_TERM_DAYS = 30;

const INVOICE_SELECT = Prisma.sql`
  invoice_id, invoice_number, brand_id, brand_name, document_status, issue_date, due_date,
  currency_code, notes, created_by, created_at, updated_at, item_count, invoice_total,
  paid_total, allocation_count, last_payment_date, outstanding_amount, display_status,
  days_overdue
`;

function mapInvoiceRow(row) {
  return {
    invoiceId: Number(row.invoice_id),
    invoiceNumber: row.invoice_number,
    brandId: Number(row.brand_id),
    brandName: row.brand_name,
    documentStatus: row.document_status,
    status: row.display_status,
    issueDate: toDateOnly(row.issue_date),
    dueDate: toDateOnly(row.due_date),
    currencyCode: row.currency_code,
    notes: row.notes,
    createdBy: Number(row.created_by),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    itemCount: Number(row.item_count ?? 0),
    invoiceTotal: calc.round2(row.invoice_total),
    paidTotal: calc.round2(row.paid_total),
    outstandingAmount: calc.round2(row.outstanding_amount),
    allocationCount: Number(row.allocation_count ?? 0),
    lastPaymentDate: toDateOnly(row.last_payment_date),
    daysOverdue: Number(row.days_overdue ?? 0),
  };
}

function mapItem(item) {
  return {
    invoiceItemId: item.invoice_item_id,
    campaignId: item.campaign_id,
    campaignName: item.campaigns ? item.campaigns.campaign_name : null,
    description: item.description,
    pricingType: item.pricing_type,
    quantity: toNumber(item.quantity),
    unitPrice: calc.round2(item.unit_price),
    lineTotal: calc.round2(item.line_total),
    createdAt: toIsoString(item.created_at),
  };
}

async function list({ brandId, campaignId, status, from, to, search, skip, take }) {
  const filters = [Prisma.sql`1 = 1`];
  if (brandId) filters.push(Prisma.sql`brand_id = ${brandId}`);
  if (status) filters.push(Prisma.sql`display_status = ${status}`);
  if (from) filters.push(Prisma.sql`issue_date >= ${from}`);
  if (to) filters.push(Prisma.sql`issue_date <= ${to}`);
  if (search) {
    const like = `%${search}%`;
    filters.push(Prisma.sql`(invoice_number LIKE ${like} OR brand_name LIKE ${like})`);
  }
  if (campaignId) {
    filters.push(
      Prisma.sql`EXISTS (SELECT 1 FROM ClientInvoiceItems it WHERE it.invoice_id = vw_client_invoice_balances.invoice_id AND it.campaign_id = ${campaignId})`
    );
  }

  const where = Prisma.join(filters, ' AND ');

  const rows = await prisma.$queryRaw`
    SELECT ${INVOICE_SELECT}
    FROM vw_client_invoice_balances
    WHERE ${where}
    ORDER BY invoice_id DESC
    LIMIT ${take} OFFSET ${skip}
  `;

  const [{ total }] = await prisma.$queryRaw`
    SELECT COUNT(*) AS total FROM vw_client_invoice_balances WHERE ${where}
  `;

  return { total: Number(total), items: rows.map(mapInvoiceRow) };
}

async function getById(invoiceId) {
  const rows = await prisma.$queryRaw`
    SELECT ${INVOICE_SELECT}
    FROM vw_client_invoice_balances
    WHERE invoice_id = ${invoiceId}
  `;
  if (rows.length === 0) {
    throw new AppError(404, 'INVOICE_NOT_FOUND', 'The requested invoice does not exist.');
  }

  const [items, allocations] = await Promise.all([
    prisma.clientinvoiceitems.findMany({
      where: { invoice_id: invoiceId },
      orderBy: { invoice_item_id: 'asc' },
      include: { campaigns: { select: { campaign_id: true, campaign_name: true } } },
    }),
    prisma.clientpaymentallocations.findMany({
      where: { invoice_id: invoiceId },
      orderBy: { created_at: 'asc' },
      include: {
        clientpayments: {
          select: {
            client_payment_id: true,
            payment_date: true,
            payment_method: true,
            transaction_reference: true,
            amount: true,
          },
        },
      },
    }),
  ]);

  const invoice = mapInvoiceRow(rows[0]);
  const itemRows = items.map(mapItem);
  const attributed = calc.attributeCollected(invoice.invoiceTotal, invoice.paidTotal, itemRows);

  return {
    ...invoice,
    items: attributed.map((item) => ({
      ...item,
      collectedAmount: item.collected,
      campaignId: item.campaignId,
    })),
    payments: allocations.map((allocation) => ({
      allocationId: allocation.allocation_id,
      clientPaymentId: allocation.client_payment_id,
      allocatedAmount: calc.round2(allocation.allocated_amount),
      createdAt: toIsoString(allocation.created_at),
      paymentDate: toDateOnly(allocation.clientpayments.payment_date),
      paymentMethod: allocation.clientpayments.payment_method,
      transactionReference: allocation.clientpayments.transaction_reference,
      paymentAmount: calc.round2(allocation.clientpayments.amount),
    })),
  };
}

async function assertBrand(brandId, tx = prisma) {
  const brand = await tx.brands.findUnique({ where: { brand_id: brandId }, select: { brand_id: true, status: true } });
  if (!brand) {
    throw new AppError(422, 'BRAND_NOT_FOUND', 'The selected brand does not exist.');
  }
  return brand;
}

/**
 * A campaign may only be billed on an invoice of its own brand. The database cannot
 * express this (the path goes invoice -> item -> campaign), so it is checked here and
 * covered by tests.
 */
async function assertCampaignsBelongToBrand(brandId, items, tx = prisma) {
  const campaignIds = [...new Set(items.map((item) => item.campaignId).filter(Boolean))];
  if (campaignIds.length === 0) return;
  const campaigns = await tx.campaigns.findMany({
    where: { campaign_id: { in: campaignIds } },
    select: { campaign_id: true, brand_id: true, campaign_name: true },
  });
  const found = new Map(campaigns.map((campaign) => [campaign.campaign_id, campaign]));
  for (const campaignId of campaignIds) {
    const campaign = found.get(campaignId);
    if (!campaign) {
      throw new AppError(422, 'CAMPAIGN_NOT_FOUND', `Campaign ${campaignId} does not exist.`, {
        campaignId,
      });
    }
    if (campaign.brand_id !== brandId) {
      throw new AppError(
        422,
        'CAMPAIGN_BRAND_MISMATCH',
        `Campaign "${campaign.campaign_name}" belongs to another brand, so it cannot be billed on this invoice.`,
        { campaignId, campaignBrandId: campaign.brand_id, invoiceBrandId: brandId }
      );
    }
  }
}

function buildItemRows(invoiceId, items) {
  return items.map((item) => ({
    invoice_id: invoiceId,
    campaign_id: item.campaignId ?? null,
    description: item.description.trim(),
    pricing_type: item.pricingType,
    quantity: item.quantity.toFixed(2),
    unit_price: item.unitPrice.toFixed(2),
    line_total: calc.lineTotal(item.quantity, item.unitPrice).toFixed(2),
  }));
}

function todayDateOnly() {
  return businessToday();
}

function addDays(dateOnly, days) {
  const date = dateOnlyToDate(dateOnly);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Invoice numbers are human readable and unique: INV-<year>-<sequence>. The sequence is
 * read inside the transaction; a concurrent insert that wins the race makes the unique
 * constraint reject this attempt and the call retries with the next number.
 */
async function nextInvoiceNumber(tx, attempt = 0) {
  const year = new Date().getUTCFullYear();
  const prefix = `INV-${year}-`;
  const rows = await tx.$queryRaw`
    SELECT COALESCE(MAX(CAST(SUBSTRING(invoice_number, ${prefix.length + 1}) AS UNSIGNED)), 0) AS last_sequence
    FROM ClientInvoices
    WHERE invoice_number LIKE ${`${prefix}%`}
  `;
  const sequence = Number(rows[0].last_sequence) + 1 + attempt;
  return `${prefix}${String(sequence).padStart(4, '0')}`;
}

async function create(payload, actorEmployeeId, audit) {
  await assertBrand(payload.brandId);
  await assertCampaignsBelongToBrand(payload.brandId, payload.items);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const invoice = await prisma.$transaction(async (tx) => {
        const invoiceNumber = await nextInvoiceNumber(tx, attempt);
        const created = await tx.clientinvoices.create({
          data: {
            brand_id: payload.brandId,
            invoice_number: invoiceNumber,
            status: 'draft',
            notes: payload.notes ?? null,
            created_by: actorEmployeeId,
          },
        });
        await tx.clientinvoiceitems.createMany({ data: buildItemRows(created.invoice_id, payload.items) });

        await auditService.recordInTransaction(tx, {
          ...audit,
          resource: 'client_invoices',
          action: 'create',
          resourceId: created.invoice_id,
          outcome: 'success',
        });

        return created;
      });

      return getById(invoice.invoice_id);
    } catch (error) {
      // P2002 = unique constraint (invoice_number lost the race): retry with the next one.
      if (error.code === 'P2002' && attempt < 2) continue;
      throw error;
    }
  }

  throw new AppError(409, 'INVOICE_NUMBER_CONFLICT', 'Could not allocate an invoice number, please retry.');
}

async function getDraftOrThrow(invoiceId, tx = prisma) {
  const invoice = await tx.clientinvoices.findUnique({ where: { invoice_id: invoiceId } });
  if (!invoice) {
    throw new AppError(404, 'INVOICE_NOT_FOUND', 'The requested invoice does not exist.');
  }
  if (invoice.status !== 'draft') {
    throw new AppError(
      409,
      'INVOICE_NOT_EDITABLE',
      `Only a draft invoice can be changed. This invoice is "${invoice.status}".`
    );
  }
  return invoice;
}

async function update(invoiceId, payload, audit) {
  const existing = await getDraftOrThrow(invoiceId);
  const brandId = payload.brandId ?? existing.brand_id;

  if (payload.brandId !== undefined && payload.brandId !== existing.brand_id) {
    await assertBrand(brandId);
  }
  if (payload.items) {
    await assertCampaignsBelongToBrand(brandId, payload.items);
  } else if (payload.brandId !== undefined && payload.brandId !== existing.brand_id) {
    const currentItems = await prisma.clientinvoiceitems.findMany({
      where: { invoice_id: invoiceId },
      select: { campaign_id: true },
    });
    await assertCampaignsBelongToBrand(
      brandId,
      currentItems.map((item) => ({ campaignId: item.campaign_id }))
    );
  }

  await prisma.$transaction(async (tx) => {
    const changed = await tx.clientinvoices.updateMany({
      where: { invoice_id: invoiceId, status: 'draft' },
      data: {
        ...(payload.brandId !== undefined ? { brand_id: brandId } : {}),
        ...(payload.notes !== undefined ? { notes: payload.notes } : {}),
      },
    });
    if (changed.count === 0) {
      throw new AppError(409, 'INVOICE_NOT_EDITABLE', 'The invoice is no longer a draft.');
    }

    if (payload.items) {
      await tx.clientinvoiceitems.deleteMany({ where: { invoice_id: invoiceId } });
      await tx.clientinvoiceitems.createMany({ data: buildItemRows(invoiceId, payload.items) });
    }

    await auditService.recordInTransaction(tx, {
      ...audit,
      resource: 'client_invoices',
      action: 'update',
      resourceId: invoiceId,
      outcome: 'success',
    });
  });

  return getById(invoiceId);
}

async function issue(invoiceId, payload, audit) {
  const invoice = await getDraftOrThrow(invoiceId);
  const items = await prisma.clientinvoiceitems.findMany({ where: { invoice_id: invoiceId } });
  if (items.length === 0) {
    throw new AppError(409, 'INVOICE_EMPTY', 'Add at least one invoice item before issuing the invoice.');
  }
  const total = calc.round2(items.reduce((sum, item) => sum + Number(item.line_total), 0));
  if (!(total > 0)) {
    throw new AppError(409, 'INVOICE_EMPTY', 'An invoice must bill a positive amount before it is issued.');
  }

  const issueDate = payload.issueDate ?? todayDateOnly();
  const dueDate = payload.dueDate ?? addDays(issueDate, DEFAULT_TERM_DAYS);
  if (dueDate < issueDate) {
    throw new AppError(422, 'INVOICE_DATE_INVALID', 'The due date cannot be earlier than the issue date.', {
      issueDate,
      dueDate,
    });
  }

  await prisma.$transaction(async (tx) => {
    const changed = await tx.clientinvoices.updateMany({
      where: { invoice_id: invoiceId, status: 'draft' },
      data: {
        status: 'issued',
        issue_date: dateOnlyToDate(issueDate),
        due_date: dateOnlyToDate(dueDate),
      },
    });
    if (changed.count === 0) {
      throw new AppError(409, 'INVOICE_NOT_EDITABLE', 'The invoice is no longer a draft.');
    }

    await auditService.recordInTransaction(tx, {
      ...audit,
      resource: 'client_invoices',
      action: 'issue',
      resourceId: invoiceId,
      outcome: 'success',
    });
  });

  return getById(invoiceId);
}

async function voidInvoice(invoiceId, payload, audit) {
  const invoice = await prisma.clientinvoices.findUnique({ where: { invoice_id: invoiceId } });
  if (!invoice) {
    throw new AppError(404, 'INVOICE_NOT_FOUND', 'The requested invoice does not exist.');
  }
  if (invoice.status === 'void') {
    throw new AppError(409, 'INVOICE_ALREADY_VOID', 'This invoice is already void.');
  }

  const allocated = await prisma.clientpaymentallocations.count({ where: { invoice_id: invoiceId } });
  if (allocated > 0) {
    throw new AppError(
      409,
      'INVOICE_HAS_PAYMENTS',
      'This invoice has payments allocated to it, so it cannot be voided. Refunds and credit notes are out of scope.'
    );
  }

  await prisma.$transaction(async (tx) => {
    const changed = await tx.clientinvoices.updateMany({
      where: { invoice_id: invoiceId, status: { in: ['draft', 'issued'] } },
      data: {
        status: 'void',
        ...(payload.reason ? { notes: payload.reason.slice(0, 500) } : {}),
      },
    });
    if (changed.count === 0) {
      throw new AppError(409, 'INVOICE_ALREADY_VOID', 'This invoice is already void.');
    }

    await auditService.recordInTransaction(tx, {
      ...audit,
      resource: 'client_invoices',
      action: 'void',
      resourceId: invoiceId,
      outcome: 'success',
    });
  });

  return getById(invoiceId);
}

module.exports = {
  list,
  getById,
  create,
  update,
  issue,
  voidInvoice,
  mapInvoiceRow,
  mapItem,
  DEFAULT_TERM_DAYS,
};
