/**
 * Compact demonstration seed for the Mystery Shopper Management System.
 *
 * Run with: npm run seed
 *
 * This seed replaces the 17 business tables with a small, deterministic demonstration
 * dataset. It intentionally leaves the authentication tables and employee accounts
 * alone, so activation links and sessions survive a seed run.
 *
 * The dataset still exercises every relationship in the ERD:
 *   brands -> branches -> campaigns -> campaign branches -> assignments -> visits
 *   campaigns -> campaign criteria -> visit responses -> reviews
 *   assignments -> shopper payments
 *   brands -> client invoices -> invoice items -> client payments -> allocations
 *
 * DEMONSTRATION DATA - NO AFFILIATION WITH THE LISTED BRANDS.
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const d = (value) => new Date(`${value}T00:00:00.000Z`);
const dt = (value) => new Date(`${value}:00.000Z`);

const brandsSeed = [
  { key: 'btech', brand_name: 'B.TECH', industry_type: 'Electronics & home appliance retail' },
  { key: 'seoudi', brand_name: 'Seoudi Supermarket', industry_type: 'Supermarket & grocery retail' },
];

const branchesSeed = [
  { key: 'btech-maamoun', brand: 'btech', branch_name: 'Hassan El Maamoun', city: 'Cairo', address: '90 Hassan El Maamoun Street, Nasr City' },
  { key: 'btech-grandmall', brand: 'btech', branch_name: 'B.TECH X Grand Mall', city: 'Cairo', address: 'Grand Mall Building, Al-Lasilki Street, Maadi' },
  { key: 'seoudi-nasr', brand: 'seoudi', branch_name: 'Nasr City', city: 'Cairo', address: '8 Ismail El-Qabany Street, Nasr City' },
];

const employeesSeed = [
  { key: 'admin', full_name: 'Mohamed Ismail', email: 'mohamed.ismail@demo-agency.test', phone: '+20 100 000 0011', role: 'admin' },
  { key: 'manager', full_name: 'Nour Alaa', email: 'nour.alaa@demo-agency.test', phone: '+20 100 000 0012', role: 'manager' },
  { key: 'reviewer', full_name: 'Ahmed Walid', email: 'ahmed.walid@demo-agency.test', phone: '+20 100 000 0013', role: 'reviewer' },
  { key: 'finance', full_name: 'Mohamed Ehab', email: 'mohamed.ehab@demo-agency.test', phone: '+20 100 000 0014', role: 'finance' },
  { key: 'campaignManager', full_name: 'Mona Saleh', email: 'mona.saleh@demo-agency.test', phone: '+20 100 000 0015', role: 'campaign_manager' },
];

const shoppersSeed = [
  { key: 'mohamedAhmed', full_name: 'Mohamed Ahmed', phone: '+20 100 000 0021', email: 'mohamed.ahmed@demo-shopper.test', city: 'Cairo', join_date: '2026-03-12' },
  { key: 'ahmedSobhy', full_name: 'Ahmed Sobhy', phone: '+20 100 000 0022', email: 'ahmed.sobhy@demo-shopper.test', city: 'Giza', join_date: '2026-04-02' },
  { key: 'kareem', full_name: 'Kareem Ahmed', phone: '+20 100 000 0023', email: 'kareem.ahmed@demo-shopper.test', city: 'Cairo', join_date: '2026-05-18' },
  { key: 'mahmoud', full_name: 'Mahmoud Ezzat', phone: '+20 100 000 0024', email: 'mahmoud.ezzat@demo-shopper.test', city: 'Alexandria', join_date: '2026-06-07' },
  { key: 'ahmedMostafa', full_name: 'Ahmed Mostafa', phone: '+20 100 000 0025', email: 'ahmed.mostafa@demo-shopper.test', city: 'Giza', join_date: '2026-06-21' },
];

const criteriaSeed = [
  { key: 's1', criterion_name: 'Staff product knowledge', response_type: 'score', max_score: '5.00', description: 'Accuracy and depth of product information offered without prompting.' },
  { key: 's2', criterion_name: 'Customer assistance and attentiveness', response_type: 'score', max_score: '5.00', description: 'How quickly and willingly staff offered help.' },
  { key: 's5', criterion_name: 'Shelf organization and merchandising', response_type: 'score', max_score: '5.00', description: 'Ordering, facing and general presentation of shelves.' },
  { key: 's6', criterion_name: 'Price labelling accuracy', response_type: 'score', max_score: '5.00', description: 'Presence and accuracy of shelf price labels against the till price.' },
  { key: 's7', criterion_name: 'Checkout waiting time', response_type: 'score', max_score: '5.00', description: 'Time spent queuing before the transaction started.' },
  { key: 'y1', criterion_name: 'Freshness and expiry check passed', response_type: 'yes_no', max_score: null, description: 'Were displayed items within their freshness or expiry window?' },
  { key: 't1', criterion_name: 'Overall experience notes', response_type: 'text', max_score: null, description: 'Narrative summary of the visit in the shopper own words.' },
];

const campaignsSeed = [
  {
    key: 'btech-advisory',
    brand: 'btech',
    campaign_name: 'Electronics Advisory and Product Knowledge Audit',
    description: 'Assessment of advisory quality in electronics stores: product knowledge, assistance, shelf presentation and freshness checks.',
    start_date: '2026-12-01',
    end_date: '2027-01-20',
    status: 'active',
    branches: ['btech-maamoun', 'btech-grandmall'],
    criteria: [['s1', 40], ['s2', 30], ['s5', 20], ['y1', 10], ['t1', 0]],
  },
  {
    key: 'seoudi-standards',
    brand: 'seoudi',
    campaign_name: 'Shelf, Pricing and Checkout Standards',
    description: 'Grocery retail standards: shelf organization, price labelling and checkout waiting time.',
    start_date: '2026-12-01',
    end_date: '2026-12-08',
    status: 'completed',
    branches: ['seoudi-nasr'],
    criteria: [['s5', 40], ['s6', 30], ['s7', 30], ['t1', 0]],
  },
  {
    key: 'btech-weekend',
    brand: 'btech',
    campaign_name: 'B.TECH Weekend Experience (planned)',
    description: 'Planned weekend peak-hour study. This campaign is intentionally still in draft.',
    start_date: '2026-12-20',
    end_date: '2026-12-27',
    status: 'draft',
    branches: ['btech-grandmall'],
    criteria: [['s1', 50], ['s2', 50]],
  },
];

const assignmentsSeed = [
  { key: 'a1', campaign: 'btech-advisory', branch: 'btech-maamoun', shopper: 'mohamedAhmed', assigned_date: '2026-12-01', deadline: '2026-12-09', fee_amount: '1200.00', status: 'completed' },
  { key: 'a2', campaign: 'btech-advisory', branch: 'btech-grandmall', shopper: 'ahmedSobhy', assigned_date: '2026-12-01', deadline: '2026-12-20', fee_amount: '1200.00', status: 'in_progress' },
  { key: 'a3', campaign: 'seoudi-standards', branch: 'seoudi-nasr', shopper: 'kareem', assigned_date: '2026-12-01', deadline: '2026-12-08', fee_amount: '900.00', status: 'completed' },
  { key: 'a4', campaign: 'seoudi-standards', branch: 'seoudi-nasr', shopper: 'mahmoud', assigned_date: '2026-12-01', deadline: '2026-12-09', fee_amount: '900.00', status: 'assigned' },
  { key: 'a5', campaign: 'btech-advisory', branch: 'btech-maamoun', shopper: 'ahmedMostafa', assigned_date: '2026-12-01', deadline: '2026-12-10', fee_amount: '1000.00', status: 'completed' },
];

const visitsSeed = [
  { assignment: 'a1', visit_number: 1, visit_date: '2026-12-02', submitted_at: '2026-12-02T14:20', general_notes: 'Weekday afternoon visit. Two staff on the appliance floor.', profile: 'good' },
  { assignment: 'a2', visit_number: 1, visit_date: '2026-12-05', submitted_at: '2026-12-05T16:25', general_notes: 'First submission. Reviewer asked for more detail on the waiting time.', profile: 'correction' },
  { assignment: 'a2', visit_number: 2, visit_date: '2026-12-10', submitted_at: '2026-12-10T11:00', general_notes: 'Corrected follow-up submission with measured waiting time.', profile: 'good' },
  { assignment: 'a3', visit_number: 1, visit_date: '2026-12-03', submitted_at: '2026-12-03T18:40', general_notes: 'Evening visit with moderate footfall.', profile: 'good' },
  { assignment: 'a5', visit_number: 1, visit_date: '2026-12-04', submitted_at: '2026-12-04T13:10', general_notes: 'Short visit focused on product advice and shelf presentation.', profile: 'good' },
];

const reviewSeeds = [
  { assignment: 'a1', visit_number: 1, review_round: 1, decision: 'approved', feedback: 'Complete and consistent report. Approved.', reviewed_at: '2026-12-03T09:10' },
  { assignment: 'a2', visit_number: 1, review_round: 1, decision: 'correction_required', feedback: 'Waiting time is missing. Please record the actual minutes in a follow-up visit.', reviewed_at: '2026-12-06T10:00' },
  { assignment: 'a3', visit_number: 1, review_round: 1, decision: 'approved', feedback: 'Clear evidence for shelf and pricing standards. Approved.', reviewed_at: '2026-12-04T10:20' },
  { assignment: 'a5', visit_number: 1, review_round: 1, decision: 'approved', feedback: 'Approved. Product advice was documented well.', reviewed_at: '2026-12-05T09:00' },
];

const paymentsSeed = [
  { assignment: 'a1', amount: '1200.00', payment_status: 'paid', payment_method: 'bank_transfer', payment_date: '2026-12-09T10:00', transaction_reference: 'TRX-DEMO-1001' },
  { assignment: 'a3', amount: '900.00', payment_status: 'paid', payment_method: 'cash', payment_date: '2026-12-08T12:30', transaction_reference: 'TRX-DEMO-1002' },
  { assignment: 'a5', amount: '1000.00', payment_status: 'pending', payment_method: null, payment_date: null, transaction_reference: null },
];

const invoicesSeed = [
  {
    invoice_number: 'INV-2026-0001',
    brand: 'btech',
    issue_date: '2026-12-02',
    due_date: '2027-01-01',
    status: 'issued',
    notes: 'Electronics advisory programme, December cycle.',
    items: [
      { campaign: 'btech-advisory', description: 'Advisory audit - fixed campaign fee', pricing_type: 'fixed', quantity: 1, unit_price: '4500.00' },
    ],
  },
  {
    invoice_number: 'INV-2026-0002',
    brand: 'seoudi',
    issue_date: '2026-12-01',
    due_date: '2026-12-15',
    status: 'issued',
    notes: 'Grocery standards audit, billed per visit.',
    items: [
      { campaign: 'seoudi-standards', description: 'Mystery visits - shelf, pricing and checkout standards', pricing_type: 'per_visit', quantity: 2, unit_price: '900.00' },
    ],
  },
];

const clientPaymentsSeed = [
  {
    transaction_reference: 'TRX-CLIENT-2001',
    brand: 'btech',
    payment_date: '2026-12-08',
    amount: '3000.00',
    payment_method: 'bank_transfer',
    notes: 'First installment against invoice INV-2026-0001.',
    allocations: [{ invoice_number: 'INV-2026-0001', amount: '3000.00' }],
  },
];

const SCORE_PATTERN = [4, 5, 4, 3, 5];

function scoreFor(visitId, index, profile) {
  const base = SCORE_PATTERN[(visitId + index) % SCORE_PATTERN.length];
  const adjusted = profile === 'correction' ? base - 1 : base;
  return Math.max(1, Math.min(5, adjusted)).toFixed(2);
}

function textFor(profile) {
  return profile === 'correction'
    ? 'Staff were helpful, but the waiting time was not measured during the first visit.'
    : 'Well-organized visit. Staff explained the options clearly and the store was easy to navigate.';
}

async function resetDemoData() {
  const dependencyOrder = [
    'clientpaymentallocations',
    'clientpayments',
    'clientinvoiceitems',
    'clientinvoices',
    'payments',
    'reportreviews',
    'visitresponses',
    'visits',
    'assignments',
    'campaigncriteria',
    'campaignbranches',
    'campaigns',
    'branches',
    'brands',
    'shoppers',
    'evaluationcriteria',
  ];

  await prisma.$transaction(async (tx) => {
    for (const model of dependencyOrder) {
      await tx[model].deleteMany();
    }
  });
}

async function seedBrands() {
  const ids = {};
  for (const brand of brandsSeed) {
    const record = await prisma.brands.create({
      data: {
        brand_name: brand.brand_name,
        industry_type: brand.industry_type,
        contact_name: null,
        contact_email: null,
        contact_phone: null,
        status: 'active',
      },
    });
    ids[brand.key] = record.brand_id;
  }
  return ids;
}

async function seedBranches(brandIds) {
  const ids = {};
  for (const branch of branchesSeed) {
    const record = await prisma.branches.create({
      data: {
        brand_id: brandIds[branch.brand],
        branch_name: branch.branch_name,
        city: branch.city,
        address: branch.address,
        status: 'active',
      },
    });
    ids[branch.key] = record.branch_id;
  }
  return ids;
}

async function seedEmployees() {
  const ids = {};
  for (const employee of employeesSeed) {
    const record = await prisma.employees.upsert({
      where: { email: employee.email },
      update: {
        full_name: employee.full_name,
        phone: employee.phone,
        role: employee.role,
        status: 'active',
      },
      create: {
        full_name: employee.full_name,
        email: employee.email,
        phone: employee.phone,
        role: employee.role,
        status: 'active',
      },
    });
    ids[employee.key] = record.employee_id;
  }
  return ids;
}

async function seedShoppers() {
  const ids = {};
  for (const shopper of shoppersSeed) {
    const record = await prisma.shoppers.create({
      data: {
        full_name: shopper.full_name,
        phone: shopper.phone,
        email: shopper.email,
        city: shopper.city,
        join_date: d(shopper.join_date),
        status: 'active',
      },
    });
    ids[shopper.key] = record.shopper_id;
  }
  return ids;
}

async function seedCriteria() {
  const ids = {};
  for (const criterion of criteriaSeed) {
    const record = await prisma.evaluationcriteria.create({
      data: {
        criterion_name: criterion.criterion_name,
        description: criterion.description,
        response_type: criterion.response_type,
        max_score: criterion.max_score,
        status: 'active',
      },
    });
    ids[criterion.key] = record.criterion_id;
  }
  return ids;
}

async function seedCampaigns(brandIds) {
  const ids = {};
  const rows = [];
  for (const campaign of campaignsSeed) {
    const record = await prisma.campaigns.create({
      data: {
        brand_id: brandIds[campaign.brand],
        campaign_name: campaign.campaign_name,
        description: campaign.description,
        start_date: d(campaign.start_date),
        end_date: d(campaign.end_date),
        status: campaign.status,
      },
    });
    ids[campaign.key] = record.campaign_id;
    rows.push({ ...campaign, campaign_id: record.campaign_id });
  }
  return { ids, rows };
}

async function seedCampaignBranches(campaigns, branchIds) {
  const ids = {};
  for (const campaign of campaigns) {
    for (const branchKey of campaign.branches) {
      const record = await prisma.campaignbranches.create({
        data: {
          campaign_id: campaign.campaign_id,
          branch_id: branchIds[branchKey],
          planned_visit_count: campaign.status === 'draft' ? 1 : 2,
          scheduled_start_date: d(campaign.start_date),
          scheduled_end_date: d(campaign.end_date),
        },
      });
      ids[`${campaign.key}:${branchKey}`] = record.campaign_branch_id;
    }
  }
  return ids;
}

async function seedCampaignCriteria(campaigns, criterionIds) {
  for (const campaign of campaigns) {
    let displayOrder = 0;
    for (const [criterionKey, weight] of campaign.criteria) {
      displayOrder += 1;
      await prisma.campaigncriteria.create({
        data: {
          campaign_id: campaign.campaign_id,
          criterion_id: criterionIds[criterionKey],
          weight: weight.toFixed(2),
          is_required: true,
          display_order: displayOrder,
        },
      });
    }
  }
}

async function seedAssignments(campaignBranches, campaignIds, shopperIds) {
  const ids = {};
  for (const assignment of assignmentsSeed) {
    const campaignBranchId = campaignBranches[`${assignment.campaign}:${assignment.branch}`];
    if (!campaignBranchId) {
      throw new Error(`Missing campaign branch for assignment ${assignment.key}`);
    }

    const record = await prisma.assignments.create({
      data: {
        campaign_branch_id: campaignBranchId,
        shopper_id: shopperIds[assignment.shopper],
        assigned_date: d(assignment.assigned_date),
        deadline: d(assignment.deadline),
        fee_amount: assignment.fee_amount,
        status: assignment.status,
      },
    });
    ids[assignment.key] = {
      assignment_id: record.assignment_id,
      campaign_id: campaignIds[assignment.campaign],
      campaign_branch_id: campaignBranchId,
    };
  }
  return ids;
}

async function seedVisits(assignments) {
  const ids = {};
  for (const visit of visitsSeed) {
    const assignment = assignments[visit.assignment];
    if (!assignment) throw new Error(`Missing assignment ${visit.assignment}`);

    const record = await prisma.visits.create({
      data: {
        assignment_id: assignment.assignment_id,
        visit_number: visit.visit_number,
        visit_date: d(visit.visit_date),
        submitted_at: visit.submitted_at ? dt(visit.submitted_at) : null,
        general_notes: visit.general_notes,
      },
    });
    ids[`${visit.assignment}:${visit.visit_number}`] = {
      visit_id: record.visit_id,
      campaign_id: assignment.campaign_id,
      profile: visit.profile,
    };
  }
  return ids;
}

async function seedVisitResponses(visits) {
  const criteriaByCampaign = new Map();
  let written = 0;

  for (const visit of Object.values(visits)) {
    if (!criteriaByCampaign.has(visit.campaign_id)) {
      const configured = await prisma.campaigncriteria.findMany({
        where: { campaign_id: visit.campaign_id },
        orderBy: { display_order: 'asc' },
        include: { evaluationcriteria: true },
      });
      criteriaByCampaign.set(visit.campaign_id, configured);
    }

    const configured = criteriaByCampaign.get(visit.campaign_id);
    let index = 0;
    for (const criterion of configured) {
      index += 1;
      const type = criterion.evaluationcriteria.response_type;
      let score = null;
      let answerValue = null;

      if (type === 'score') {
        score = scoreFor(visit.visit_id, index, visit.profile);
      } else if (type === 'yes_no') {
        answerValue = index % 4 === 0 ? 'no' : 'yes';
      } else {
        answerValue = textFor(visit.profile);
      }

      await prisma.visitresponses.create({
        data: {
          visit_id: visit.visit_id,
          campaign_criterion_id: criterion.campaign_criterion_id,
          score,
          answer_value: answerValue,
          comments: null,
        },
      });
      written += 1;
    }
  }

  return written;
}

async function seedReviews(visits, employeeIds) {
  for (const review of reviewSeeds) {
    const visit = visits[`${review.assignment}:${review.visit_number}`];
    if (!visit) throw new Error(`Missing visit for review ${review.assignment}#${review.visit_number}`);

    await prisma.reportreviews.create({
      data: {
        visit_id: visit.visit_id,
        reviewer_id: employeeIds.reviewer,
        decision: review.decision,
        feedback: review.feedback,
        reviewed_at: dt(review.reviewed_at),
        review_round: review.review_round,
      },
    });
  }
}

async function seedPayments(assignments) {
  for (const payment of paymentsSeed) {
    const assignment = assignments[payment.assignment];
    if (!assignment) throw new Error(`Missing assignment ${payment.assignment}`);

    await prisma.payments.create({
      data: {
        assignment_id: assignment.assignment_id,
        amount: payment.amount,
        payment_status: payment.payment_status,
        payment_method: payment.payment_method,
        payment_date: payment.payment_date ? dt(payment.payment_date) : null,
        transaction_reference: payment.transaction_reference,
      },
    });
  }
}

function lineTotalOf(item) {
  return (Math.round(Number(item.quantity) * Number(item.unit_price) * 100) / 100).toFixed(2);
}

async function seedClientBilling(brandIds, campaignIds, employeeIds) {
  const invoiceIds = new Map();

  for (const invoice of invoicesSeed) {
    const record = await prisma.clientinvoices.create({
      data: {
        brand_id: brandIds[invoice.brand],
        invoice_number: invoice.invoice_number,
        issue_date: invoice.issue_date ? d(invoice.issue_date) : null,
        due_date: invoice.due_date ? d(invoice.due_date) : null,
        status: invoice.status,
        notes: invoice.notes,
        created_by: employeeIds.finance,
      },
    });
    invoiceIds.set(invoice.invoice_number, record.invoice_id);

    for (const item of invoice.items) {
      await prisma.clientinvoiceitems.create({
        data: {
          invoice_id: record.invoice_id,
          campaign_id: item.campaign ? campaignIds[item.campaign] : null,
          description: item.description,
          pricing_type: item.pricing_type,
          quantity: item.quantity.toFixed(2),
          unit_price: item.unit_price,
          line_total: lineTotalOf(item),
        },
      });
    }
  }

  for (const payment of clientPaymentsSeed) {
    const record = await prisma.clientpayments.create({
      data: {
        brand_id: brandIds[payment.brand],
        payment_date: d(payment.payment_date),
        amount: payment.amount,
        payment_method: payment.payment_method,
        notes: payment.notes,
        recorded_by: employeeIds.finance,
        transaction_reference: payment.transaction_reference,
      },
    });

    for (const allocation of payment.allocations) {
      await prisma.clientpaymentallocations.create({
        data: {
          client_payment_id: record.client_payment_id,
          invoice_id: invoiceIds.get(allocation.invoice_number),
          brand_id: brandIds[payment.brand],
          allocated_amount: allocation.amount,
        },
      });
    }
  }
}

async function report() {
  const [
    brands,
    branches,
    employees,
    shoppers,
    criteria,
    campaigns,
    campaignBranches,
    campaignCriteria,
    assignments,
    visits,
    responses,
    reviews,
    payments,
    invoices,
    invoiceItems,
    clientPayments,
    allocations,
  ] = await Promise.all([
    prisma.brands.count(),
    prisma.branches.count(),
    prisma.employees.count(),
    prisma.shoppers.count(),
    prisma.evaluationcriteria.count(),
    prisma.campaigns.count(),
    prisma.campaignbranches.count(),
    prisma.campaigncriteria.count(),
    prisma.assignments.count(),
    prisma.visits.count(),
    prisma.visitresponses.count(),
    prisma.reportreviews.count(),
    prisma.payments.count(),
    prisma.clientinvoices.count(),
    prisma.clientinvoiceitems.count(),
    prisma.clientpayments.count(),
    prisma.clientpaymentallocations.count(),
  ]);

  console.log('Compact seed complete. Current row counts:');
  console.table({
    brands,
    branches,
    employees,
    shoppers,
    criteria,
    campaigns,
    campaign_branches: campaignBranches,
    campaign_criteria: campaignCriteria,
    assignments,
    visits,
    visit_responses: responses,
    report_reviews: reviews,
    payments,
    client_invoices: invoices,
    client_invoice_items: invoiceItems,
    client_payments: clientPayments,
    client_payment_allocations: allocations,
  });
}

async function main() {
  await resetDemoData();

  const brandIds = await seedBrands();
  const branchIds = await seedBranches(brandIds);
  const employeeIds = await seedEmployees();
  const shopperIds = await seedShoppers();
  const criterionIds = await seedCriteria();
  const { ids: campaignIds, rows: campaignRows } = await seedCampaigns(brandIds);
  const campaignBranchIds = await seedCampaignBranches(campaignRows, branchIds);
  await seedCampaignCriteria(campaignRows, criterionIds);
  const assignmentIds = await seedAssignments(campaignBranchIds, campaignIds, shopperIds);
  const visitIds = await seedVisits(assignmentIds);
  const responseCount = await seedVisitResponses(visitIds);
  await seedReviews(visitIds, employeeIds);
  await seedPayments(assignmentIds);
  await seedClientBilling(brandIds, campaignIds, employeeIds);

  console.log(`Visit responses created: ${responseCount}`);
  await report();
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });