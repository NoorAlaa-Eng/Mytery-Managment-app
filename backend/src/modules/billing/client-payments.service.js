const { Prisma } = require('@prisma/client');
const prisma = require('../../config/prisma');
const AppError = require('../../utils/app-error');
const { toDateOnly, toIsoString, dateOnlyToDate, businessToday } = require('../../utils/serialize');
const auditService = require('../../services/audit.service');
const calc = require('./billing.calculations');

const paymentInclude = {
  brands: { select: { brand_id: true, brand_name: true } },
  employees: { select: { employee_id: true, full_name: true } },
  clientpaymentallocations: {
    orderBy: { allocation_id: 'asc' },
    include: {
      clientinvoices: { select: { invoice_id: true, invoice_number: true, status: true } },
    },
  },
};

function mapPayment(payment) {
  const allocatedTotal = calc.round2(
    payment.clientpaymentallocations.reduce((sum, allocation) => sum + Number(allocation.allocated_amount), 0)
  );
  return {
    clientPaymentId: payment.client_payment_id,
    brandId: payment.brands.brand_id,
    brandName: payment.brands.brand_name,
    paymentDate: toDateOnly(payment.payment_date),
    amount: calc.round2(payment.amount),
    allocatedTotal,
    paymentMethod: payment.payment_method,
    transactionReference: payment.transaction_reference,
    notes: payment.notes,
    recordedBy: payment.employees.full_name,
    recordedById: payment.employees.employee_id,
    createdAt: toIsoString(payment.created_at),
    allocations: payment.clientpaymentallocations.map((allocation) => ({
      allocationId: allocation.allocation_id,
      invoiceId: allocation.clientinvoices.invoice_id,
      invoiceNumber: allocation.clientinvoices.invoice_number,
      invoiceStatus: allocation.clientinvoices.status,
      allocatedAmount: calc.round2(allocation.allocated_amount),
    })),
  };
}

async function list({ brandId, from, to, search, skip, take }) {
  const where = {
    ...(brandId ? { brand_id: brandId } : {}),
    ...(from || to
      ? {
          payment_date: {
            ...(from ? { gte: dateOnlyToDate(from) } : {}),
            ...(to ? { lte: dateOnlyToDate(to) } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { transaction_reference: { contains: search } },
            { notes: { contains: search } },
            { brands: { brand_name: { contains: search } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await prisma.$transaction([
    prisma.clientpayments.count({ where }),
    prisma.clientpayments.findMany({
      where,
      orderBy: [{ payment_date: 'desc' }, { client_payment_id: 'desc' }],
      skip,
      take,
      include: paymentInclude,
    }),
  ]);

  return { total, items: rows.map(mapPayment) };
}

async function getById(clientPaymentId) {
  const payment = await prisma.clientpayments.findUnique({
    where: { client_payment_id: clientPaymentId },
    include: paymentInclude,
  });
  if (!payment) {
    throw new AppError(404, 'CLIENT_PAYMENT_NOT_FOUND', 'The requested client payment does not exist.');
  }
  return mapPayment(payment);
}

async function lockInvoices(tx, invoiceIds, brandId) {
  const ids = [...new Set(invoiceIds)].sort((a, b) => a - b);
  const locked = await tx.$queryRaw`
    SELECT invoice_id, brand_id, status
    FROM ClientInvoices
    WHERE invoice_id IN (${Prisma.join(ids)})
    ORDER BY invoice_id
    FOR UPDATE
  `;

  // Raw MySQL results return unsigned integers as BigInt; normalise before comparing.
  const byId = new Map(
    locked.map((row) => [
      Number(row.invoice_id),
      { invoiceId: Number(row.invoice_id), brandId: Number(row.brand_id), status: row.status },
    ])
  );
  for (const invoiceId of ids) {
    const invoice = byId.get(invoiceId);
    if (!invoice) {
      throw new AppError(422, 'INVOICE_NOT_FOUND', `Invoice ${invoiceId} does not exist.`, { invoiceId });
    }
    if (invoice.brandId !== brandId) {
      throw new AppError(
        422,
        'ALLOCATION_BRAND_MISMATCH',
        'A payment can only be allocated to invoices of the same brand.',
        { invoiceId, invoiceBrandId: invoice.brandId, paymentBrandId: brandId }
      );
    }
    if (invoice.status === 'draft') {
      throw new AppError(409, 'INVOICE_NOT_ISSUED', `Invoice ${invoiceId} is still a draft and cannot receive payments.`, {
        invoiceId,
      });
    }
    if (invoice.status === 'void') {
      throw new AppError(409, 'INVOICE_VOID', `Invoice ${invoiceId} is void and cannot receive payments.`, {
        invoiceId,
      });
    }
  }

  const balances = await tx.$queryRaw`
    SELECT invoice_id, invoice_total, paid_total, outstanding_amount, display_status
    FROM vw_client_invoice_balances
    WHERE invoice_id IN (${Prisma.join(ids)})
  `;
  const balanceByInvoice = new Map(
    balances.map((row) => [Number(row.invoice_id), calc.round2(row.outstanding_amount)])
  );

  for (const [invoiceId, outstanding] of balanceByInvoice) {
    if (!(outstanding > 0)) {
      throw new AppError(409, 'INVOICE_ALREADY_PAID', `Invoice ${invoiceId} has no outstanding balance.`, {
        invoiceId,
      });
    }
  }

  return balanceByInvoice;
}

/** Builds the allocation rows for a payment, validating every rule with the locked data. */
function buildAllocationRows(payment, allocations, balanceByInvoice) {
  let plan;
  try {
    plan = calc.planAllocations(
      Number(payment.amount) - Number(payment.allocated_total ?? 0),
      allocations,
      balanceByInvoice
    );
  } catch (error) {
    throw new AppError(422, 'ALLOCATION_INVALID', error.message);
  }

  const rows = plan.lines.map((line) => ({
    client_payment_id: Number(payment.client_payment_id),
    invoice_id: line.invoiceId,
    brand_id: Number(payment.brand_id),
    allocated_amount: line.amount.toFixed(2),
  }));

  return { plan, rows };
}

async function recordAllocations(tx, paymentRow, allocations, brandId) {
  const balanceByInvoice = await lockInvoices(tx, allocations.map((line) => line.invoiceId), brandId);
  const { rows } = buildAllocationRows(paymentRow, allocations, balanceByInvoice);
  await tx.clientpaymentallocations.createMany({ data: rows });
  return rows.length;
}

async function create(payload, actorEmployeeId, audit) {
  const paymentDate = payload.paymentDate;
  const today = businessToday();
  if (paymentDate > today) {
    throw new AppError(422, 'PAYMENT_DATE_IN_FUTURE', 'A received payment cannot be dated in the future.', {
      paymentDate,
      today,
    });
  }

  const allocations = payload.allocations ?? [];
  if (allocations.length === 0) {
    throw new AppError(
      422,
      'ALLOCATION_REQUIRED',
      'A received payment must be allocated to at least one open invoice.'
    );
  }

  const amount = calc.round2(payload.amount);
  const requestedTotal = calc.round2(allocations.reduce((sum, line) => sum + Number(line.amount), 0));
  if (requestedTotal !== amount) {
    throw new AppError(
      422,
      'ALLOCATION_TOTAL_MISMATCH',
      'The allocations must add up to the amount received. A receipt is always applied in full.',
      { amount, requestedTotal }
    );
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const brand = await tx.brands.findUnique({
        where: { brand_id: payload.brandId },
        select: { brand_id: true },
      });
      if (!brand) {
        throw new AppError(422, 'BRAND_NOT_FOUND', 'The selected brand does not exist.');
      }

      const payment = await tx.clientpayments.create({
        data: {
          brand_id: payload.brandId,
          payment_date: dateOnlyToDate(paymentDate),
          amount: payload.amount.toFixed(2),
          payment_method: payload.paymentMethod,
          transaction_reference: payload.transactionReference ?? null,
          notes: payload.notes ?? null,
          recorded_by: actorEmployeeId,
        },
      });

      await recordAllocations(
        tx,
        { ...payment, allocated_total: 0 },
        allocations,
        payload.brandId
      );

      await auditService.recordInTransaction(tx, {
        ...audit,
        resource: 'client_payments',
        action: 'record',
        resourceId: payment.client_payment_id,
        outcome: 'success',
      });

      return payment;
    });

    return getById(created.client_payment_id);
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError(
        409,
        'DUPLICATE_PAYMENT_REFERENCE',
        'A received payment with this transaction reference already exists.'
      );
    }
    throw error;
  }
}

/** Invoices of a brand that can still receive money - used by the allocation form. */
async function openInvoices(brandId) {
  const rows = await prisma.$queryRaw`
    SELECT invoice_id, invoice_number, issue_date, due_date, invoice_total, paid_total,
           outstanding_amount, display_status
    FROM vw_client_invoice_balances
    WHERE brand_id = ${brandId}
      AND display_status IN ('issued', 'partially_paid', 'overdue')
      AND outstanding_amount > 0
    ORDER BY due_date ASC, invoice_id ASC
  `;
  return rows.map((row) => ({
    invoiceId: Number(row.invoice_id),
    invoiceNumber: row.invoice_number,
    issueDate: toDateOnly(row.issue_date),
    dueDate: toDateOnly(row.due_date),
    invoiceTotal: calc.round2(row.invoice_total),
    paidTotal: calc.round2(row.paid_total),
    outstandingAmount: calc.round2(row.outstanding_amount),
    status: row.display_status,
  }));
}

module.exports = { list, getById, create, openInvoices, mapPayment };
