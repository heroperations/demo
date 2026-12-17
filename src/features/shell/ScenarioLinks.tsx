import type { ReactNode } from 'react';

import { useScenarioEntries } from './entries';

/** The dedicated HOA and construction entries, drawn by the menu that owns them. */
export const ScenarioLinks: React.FC<{ render: (label: string, onClick: () => void) => ReactNode }> = ({ render }) => {
  const entries = useScenarioEntries();
  return (
    <>
      {render('HOA resident link', entries.hoaResident)}
      {render('Construction package', entries.construction)}
    </>
  );
};
