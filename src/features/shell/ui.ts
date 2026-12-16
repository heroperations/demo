import { create } from 'zustand';

import type { Command } from '../../domain/types';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

export interface Notice {
  text: string;
  tone: 'ok' | 'error';
  at: number;
}

export const useNotice = create<{ notice: Notice | null }>(() => ({ notice: null }));

export const notify = (text: string, tone: Notice['tone'] = 'ok'): void =>
  useNotice.setState({ notice: { text, tone, at: Date.now() } });

export const clearNotice = (): void => useNotice.setState({ notice: null });

export const clearOldNotice = (): void => {
  const { notice } = useNotice.getState();
  if (notice && Date.now() - notice.at > 500) clearNotice();
};

/** Runs a business command and tells the user what happened. */
export function act(command: Command, success: string): boolean {
  const reason = useHerOpsStore.getState().run(command);
  notify(reason ?? success, reason ? 'error' : 'ok');
  return !reason;
}
