import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useEffect, useRef, type ReactNode } from 'react';

import { ROLE_LABEL } from '../domain/permissions';
import { clearNotice, useNotice } from '../features/shell/ui';
import { useStorageStatus } from '../stores/persistence';
import { useHerOpsStore } from '../stores/useHerOpsStore';

import { openRoleSheet, SHORT_ROLE } from './ui';

const Notices: React.FC = () => {
  const notice = useNotice((state) => state.notice);
  const { saveFailed, recovered, updated } = useStorageStatus();
  return (
    <>
      {notice && (
        <div className={`notice ${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          <span>{notice.text}</span>
          <button type="button" onClick={clearNotice}>
            Dismiss
          </button>
        </div>
      )}
      {saveFailed && (
        <div className="notice error" role="alert">
          This browser is not saving progress. Changes will be lost on refresh.
        </div>
      )}
      {updated && (
        <div className="notice" role="status">
          The demo was updated, so your saved changes were reset to the new starting data.
        </div>
      )}
      {recovered && (
        <div className="notice error" role="status">
          Saved demo data could not be read, so the starting data was restored.
        </div>
      )}
    </>
  );
};

/**
 * The inside of a phone screen: a titled header, a scrolling body and, when there is something to do, a
 * fixed action. Each route owns one `IonPage` around it that never remounts. A page swapped out later is
 * unknown to the router outlet and stays invisible.
 */
export const MobileScreen: React.FC<{
  title: string;
  /** Where the back button leads when the screen was opened directly. */
  back?: string;
  footer?: ReactNode;
  /** The body returns to the top when this changes. */
  resetKey?: string;
  children: ReactNode;
}> = ({ title, back, footer, resetKey, children }) => {
  const role = useHerOpsStore((state) => state.role);
  const content = useRef<HTMLIonContentElement>(null);

  useEffect(() => {
    void content.current?.scrollToTop?.();
  }, [resetKey]);

  return (
    <>
      <IonHeader className="m-header">
        <IonToolbar>
          {back && (
            <IonButtons slot="start">
              <IonBackButton defaultHref={back} text="" aria-label="Back" />
            </IonButtons>
          )}
          <IonTitle data-testid="app-title">{title}</IonTitle>
          <IonButtons slot="end">
            <IonButton className="m-role" aria-label={`Change role, now ${ROLE_LABEL[role]}`} onClick={openRoleSheet}>
              {SHORT_ROLE[role]} ▾
            </IonButton>
          </IonButtons>
        </IonToolbar>
        <Notices />
      </IonHeader>
      <IonContent ref={content}>{children}</IonContent>
      {footer && (
        <IonFooter className="m-footer">
          <div className="m-actions">{footer}</div>
        </IonFooter>
      )}
    </>
  );
};

/** A short task that does not deserve its own screen. */
export const Sheet: React.FC<{ title: string; open: boolean; onClose: () => void; children: ReactNode }> = ({
  title,
  open,
  onClose,
  children,
}) => (
  <IonModal isOpen={open} onDidDismiss={onClose}>
    <IonHeader>
      <IonToolbar>
        <IonTitle>{title}</IonTitle>
        <IonButtons slot="end">
          <IonButton onClick={onClose}>Done</IonButton>
        </IonButtons>
      </IonToolbar>
      <Notices />
    </IonHeader>
    <IonContent>
      <div className="page">{children}</div>
    </IonContent>
  </IonModal>
);
