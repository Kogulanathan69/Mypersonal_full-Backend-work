import {
  AdminAccount,
  AdminAccountDetail,
  AdminDashboard,
  AdminPolicy,
  AdminProposal,
  AdminStaff,
  AdminTask,
  AdminTaskDetail,
} from './admin-api';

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

export const proposal = (over: Partial<AdminProposal> = {}): AdminProposal => ({
  proposalId: '00000000-0000-4000-8000-0000000000c1',
  module: 'SYSTEM_POLICIES',
  targetType: 'SYSTEM_POLICY',
  targetKey: 'support.contact',
  changeType: 'UPSERT',
  baseVersion: 1,
  payloadJson: '{"email":"help@example.invalid"}',
  status: 'PENDING',
  proposedBy: '00000000-0000-4000-8000-0000000000b1',
  proposedAtUtc: '2026-11-20T09:00:00Z',
  reviewedBy: null,
  reviewedAtUtc: null,
  reviewNote: null,
  rowVersion: 5,
  ...over,
});

export const adminTask = (over: Partial<AdminTask> = {}): AdminTask => ({
  taskId: '00000000-0000-4000-8000-0000000000d1',
  title: 'Review survey batch',
  description: 'Check scale bars.',
  module: 'PROJECTS',
  projectId: null,
  assignedTo: staff().userId,
  createdBy: '00000000-0000-4000-8000-000000000002',
  status: 'OPEN',
  version: 7,
  createdAtUtc: '2026-11-20T09:00:00Z',
  updatedAtUtc: '2026-11-21T09:00:00Z',
  ...over,
});

export const taskDetail = (over: Partial<AdminTask> = {}): AdminTaskDetail => ({
  task: adminTask(over),
  notes: [
    {
      noteId: '00000000-0000-4000-8000-0000000000e1',
      taskId: adminTask().taskId,
      authorId: staff().userId,
      kind: 'STATUS',
      body: 'Started the review.',
      createdAtUtc: '2026-11-21T09:00:00Z',
    },
  ],
});

export const policy = (over: Partial<AdminPolicy> = {}): AdminPolicy => ({
  key: 'support.contact',
  valueJson: '{"email":"support@example.invalid"}',
  version: 3,
  updatedBy: null,
  updatedAtUtc: '2026-11-20T09:00:00Z',
  ...over,
});
