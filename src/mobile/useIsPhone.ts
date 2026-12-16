import { useSyncExternalStore } from 'react';

/** Matches `IonSplitPane when="lg"`: below it the sidebar is gone and the phone app takes over. */
const QUERY = '(max-width: 991px)';

const subscribe = (onChange: () => void): (() => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
};

export const useIsPhone = (): boolean => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
