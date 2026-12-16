import AppRoutes from './AppRoutes';
import AppShell from './AppShell';
import ErrorBoundary from './ErrorBoundary';

const App: React.FC = () => (
  <ErrorBoundary>
    <AppShell>
      <AppRoutes />
    </AppShell>
  </ErrorBoundary>
);

export default App;
