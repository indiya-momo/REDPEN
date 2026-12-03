import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./appDialog.js', () => ({
  showAppAlert: vi.fn(async () => {}),
}));

vi.mock('./userProfileCloud.js', () => ({
  ensureLocalPlanFromCloud: vi.fn(async () => 'free'),
}));

import { showAppAlert } from './appDialog.js';
import { ensureLocalPlanFromCloud } from './userProfileCloud.js';
import {
  assertPaidCheckResultsOrAlert,
  assertPaidShareOrAlert,
  canViewWorkHistory,
  isPaidUser,
  resolveUserPlan,
} from './paidPlanGate.js';

describe('paidPlanGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_BETA_QUOTA_ADMIN_UIDS', '');
    vi.stubEnv('VITE_BETA_QUOTA_ADMIN_EMAILS', '');
  });

  it('resolveUserPlan / isPaidUser', async () => {
    vi.mocked(ensureLocalPlanFromCloud).mockResolvedValueOnce('paid');
    await expect(resolveUserPlan('u1')).resolves.toBe('paid');
    vi.mocked(ensureLocalPlanFromCloud).mockResolvedValueOnce('paid');
    await expect(isPaidUser('u1')).resolves.toBe(true);
    vi.mocked(ensureLocalPlanFromCloud).mockResolvedValueOnce('free');
    await expect(isPaidUser('u1')).resolves.toBe(false);
  });

  it('canViewWorkHistory: 유료·관리자만', async () => {
    vi.mocked(ensureLocalPlanFromCloud).mockResolvedValueOnce('free');
    await expect(canViewWorkHistory('u1', '')).resolves.toBe(false);

    vi.mocked(ensureLocalPlanFromCloud).mockResolvedValueOnce('paid');
    await expect(canViewWorkHistory('u1', '')).resolves.toBe(true);

    const prevUids = import.meta.env.VITE_BETA_QUOTA_ADMIN_UIDS;
    import.meta.env.VITE_BETA_QUOTA_ADMIN_UIDS = 'admin-uid';
    vi.resetModules();
    vi.doMock('./userProfileCloud.js', () => ({
      ensureLocalPlanFromCloud: vi.fn(async () => 'free'),
    }));
    const { canViewWorkHistory: canView } = await import('./paidPlanGate.js');
    await expect(canView('admin-uid', '')).resolves.toBe(true);
    import.meta.env.VITE_BETA_QUOTA_ADMIN_UIDS = prevUids;
  });

  it('assertPaidShareOrAlert: paid 통과, free 알림', async () => {
    vi.mocked(ensureLocalPlanFromCloud).mockResolvedValueOnce('paid');
    await expect(assertPaidShareOrAlert('u1')).resolves.toBe(true);
    expect(showAppAlert).not.toHaveBeenCalled();

    vi.mocked(ensureLocalPlanFromCloud).mockResolvedValueOnce('free');
    await expect(assertPaidShareOrAlert('u1')).resolves.toBe(false);
    expect(showAppAlert).toHaveBeenCalledTimes(1);
  });

  it('assertPaidCheckResultsOrAlert: free 알림', async () => {
    vi.mocked(ensureLocalPlanFromCloud).mockResolvedValueOnce('free');
    await expect(assertPaidCheckResultsOrAlert('u1')).resolves.toBe(false);
    expect(showAppAlert).toHaveBeenCalledTimes(1);
  });
});
