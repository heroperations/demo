import { IonRouterOutlet } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { Navigate, Route } from 'react-router-dom';

import DashboardPage from '../features/dashboard/pages/DashboardPage';

// BASE_URL is "/<repo>/" on GitHub Pages and "/" locally.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '');

const AppRoutes: React.FC = () => (
  <IonReactRouter basename={basename}>
    <IonRouterOutlet>
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
    </IonRouterOutlet>
  </IonReactRouter>
);

export default AppRoutes;
