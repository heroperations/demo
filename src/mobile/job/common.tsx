import { IonButton } from '@ionic/react';
import type { ReactNode } from 'react';

import { ROLE_LABEL } from '../../domain/permissions';
import type { Role } from '../../domain/types';
import { clearNotice } from '../../features/shell/ui';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

export const Step: React.FC<{ title: string; testId?: string; children: ReactNode }> = ({
  title,
  testId,
  children,
}) => (
  <section className="panel action" data-testid={testId}>
    <h2>{title}</h2>
    {children}
  </section>
);

export const Waiting: React.FC<{ role: Role }> = ({ role }) => <p className="muted">Waiting for {ROLE_LABEL[role]}.</p>;

/** The only role switch on a phone screen besides the header. */
export const ContinueAs: React.FC<{ role: Role }> = ({ role }) => {
  const setRole = useHerOpsStore((state) => state.setRole);
  return (
    <IonButton
      expand="block"
      fill="outline"
      onClick={() => {
        clearNotice();
        setRole(role);
      }}
    >
      Continue as {ROLE_LABEL[role]}
    </IonButton>
  );
};
