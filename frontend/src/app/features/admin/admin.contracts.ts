import { declareContract } from '../../core/api/contract-status';

const EVIDENCE =
  'BuildMind-Platform develop cd99aef: AdministrationEndpointModule.cs, AdministrationContracts.cs, ADMIN-FRONTEND-INTEGRATION.md';

type Method = 'GET' | 'POST' | 'PUT';
const verified = (id: string, method: Method, path: string) =>
  declareContract({ id, owner: 'F', status: 'VERIFIED', method, path, evidence: EVIDENCE });

/** Admin portal operations. Every route needs an active ADMIN role, read fresh per request. */
export const ADMIN_CONTRACTS = {
  modules: verified('admin.modules', 'GET', '/api/v1/admin/modules'),
  dashboard: verified('admin.dashboard', 'GET', '/api/v1/admin/dashboard'),
  customersList: verified('admin.customers.list', 'GET', '/api/v1/admin/customers'),
  accountsList: verified('admin.accounts.list', 'GET', '/api/v1/admin/accounts'),
  accountDetail: verified('admin.accounts.detail', 'GET', '/api/v1/admin/accounts/{userId}'),
  accountSuspend: verified(
    'admin.accounts.suspend',
    'POST',
    '/api/v1/admin/accounts/{userId}/suspend',
  ),
  accountActivate: verified(
    'admin.accounts.activate',
    'POST',
    '/api/v1/admin/accounts/{userId}/activate',
  ),
  accountRole: verified('admin.accounts.roles', 'POST', '/api/v1/admin/accounts/{userId}/roles'),
  accountInvitation: verified(
    'admin.accounts.invitation',
    'POST',
    '/api/v1/admin/accounts/{userId}/invitation',
  ),
  staffList: verified('admin.staff.list', 'GET', '/api/v1/admin/staff'),
  staffCreate: verified('admin.staff.create', 'POST', '/api/v1/admin/staff'),
  staffModules: verified('admin.staff.modules', 'PUT', '/api/v1/admin/staff/{userId}/modules'),
  staffTemporaryPassword: verified(
    'admin.staff.temporaryPassword',
    'POST',
    '/api/v1/admin/staff/{userId}/temporary-password',
  ),
  proposalsList: verified('admin.proposals.list', 'GET', '/api/v1/admin/proposals'),
  proposalApprove: verified(
    'admin.proposals.approve',
    'POST',
    '/api/v1/admin/proposals/{proposalId}/approve',
  ),
  proposalReject: verified(
    'admin.proposals.reject',
    'POST',
    '/api/v1/admin/proposals/{proposalId}/reject',
  ),
  tasksList: verified('admin.tasks.list', 'GET', '/api/v1/admin/tasks'),
  tasksCreate: verified('admin.tasks.create', 'POST', '/api/v1/admin/tasks'),
  tasksDetail: verified('admin.tasks.detail', 'GET', '/api/v1/admin/tasks/{taskId}'),
  tasksStatus: verified('admin.tasks.status', 'POST', '/api/v1/admin/tasks/{taskId}/status'),
  policiesList: verified('admin.policies.list', 'GET', '/api/v1/admin/policies'),
  policiesSet: verified('admin.policies.set', 'PUT', '/api/v1/admin/policies/{key}'),
  auditList: verified('admin.audit.list', 'GET', '/api/v1/admin/audit'),
  auditVerify: verified('admin.audit.verify', 'GET', '/api/v1/admin/audit/verify'),
  monitoring: verified('admin.monitoring', 'GET', '/api/v1/admin/monitoring/{kind}'),
} as const;

/** Monitoring kinds that exist on the backend. Anything else is not a real operation. */
export const MONITORING_KINDS = [
  { kind: 'projects', label: 'Projects' },
  { kind: 'surveys', label: 'Survey uploads' },
  { kind: 'generation-jobs', label: 'Generation jobs' },
  { kind: 'reports', label: 'Reports' },
  { kind: 'architect-requests', label: 'Architect requests' },
] as const;
