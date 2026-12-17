import {
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonMenu,
  IonMenuButton,
  IonMenuToggle,
  IonSplitPane,
  IonTitle,
  IonToolbar,
  menuController,
} from '@ionic/react';
import { ellipsisHorizontal, optionsOutline } from 'ionicons/icons';
import { Fragment, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';

import { COMPANY } from '../../data/catalog';
import { canSee, type ModuleKey, ROLE_LABEL, rolesForModule } from '../../domain/permissions';
import MobileLayout from '../../mobile/MobileLayout';
import { useIsPhone } from '../../mobile/useIsPhone';
import { useStorageStatus } from '../../stores/persistence';
import { useData, useHerOpsStore } from '../../stores/useHerOpsStore';
import ApprovalsPage from '../approvals/ApprovalsPage';
import DashboardPage from '../dashboard/pages/DashboardPage';
import EstimatesPage from '../estimates/EstimatesPage';
import InvoicesPage from '../invoicing/InvoicesPage';
import JobPage from '../jobs/JobPage';
import JobsPage from '../jobs/JobsPage';
import InboxPage from '../requests/InboxPage';
import EquipmentPage from '../resources/EquipmentPage';
import FinancialsPage from '../resources/FinancialsPage';
import OpportunitiesPage from '../resources/OpportunitiesPage';
import RoadmapPage from '../resources/RoadmapPage';
import SubcontractorsPage from '../resources/SubcontractorsPage';
import SuppliersPage from '../resources/SuppliersPage';
import WorkforcePage from '../resources/WorkforcePage';
import SchedulePage from '../scheduling/SchedulePage';

import { NeedsRole, Page, Panel } from './Common';
import DemoPanel, { RoleSelect } from './DemoPanel';
import GuideBar from './GuideBar';
import Icon from './Icon';
import { ScenarioLinks } from './ScenarioLinks';
import { MODULES } from './modules';
import { clearNotice, clearOldNotice, useNotice } from './ui';

const PAGES: Record<ModuleKey, React.FC> = {
  dashboard: DashboardPage,
  inbox: InboxPage,
  jobs: JobsPage,
  estimates: EstimatesPage,
  approvals: ApprovalsPage,
  schedule: SchedulePage,
  invoices: InvoicesPage,
  workforce: WorkforcePage,
  equipment: EquipmentPage,
  suppliers: SuppliersPage,
  financials: FinancialsPage,
  opportunities: OpportunitiesPage,
  subcontractors: SubcontractorsPage,
  roadmap: RoadmapPage,
};

/** Headings shown above the first module of each group. */
const GROUPS: Partial<Record<ModuleKey, string>> = {
  dashboard: 'Operations',
  workforce: 'Resources',
  invoices: 'Money and growth',
};

const Gate: React.FC<{ module: ModuleKey }> = ({ module }) => {
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const Content = PAGES[module];
  if (canSee(data, role, module)) return <Content />;
  const label = MODULES.find((item) => item.key === module)!.label;
  return (
    <Page title={label}>
      <Panel>
        <p>The {ROLE_LABEL[role]} role does not include this area.</p>
        <NeedsRole roles={rolesForModule(data, module)} what={label} />
      </Panel>
    </Page>
  );
};

const DesktopLayout: React.FC = () => {
  const role = useHerOpsStore((state) => state.role);
  const data = useData();
  const { saveFailed, recovered, updated } = useStorageStatus();
  const notice = useNotice((state) => state.notice);
  const { pathname } = useLocation();
  const [demoOpen, setDemoOpen] = useState(false);

  useEffect(() => clearNotice, []);
  useEffect(clearOldNotice, [pathname]);

  const visible = MODULES.filter((item) => canSee(data, role, item.key));
  // Home, then up to three daily destinations for the role. Everything else sits under More.
  const preferred: ModuleKey[] =
    role === 'accounting'
      ? ['dashboard', 'jobs', 'invoices', 'financials']
      : ['dashboard', 'inbox', 'jobs', 'schedule'];
  const primary = visible.filter((item) => preferred.includes(item.key));
  const current = MODULES.find((item) => pathname.startsWith(`/app/${item.key}`));

  return (
    <IonSplitPane contentId="ops-main" when="lg" {...{ 'content-id': 'ops-main' }}>
      <div className="ion-page" id="ops-main">
        <IonHeader className="ops-header">
          <IonToolbar>
            <IonButtons slot="start" className="menu-toggle">
              <IonMenuButton menu="ops-menu" autoHide={false} />
            </IonButtons>
            <IonTitle data-testid="app-title">{current?.short ?? 'HerOps'}</IonTitle>
            <div slot="end" className="header-tools">
              <RoleSelect label="Role" />
              <IonButton fill="outline" aria-label="Demo tools" onClick={() => setDemoOpen(true)}>
                <Icon icon={optionsOutline} slot="icon-only" />
                <span className="demo-label">&nbsp;Demo tools</span>
              </IonButton>
            </div>
          </IonToolbar>
          <GuideBar />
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
        </IonHeader>

        <IonContent key={pathname}>
          <Routes>
            <Route index element={<Navigate to="dashboard" replace />} />
            {MODULES.map((item) => (
              <Route key={item.key} path={item.key} element={<Gate module={item.key} />} />
            ))}
            <Route path="jobs/:jobId" element={<JobPage />} />
            <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
          </Routes>
        </IonContent>

        <IonFooter className="ops-footer">
          <nav className="ops-nav" aria-label="Primary">
            {primary.map((item) => (
              <NavLink key={item.key} to={`/app/${item.key}`}>
                <Icon icon={item.icon} />
                {item.short}
              </NavLink>
            ))}
            <button type="button" onClick={() => void menuController.open('ops-menu')}>
              <Icon icon={ellipsisHorizontal} />
              More
            </button>
          </nav>
        </IonFooter>
      </div>

      {/* After the content in the DOM so it can find it. The split pane still draws it on the left. */}
      <IonMenu contentId="ops-main" menuId="ops-menu" type="overlay" {...{ 'content-id': 'ops-main' }}>
        <IonContent className="side">
          <nav className="side-inner" aria-label="Modules">
            <Link to="/" className="brand">
              HerOps<span>.</span>
            </Link>
            <div className="side-company">{COMPANY} (fictional)</div>
            {visible.map((item) => (
              <Fragment key={item.key}>
                {GROUPS[item.key] && <div className="side-group">{GROUPS[item.key]}</div>}
                <IonMenuToggle menu="ops-menu" autoHide={false}>
                  <NavLink to={`/app/${item.key}`} className="side-link">
                    <Icon icon={item.icon} />
                    {item.label}
                  </NavLink>
                </IonMenuToggle>
              </Fragment>
            ))}
            <div className="side-group">Scenarios</div>
            <ScenarioLinks
              render={(label, onClick) => (
                <IonMenuToggle menu="ops-menu" autoHide={false} key={label}>
                  <button type="button" className="side-link" onClick={onClick}>
                    {label}
                  </button>
                </IonMenuToggle>
              )}
            />
            <IonMenuToggle menu="ops-menu" autoHide={false}>
              <Link to="/" className="side-link">
                ← Product homepage
              </Link>
            </IonMenuToggle>
          </nav>
        </IonContent>
      </IonMenu>

      <DemoPanel open={demoOpen} onClose={() => setDemoOpen(false)} />
    </IonSplitPane>
  );
};

/** Phones get their own screens over the same pages and store. */
const OperationsLayout: React.FC = () => (useIsPhone() ? <MobileLayout pages={PAGES} /> : <DesktopLayout />);

export default OperationsLayout;
