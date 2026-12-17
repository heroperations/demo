import { create } from 'zustand';

import type { Role } from '../domain/types';

export const useDemoSheet = create(() => ({ open: false }));
export const openDemoSheet = (): void => useDemoSheet.setState({ open: true });
export const useRoleSheet = create(() => ({ open: false }));
export const openRoleSheet = (): void => useRoleSheet.setState({ open: true });
export const closeRoleSheet = (): void => useRoleSheet.setState({ open: false });
export const closeDemoSheet = (): void => useDemoSheet.setState({ open: false });

/** Short enough to sit in a phone header beside the screen title. */
export const SHORT_ROLE: Record<Role, string> = {
  owner: 'Owner',
  estimator: 'Estimator',
  foreman: 'Foreman',
  employee: 'Field',
  accounting: 'Accounting',
};

export const jobPath = (jobId: string, section?: string): string =>
  section ? `/app/jobs/${jobId}/${section}` : `/app/jobs/${jobId}`;
