import { IonAlert, IonButton, IonContent, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { SCENARIO_JOB_ID } from '../../data/requests';
import { hasScenarioJob, JUMP_TARGETS } from '../../data/seed';
import { dateTime } from '../../domain/format';
import { ROLE_LABEL } from '../../domain/permissions';
import { STAGE_INFO } from '../../domain/stages';
import type { Role, Stage } from '../../domain/types';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { clearNotice, notify } from './ui';

export const RoleSelect: React.FC<{ label: string }> = ({ label }) => {
  const role = useHerOpsStore((state) => state.role);
  const setRole = useHerOpsStore((state) => state.setRole);
  return (
    <select
      className="role-select"
      aria-label={label}
      value={role}
      onChange={(event) => {
        clearNotice();
        setRole(event.target.value as Role);
      }}
    >
      {Object.entries(ROLE_LABEL).map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  );
};

const DemoPanel: React.FC<{ open: boolean; onClose: () => void; extra?: ReactNode }> = ({ open, onClose, extra }) => {
  const { data, jumpTo, reset, simulateRequest, simulateConstruction, setWeatherRisk, advance } = useHerOpsStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [target, setTarget] = useState<Stage>('estimated');
  const [confirm, setConfirm] = useState<'jump' | 'reset' | null>(null);
  const delivered = hasScenarioJob(data);

  const go = (path: string) => {
    onClose();
    // Ionic's phone outlet blanks the screen if asked to open the page already showing.
    if (path !== pathname) navigate(path);
  };

  return (
    <IonModal isOpen={open} onDidDismiss={onClose}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Demo controls</IonTitle>
          <IonButton slot="end" fill="clear" onClick={onClose}>
            Close
          </IonButton>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div className="page" data-testid="demo-panel">
          <p className="hint">
            Demonstration mode. Role switching shows how permissions behave. It is not sign-in or security. Data is
            saved only in this browser.
          </p>
          <section className="panel">
            <h2>Role and time</h2>
            <RoleSelect label="Demo role" />
            <p className="muted">Demo clock: {dateTime(data.now)}</p>
            <div className="buttons">
              <IonButton fill="outline" className="small" onClick={() => advance(60)}>
                Advance 1 hour
              </IonButton>
              <IonButton fill="outline" className="small" onClick={() => advance(240)}>
                Advance 4 hours
              </IonButton>
            </div>
          </section>
          {extra}
          <section className="panel">
            <h2>Scenario</h2>
            <div className="buttons">
              <IonButton
                onClick={() => {
                  simulateRequest();
                  go(`/app/jobs/${SCENARIO_JOB_ID}`);
                }}
              >
                {delivered ? 'Resume guided demo' : 'Start guided demo'}
              </IonButton>
              <IonButton
                fill="outline"
                disabled={data.projects.some((item) => item.id === 'proj-alder-bend')}
                onClick={() => {
                  simulateConstruction(true);
                  notify('A construction request arrived with nine attachments (simulated email, fictional package).');
                  go('/app/jobs/job-3102');
                }}
              >
                Simulate construction email with attachments
              </IonButton>
              <IonButton
                fill="outline"
                disabled={data.projects.some((item) => item.id === 'proj-alder-bend')}
                onClick={() => {
                  simulateConstruction(false);
                  notify('A construction request arrived with no attachments. Attach the sample files by hand.');
                  go('/app/jobs/job-3102');
                }}
              >
                Simulate construction email, attach by hand
              </IonButton>
              <IonButton
                fill="outline"
                disabled={delivered}
                onClick={() => {
                  simulateRequest();
                  notify('A new excavation request arrived in the inbox (simulated email).');
                  go('/app/inbox');
                }}
              >
                Simulate incoming request
              </IonButton>
              <IonButton fill="outline" onClick={() => setWeatherRisk(!data.weatherRisk)}>
                {data.weatherRisk ? 'Clear weather risk' : 'Simulate weather risk'}
              </IonButton>
            </div>
            {delivered && <p className="hint">The scenario request has already arrived. Reset to receive it again.</p>}
          </section>
          <section className="panel">
            <h2>Jump to a stage</h2>
            <p className="muted">Rebuilds sample data by replaying real actions, so every rule still applies.</p>
            <div className="buttons">
              <label className="field">
                Workflow stage
                <select value={target} onChange={(event) => setTarget(event.target.value as Stage)}>
                  {JUMP_TARGETS.map((stage) => (
                    <option key={stage} value={stage}>
                      {STAGE_INFO[stage].label}
                    </option>
                  ))}
                </select>
              </label>
              <IonButton fill="outline" onClick={() => setConfirm('jump')}>
                Load stage
              </IonButton>
            </div>
          </section>
          <section className="panel">
            <h2>Reset</h2>
            <IonButton color="danger" fill="outline" onClick={() => setConfirm('reset')}>
              Reset demonstration data
            </IonButton>
          </section>
        </div>
      </IonContent>
      <IonAlert
        isOpen={confirm !== null}
        header={confirm === 'jump' ? 'Replace demo progress?' : 'Reset demo data?'}
        message={
          confirm === 'jump'
            ? `Current progress is replaced with sample data at "${STAGE_INFO[target].label}".`
            : 'All demonstration progress is replaced with the starting data.'
        }
        buttons={[
          { text: 'Cancel', role: 'cancel' },
          {
            text: confirm === 'jump' ? 'Replace' : 'Reset',
            role: 'destructive',
          },
        ]}
        // Act only once the confirmation is gone: closing both overlays at once leaves Ionic's app
        // hidden from assistive technology.
        onDidDismiss={({ detail }) => {
          setConfirm(null);
          if (detail.role !== 'destructive') return;
          if (confirm === 'jump') {
            jumpTo(target);
            notify(`Loaded the scenario at "${STAGE_INFO[target].label}".`);
            go(`/app/jobs/${SCENARIO_JOB_ID}`);
          } else {
            reset();
            notify('Demonstration data was reset.');
            go('/app/dashboard');
          }
        }}
      />
    </IonModal>
  );
};

export default DemoPanel;
