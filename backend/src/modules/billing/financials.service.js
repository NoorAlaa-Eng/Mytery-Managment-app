const { Prisma } = require('@prisma/client');
const prisma = require('../../config/prisma');
const { businessToday } = require('../../utils/serialize');
const calc = require('./billing.calculations');

/**
 * Financial reporting. Every figure comes from the SQL views in
 * database/schema/00_master_install.sql (section 4), so the definition of "outstanding",
 * "overdue" or "campaign revenue" exists once, in SQL, and can be demonstrated.
 *
 * Calculation bases:
 *   invoiced      invoices ISSUED inside the period (drafts and void are never revenue)
 *   collected     money RECEIVED from brands inside the period (payment_date)
 *   outstanding   point in time: issued invoices still short, whatever the period
 *   overdue       point in time: those of them past their due date today
 *   shopper fees  agreed assignment fees for assignments dated inside the period
 *   margin        revenue - shopper cost on that same basis (GROSS CAMPAIGN MARGIN,
 *                 never "profit": agency operating costs are outside this system)
 */

function normalisePeriod({ from, to }) {
  const today = businessToday();
  return { from: from ?? null, to: to ?? today };
}

function periodFilter(column, { from, to }) {
  const parts = [Prisma.sql`1 = 1`];
  if (from) parts.push(Prisma.sql`${column} >= ${from}`);
  if (to) parts.push(Prisma.sql`${column} <= ${to}`);
  return Prisma.join(parts, ' AND ');
}

async function overview(query) {
  const period = normalisePeriod(query);
  const where = periodFilter(Prisma.sql`issue_date`, period);
  const paymentWhere = periodFilter(Prisma.sql`p.payment_date`, period);

  const [invoicedRows, cashRows, positionRows, ageingRows, feeRows, shopperPaidRows, shopperPendingRows, generalRevenueRows] =
    await Promise.all([
      prisma.$queryRaw`
        SELECT COUNT(*) AS invoice_count,
               COALESCE(SUM(invoice_total), 0) AS invoiced,
               COALESCE(SUM(paid_total), 0) AS collected_against_invoices
        FROM vw_client_invoice_balances
        WHERE document_status = 'issued' AND ${where}
      `,
      prisma.$queryRaw`
        SELECT COALESCE(SUM(p.amount), 0) AS cash_received,
               COALESCE(SUM(a.allocated), 0) AS allocated
        FROM ClientPayments p
        LEFT JOIN (
          SELECT client_payment_id, SUM(allocated_amount) AS allocated
          FROM ClientPaymentAllocations GROUP BY client_payment_id
        ) a ON a.client_payment_id = p.client_payment_id
        WHERE ${paymentWhere}
      `,
      prisma.$queryRaw`
        SELECT
          COALESCE(SUM(CASE WHEN display_status IN ('issued', 'partially_paid', 'overdue')
                            THEN outstanding_amount ELSE 0 END), 0) AS outstanding,
          COALESCE(SUM(CASE WHEN display_status = 'overdue' THEN outstanding_amount ELSE 0 END), 0) AS overdue,
          COALESCE(SUM(CASE WHEN display_status = 'overdue' THEN 1 ELSE 0 END), 0) AS overdue_count,
          COALESCE(SUM(CASE WHEN display_status IN ('issued', 'partially_paid', 'overdue')
                            THEN 1 ELSE 0 END), 0) AS open_invoice_count,
          COALESCE(SUM(CASE WHEN document_status = 'draft' THEN 1 ELSE 0 END), 0) AS draft_count,
          COALESCE(SUM(CASE WHEN document_status = 'void' THEN 1 ELSE 0 END), 0) AS void_count
        FROM vw_client_invoice_balances
      `,
      prisma.$queryRaw`
        SELECT CASE
                 WHEN days_overdue = 0 THEN 'current'
                 WHEN days_overdue <= 30 THEN '1-30'
                 WHEN days_overdue <= 60 THEN '31-60'
                 ELSE '61+'
               END AS bucket,
               COALESCE(SUM(outstanding_amount), 0) AS amount,
               COUNT(*) AS invoice_count
        FROM vw_client_invoice_balances
        WHERE display_status IN ('issued', 'partially_paid', 'overdue') AND outstanding_amount > 0
        GROUP BY bucket
      `,
      prisma.$queryRaw`
        SELECT COALESCE(SUM(fee_amount), 0) AS shopper_fees
        FROM Assignments WHERE ${periodFilter(Prisma.sql`assigned_date`, period)}
      `,
      prisma.$queryRaw`
        SELECT COALESCE(SUM(amount), 0) AS shopper_paid
        FROM Payments
        WHERE payment_status = 'paid' AND payment_date IS NOT NULL
          AND ${periodFilter(Prisma.sql`DATE(payment_date)`, period)}
      `,
      prisma.$queryRaw`
        SELECT COALESCE(SUM(amount), 0) AS shopper_pending
        FROM Payments WHERE payment_status = 'pending'
      `,
      prisma.$queryRaw`
        SELECT COALESCE(SUM(it.line_total), 0) AS general_revenue
        FROM ClientInvoiceItems it
        JOIN ClientInvoices i ON i.invoice_id = it.invoice_id
        WHERE i.status = 'issued' AND it.campaign_id IS NULL AND ${periodFilter(Prisma.sql`i.issue_date`, period)}
      `,
    ]);

  const invoiced = calc.round2(invoicedRows[0].invoiced);
  const cashReceived = calc.round2(cashRows[0].cash_received);
  const allocated = calc.round2(cashRows[0].allocated);
  const shopperFees = calc.round2(feeRows[0].shopper_fees);
  const shopperPaid = calc.round2(shopperPaidRows[0].shopper_paid);
  const shopperPending = calc.round2(shopperPendingRows[0].shopper_pending);
  const generalRevenue = calc.round2(generalRevenueRows[0].general_revenue);

  const ageing = new Map(ageingRows.map((row) => [row.bucket, row]));
  const ageingBuckets = calc.AGEING_BUCKETS.map((bucket) => ({
    bucket,
    amount: calc.round2(ageing.get(bucket)?.amount ?? 0),
    invoiceCount: Number(ageing.get(bucket)?.invoice_count ?? 0),
  }));

  return {
    period,
    receivables: {
      invoiced,
      invoiceCount: Number(invoicedRows[0].invoice_count),
      collected: cashReceived,
      appliedToInvoicesInPeriod: allocated,
      outstanding: calc.round2(positionRows[0].outstanding),
      overdue: calc.round2(positionRows[0].overdue),
      overdueCount: Number(positionRows[0].overdue_count),
      openInvoiceCount: Number(positionRows[0].open_invoice_count),
      draftCount: Number(positionRows[0].draft_count),
      voidCount: Number(positionRows[0].void_count),
      ageing: ageingBuckets,
    },
    payables: {
      shopperFees,
      shopperPaid,
      shopperPending,
      shopperOutstanding: calc.round2(shopperFees - shopperPaid),
    },
    profitability: {
      grossMarginCollected: calc.grossMargin(cashReceived, shopperFees),
      grossMarginInvoiced: calc.grossMargin(invoiced, shopperFees),
      generalServiceRevenue: generalRevenue,
      campaignAttributedRevenue: calc.round2(invoiced - generalRevenue),
    },
  };
}

async function receivables({ brandId } = {}) {
  const rows = await prisma.$queryRaw`
    SELECT brand_id, brand_name, brand_status, issued_invoice_count, draft_invoice_count,
           void_invoice_count, invoiced_total, collected_total, outstanding_total, overdue_total
    FROM vw_brand_receivables
    WHERE (${brandId ?? null} IS NULL OR brand_id = ${brandId ?? null})
    ORDER BY outstanding_total DESC, brand_name ASC
  `;

  const totals = rows.reduce(
    (accumulator, row) => ({
      invoiced: calc.round2(accumulator.invoiced + Number(row.invoiced_total)),
      collected: calc.round2(accumulator.collected + Number(row.collected_total)),
      outstanding: calc.round2(accumulator.outstanding + Number(row.outstanding_total)),
      overdue: calc.round2(accumulator.overdue + Number(row.overdue_total)),
    }),
    { invoiced: 0, collected: 0, outstanding: 0, overdue: 0 }
  );

  return {
    totals,
    brands: rows.map((row) => ({
      brandId: Number(row.brand_id),
      brandName: row.brand_name,
      brandStatus: row.brand_status,
      issuedInvoiceCount: Number(row.issued_invoice_count),
      draftInvoiceCount: Number(row.draft_invoice_count),
      voidInvoiceCount: Number(row.void_invoice_count),
      invoiced: calc.round2(row.invoiced_total),
      collected: calc.round2(row.collected_total),
      outstanding: calc.round2(row.outstanding_total),
      overdue: calc.round2(row.overdue_total),
    })),
  };
}

async function campaigns(query) {
  const period = normalisePeriod(query);
  const filters = [Prisma.sql`1 = 1`];
  if (query.from) filters.push(Prisma.sql`start_date <= ${period.to}`);
  if (query.to) filters.push(Prisma.sql`end_date >= ${period.from ?? '1900-01-01'}`);
  if (query.brandId) filters.push(Prisma.sql`brand_id = ${query.brandId}`);
  const where = Prisma.join(filters, ' AND ');

  const rows = await prisma.$queryRaw`
    SELECT campaign_id, campaign_name, campaign_status, start_date, end_date, brand_id, brand_name,
           invoiced_revenue, collected_revenue, outstanding_receivable, shopper_cost_total,
           shopper_paid_total, shopper_pending_total, shopper_outstanding,
           gross_margin_collected, gross_margin_invoiced
    FROM vw_campaign_financials
    WHERE ${where}
    ORDER BY invoiced_revenue DESC, campaign_id ASC
  `;

  return rows.map((row) => ({
    campaignId: Number(row.campaign_id),
    campaignName: row.campaign_name,
    campaignStatus: row.campaign_status,
    startDate: row.start_date ? new Date(row.start_date).toISOString().slice(0, 10) : null,
    endDate: row.end_date ? new Date(row.end_date).toISOString().slice(0, 10) : null,
    brandId: Number(row.brand_id),
    brandName: row.brand_name,
    invoicedRevenue: calc.round2(row.invoiced_revenue),
    collectedRevenue: calc.round2(row.collected_revenue),
    outstandingReceivable: calc.round2(row.outstanding_receivable),
    shopperCostTotal: calc.round2(row.shopper_cost_total),
    shopperPaidTotal: calc.round2(row.shopper_paid_total),
    shopperPendingTotal: calc.round2(row.shopper_pending_total),
    shopperOutstanding: calc.round2(row.shopper_outstanding),
    grossMarginCollected: calc.round2(row.gross_margin_collected),
    grossMarginInvoiced: calc.round2(row.gross_margin_invoiced),
  }));
}

async function revenue(query) {
  const period = normalisePeriod(query);
  const groupBy = query.groupBy ?? 'brand';
  const where = periodFilter(Prisma.sql`p.payment_date`, period);

  if (groupBy === 'month') {
    const rows = await prisma.$queryRaw`
      SELECT DATE_FORMAT(p.payment_date, '%Y-%m') AS period_key,
             COALESCE(SUM(a.allocated_amount), 0) AS collected
      FROM ClientPaymentAllocations a
      JOIN ClientPayments p ON p.client_payment_id = a.client_payment_id
      WHERE ${where}
      GROUP BY period_key
      ORDER BY period_key ASC
    `;
    return {
      period,
      groupBy,
      rows: rows.map((row) => ({ key: row.period_key, collected: calc.round2(row.collected) })),
    };
  }

  const filters = [where];
  if (query.brandId) filters.push(Prisma.sql`b.brand_id = ${query.brandId}`);
  const rows = await prisma.$queryRaw`
    SELECT b.brand_id, b.brand_name, COALESCE(SUM(a.allocated_amount), 0) AS collected,
           COUNT(DISTINCT p.client_payment_id) AS payment_count
    FROM ClientPaymentAllocations a
    JOIN ClientPayments p ON p.client_payment_id = a.client_payment_id
    JOIN Brands b ON b.brand_id = p.brand_id
    WHERE ${Prisma.join(filters, ' AND ')}
    GROUP BY b.brand_id, b.brand_name
    ORDER BY collected DESC, b.brand_name ASC
  `;
  return {
    period,
    groupBy,
    rows: rows.map((row) => ({
      key: String(row.brand_id),
      brandId: Number(row.brand_id),
      label: row.brand_name,
      collected: calc.round2(row.collected),
      paymentCount: Number(row.payment_count),
    })),
  };
}

async function clients() {
  const rows = await prisma.brands.findMany({
    orderBy: { brand_name: 'asc' },
    select: { brand_id: true, brand_name: true, status: true },
  });
  return rows.map((row) => ({
    brandId: row.brand_id,
    brandName: row.brand_name,
    status: row.status,
  }));
}

module.exports = { overview, receivables, campaigns, revenue, clients };
