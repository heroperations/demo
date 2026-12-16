import { create } from 'zustand';

import type { Command } from '../../domain/types';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

export interface Notice {
  text: string;
  tone: 'ok' | 'error';
}

export const useNotice = create<{ notice: Notice | null }>(() => ({ notice: null }));

export const notify = (text: string, tone: Notice['tone'] = 'ok'): void =>
  useNotice.setState({ notice: { text, tone } });

export const clearNotice = (): void => useNotice.setState({ notice: null });

/** Runs a business command and tells the user what happened. */
export function act(command: Command, success: string): boolean {
  const reason = useHerOpsStore.getState().run(command);
  notify(reason ?? success, reason ? 'error' : 'ok');
  return !reason;
}
