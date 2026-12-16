import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';

const appName = import.meta.env.VITE_APP_NAME ?? 'HerOps';

const DashboardPage: React.FC = () => (
  <IonPage>
    <IonHeader>
      <IonToolbar>
        <IonTitle>{appName}</IonTitle>
      </IonToolbar>
    </IonHeader>
    <IonContent className="ion-padding">
      <h1 data-testid="app-title">{appName} prototype</h1>
      <p>The stakeholder prototype is deployed. Features will be built on this shell.</p>
    </IonContent>
  </IonPage>
);

export default DashboardPage;
