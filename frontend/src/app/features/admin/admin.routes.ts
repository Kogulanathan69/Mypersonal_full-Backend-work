import { Routes } from '@angular/router';

const page = () => import('./admin-page').then((m) => m.AdminPage);
const accounts = () => import('./accounts-page').then((m) => m.AdminAccountsPage);

/** Admin portal routes. Every page needs the ADMIN role (`roleGuard('ADMIN')` on the parent). */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    title: 'Admin dashboard',
    loadComponent: () => import('./dashboard-page').then((m) => m.AdminDashboardPage),
  },
  { path: 'accounts', title: 'Accounts', loadComponent: accounts, data: { customersOnly: false } },
  {
    path: 'accounts/:userId',
    title: 'Account',
    loadComponent: () => import('./account-detail-page').then((m) => m.AdminAccountDetailPage),
  },
  { path: 'customers', title: 'Customers', loadComponent: accounts, data: { customersOnly: true } },
  {
    path: 'staff',
    title: 'Staff',
    loadComponent: () => import('./staff-page').then((m) => m.AdminStaffPage),
  },
  { path: 'tasks', title: 'Tasks', loadComponent: page, data: { section: 'tasks' } },
  { path: 'audit', title: 'Audit log', loadComponent: page, data: { section: 'audit' } },
  {
    path: 'monitoring/:kind',
    title: 'Monitoring',
    loadComponent: page,
    data: { section: 'monitoring' },
  },
  // Earlier URLs keep working.
  { path: 'users', pathMatch: 'full', redirectTo: 'accounts' },
  { path: 'system', pathMatch: 'full', redirectTo: 'audit' },
  { path: 'settings', pathMatch: 'full', redirectTo: 'audit' },
  { path: 'projects', pathMatch: 'full', redirectTo: 'monitoring/projects' },
  { path: 'surveys', pathMatch: 'full', redirectTo: 'monitoring/surveys' },
  { path: 'jobs', pathMatch: 'full', redirectTo: 'monitoring/generation-jobs' },
  { path: 'exports', pathMatch: 'full', redirectTo: 'monitoring/reports' },
];
