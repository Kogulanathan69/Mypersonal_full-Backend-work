import { AdminAccount, AdminAccountDetail, AdminDashboard, AdminStaff } from './admin-api';

/** Test fixtures for the admin pages. Fake data only. */
export const account = (over: Partial<AdminAccount> = {}): AdminAccount => ({
  userId: '00000000-0000-4000-8000-0000000000a1',
  email: 'ann@example.invalid',
  fullName: null,
  isActive: true,
  createdAtUtc: '2026-11-01T09:00:00Z',
  roles: [],
  projectCount: 2,
  ...over,
});

export const detail = (over: Partial<AdminAccountDetail> = {}): AdminAccountDetail => ({
  account: account(),
  staffModules: [],
  surveyCount: 1,
  reportCount: 0,
  architectRequestCount: 0,
  tokenVersion: 1,
  ...over,
});

export const staff = (over: Partial<AdminStaff> = {}): AdminStaff => ({
  userId: '00000000-0000-4000-8000-0000000000b1',
  email: 'sam@example.invalid',
  fullName: 'Sam Staff',
  isActive: true,
  modules: ['PROJECTS'],
  scopeVersion: 4,
  createdAtUtc: '2026-11-01T09:00:00Z',
  ...over,
});

export const dashboard: AdminDashboard = {
  customers: 12,
  staff: 3,
  admins: 1,
  projects: 30,
  surveysByStatus: { ACCEPTED: 20, PENDING: 2 },
  generationJobsByStatus: { SUCCEEDED: 9 },
  reportsByStatus: {},
  architectRequestsByStatus: {},
  pendingProposals: 4,
  openTasks: 5,
};
