import { IonReactRouter } from '@ionic/react-router';
import { Navigate, Route, Routes } from 'react-router-dom';

import PortalPage from '../features/hoa/PortalPage';
import HomePage from '../features/home/HomePage';
import OperationsLayout from '../features/shell/OperationsLayout';

// BASE_URL is "/<repo>/" on GitHub Pages and "/" locally.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '');

const AppRoutes: React.FC = () => (
  <IonReactRouter basename={basename}>
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/dashboard" element={<Navigate to="/app/dashboard" replace />} />
      <Route path="/hoa/:communityId" element={<PortalPage />} />
      <Route path="/app/*" element={<OperationsLayout />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </IonReactRouter>
);

export default AppRoutes;
