import {
  BadgeCheck,
  Banknote,
  Building2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Megaphone,
  PieChart,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { ROUTE_PERMISSIONS } from '../auth/permissions';

/**
 * Sidebar structure. Each entry declares the permission that makes it reachable, so the
 * navigation is filtered from one place instead of repeating role checks.
 */
export const navigationSections = [
  {
    label: 'Work',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, permission: ROUTE_PERMISSIONS.dashboard },
      { to: '/campaigns', label: 'Campaigns', icon: Megaphone, permission: ROUTE_PERMISSIONS.campaigns },
      { to: '/assignments', label: 'Assignments', icon: ClipboardList, permission: ROUTE_PERMISSIONS.assignments },
      { to: '/visits', label: 'Visits', icon: Eye, permission: ROUTE_PERMISSIONS.visits },
      { to: '/reviews', label: 'Report reviews', icon: BadgeCheck, permission: ROUTE_PERMISSIONS.reviews },
    ],
  },
  {
    label: 'Directory',
    items: [
      { to: '/brands', label: 'Brands', icon: Building2, permission: ROUTE_PERMISSIONS.brands },
      { to: '/branches', label: 'Branches', icon: MapPin, permission: ROUTE_PERMISSIONS.branches },
      { to: '/shoppers', label: 'Shoppers', icon: Users, permission: ROUTE_PERMISSIONS.shoppers },
      { to: '/employees', label: 'Employees', icon: UserCog, permission: ROUTE_PERMISSIONS.employees },
    ],
  },
  {
    label: 'Finance',
    items: [
      { to: '/financials', label: 'Financial overview', icon: PieChart, permission: ROUTE_PERMISSIONS.financialOverview },
      { to: '/invoices', label: 'Client invoices', icon: FileText, permission: ROUTE_PERMISSIONS.invoices },
      { to: '/client-payments', label: 'Client payments', icon: Banknote, permission: ROUTE_PERMISSIONS.clientPayments },
      { to: '/receivables', label: 'Receivables', icon: Clock, permission: ROUTE_PERMISSIONS.receivables },
      { to: '/profitability', label: 'Campaign profitability', icon: TrendingUp, permission: ROUTE_PERMISSIONS.profitability },
      { to: '/payments', label: 'Shopper payments', icon: Wallet, permission: ROUTE_PERMISSIONS.payments },
    ],
  },
  {
    label: 'Configure',
    items: [
      { to: '/criteria', label: 'Evaluation criteria', icon: ListChecks, permission: ROUTE_PERMISSIONS.criteria },
    ],
  },
];

/** Filters the navigation for the current session: unreachable items and empty sections go. */
export function visibleNavigationSections({ hasPermission }) {
  return navigationSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => hasPermission(item.permission)),
    }))
    .filter((section) => section.items.length > 0);
}
