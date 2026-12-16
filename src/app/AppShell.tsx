import { IonApp, setupIonicReact } from '@ionic/react';
import type { ReactNode } from 'react';

/* Core CSS required for Ionic components to work properly */
import '@ionic/react/css/core.css';

/* Basic CSS for apps built with Ionic */
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';

/* Optional CSS utils */
import '@ionic/react/css/padding.css';
import '@ionic/react/css/float-elements.css';
import '@ionic/react/css/text-alignment.css';
import '@ionic/react/css/text-transformation.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';

/* The presentation is light only, so no system dark palette is loaded. */
/* Theme */
import '../theme/variables.css';
import '../theme/global.css';

setupIonicReact();

const AppShell: React.FC<{ children: ReactNode }> = ({ children }) => <IonApp>{children}</IonApp>;

export default AppShell;
