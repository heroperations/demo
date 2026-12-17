import {
  IonActionSheet,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
} from '@ionic/react';
import { ellipsisHorizontal } from 'ionicons/icons';
import { useEffect } from 'react';
import { Navigate, Route, useLocation } from 'react-router-dom';

import { COMPANY } from '../data/catalog';
import { SCENARIO_JOB_ID } from '../data/requests';
import { canSee, type ModuleKey, ROLE_LABEL, rolesForModule } from '../domain/permissions';
import type { Role } from '../domain/types';
import { NeedsRole, Panel } from '../features/shell/Common';
import DemoPanel from '../features/shell/DemoPanel';
import { ShiftControls } from '../features/shell/GuideBar';
import Icon from '../features/shell/Icon';
import { ScenarioLinks } from '../features/shell/ScenarioLinks';
import { MODULES } from '../features/shell/modules';
import { userName } from '../features/shell/names';
import { clearNotice, clearOldNotice } from '../features/shell/ui';
import { useActorId, useData, useHerOpsStore } from '../stores/useHerOpsStore';

import HomeScreen from './Home';
import { MobileScreen } from './MobileScreen';
import InspectScreen from './job/InspectScreen';
import JobScreen from './job/JobScreen';
import SectionScreen from './job/SectionScreen';
import { PHONE_PAGES } from './lists';
import { closeDemoSheet, closeRoleSheet, openDemoSheet, useDemoSheet, useRoleSheet } from './ui';

import './mobile.css';

/** Home, then up to three daily destinations for the role. Everything else sits under More. */
const TABS: Record<Role, ModuleKey[]> = {
  owner: ['dashboard', 'inbox', 'jobs', 'schedule'],
  estimator: ['dashboard', 'jobs', 'estimates', 'suppliers'],
  foreman: ['dashboard', 'inbox', 'jobs', 'schedule'],
  employee: ['dashboard', 'jobs', 'schedule'],
  accounting: ['dashboard', 'jobs', 'invoices', 'financials'],
};

/** An existing page inside the phone frame, limited to the roles that may see it. */
const ModuleScreen: React.FC<{ module: ModuleKey; page: React.FC }> = ({ module, page: Content }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const item = MODULES.find((entry) => entry.key === module)!;
  return (
    <IonPage>
      <MobileScreen title={item.short} back={TABS[role].includes(module) ? undefined : '/app/more'}>
        <div className="m-module">
          {canSee(data, role, module) ? (
            <Content />
          ) : (
            <div className="page">
              <Panel>
                <p>The {ROLE_LABEL[role]} role does not include this area.</p>
                <NeedsRole roles={rolesForModule(data, module)} what={item.label} />
              </Panel>
            </div>
          )}
        </div>
      </MobileScreen>
    </IonPage>
  );
};

const MoreScreen: React.FC = () => {
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const items = MODULES.filter((item) => canSee(data, role, item.key) && !TABS[role].includes(item.key));
  return (
    <IonPage>
      <MobileScreen title="More">
        <nav aria-label="Modules">
          <IonList>
            {items.map((item) => (
              <IonItem key={item.key} routerLink={`/app/${item.key}`} detail>
                <span className="m-icon" slot="start">
                  <Icon icon={item.icon} />
                </span>
                <IonLabel>{item.label}</IonLabel>
              </IonItem>
            ))}
            <ScenarioLinks
              render={(label, onClick) => (
                <IonItem key={label} button detail onClick={onClick}>
                  <IonLabel>{label}</IonLabel>
                </IonItem>
              )}
            />
            <IonItem button detail onClick={openDemoSheet}>
              <IonLabel>Demo tools</IonLabel>
            </IonItem>
            <IonItem routerLink="/" routerDirection="root">
              <IonLabel>Product homepage</IonLabel>
            </IonItem>
          </IonList>
        </nav>
        <p className="page muted">{COMPANY} (fictional)</p>
      </MobileScreen>
    </IonPage>
  );
};

/** Demonstration controls that have no place on a working screen. */
const PhoneDemoControls: React.FC = () => {
  const data = useData();
  const role = useHerOpsStore((state) => state.role);
  const me = useActorId();
  const setEmployee = useHerOpsStore((state) => state.setEmployee);
  const job = data.jobs.find((item) => item.id === SCENARIO_JOB_ID);
  const crew = job?.dispatch?.employeeIds ?? [];
  if (!job || (job.stage !== 'dispatched' && job.stage !== 'in_progress')) return null;
  return (
    <section className="panel">
      <h2>Days on site</h2>
      <div className="buttons">
        <ShiftControls job={job} />
      </div>
      {role === 'employee' && crew.length > 1 && (
        <label className="field">
          Viewing as
          <select value={me} onChange={(event) => setEmployee(event.target.value)}>
            {crew.map((id) => (
              <option key={id} value={id}>
                {userName(data, id)}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
};

const MobileLayout: React.FC<{ pages: Record<ModuleKey, React.FC> }> = ({ pages }) => {
  const role = useHerOpsStore((state) => state.role);
  const open = useDemoSheet((state) => state.open);
  const roleOpen = useRoleSheet((state) => state.open);
  const setRole = useHerOpsStore((state) => state.setRole);
  const { pathname } = useLocation();

  useEffect(() => clearNotice, []);
  useEffect(clearOldNotice, [pathname]);
  useEffect(() => closeDemoSheet, []);
  useEffect(() => closeRoleSheet, []);

  return (
    <>
      <IonTabs>
        <IonRouterOutlet>
          <Route path="dashboard" element={<HomeScreen />} />
          <Route path="more" element={<MoreScreen />} />
          <Route path="jobs/:jobId" element={<JobScreen />} />
          <Route path="jobs/:jobId/inspect" element={<InspectScreen />} />
          <Route path="jobs/:jobId/:section" element={<SectionScreen />} />
          {MODULES.filter((item) => item.key !== 'dashboard').map((item) => (
            <Route
              key={item.key}
              path={item.key}
              element={<ModuleScreen module={item.key} page={PHONE_PAGES[item.key] ?? pages[item.key]} />}
            />
          ))}
          <Route index element={<Navigate to="/app/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
        </IonRouterOutlet>
        <IonTabBar key={role} slot="bottom" className="m-tabs">
          {[
            ...TABS[role].map((key) => {
              const item = MODULES.find((entry) => entry.key === key)!;
              return (
                <IonTabButton key={key} tab={key} href={`/app/${key}`}>
                  <Icon icon={item.icon} />
                  <IonLabel>{item.short}</IonLabel>
                </IonTabButton>
              );
            }),
            <IonTabButton key="more" tab="more" href="/app/more">
              <Icon icon={ellipsisHorizontal} />
              <IonLabel>More</IonLabel>
            </IonTabButton>,
          ]}
        </IonTabBar>
      </IonTabs>
      <IonActionSheet
        isOpen={roleOpen}
        header="Switch role"
        onDidDismiss={({ detail }) => {
          closeRoleSheet();
          if (detail.data?.demo) openDemoSheet();
        }}
        buttons={[
          ...(Object.keys(ROLE_LABEL) as Role[]).map((value) => ({
            text: ROLE_LABEL[value],
            cssClass: value === role ? 'current-role' : undefined,
            handler: () => {
              clearNotice();
              setRole(value);
            },
          })),
          { text: 'Demo tools', data: { demo: true } },
          { text: 'Cancel', role: 'cancel' },
        ]}
      />
      <DemoPanel open={open} onClose={closeDemoSheet} extra={<PhoneDemoControls />} />
    </>
  );
};

export default MobileLayout;
