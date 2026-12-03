import React from 'react';
import { AppShell } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { GroupsView } from './components/customer/GroupsView';
import { HomeView } from './components/customer/HomeView';
import { OrdersOtpView } from './components/customer/OrdersOtpView';
import { ProfileFollowersView } from './components/customer/ProfileFollowersView';
import { RestaurantsCartView } from './components/customer/RestaurantsCartView';
import { AdminConsole } from './components/roles/AdminConsole';
import { ManagerConsole } from './components/roles/ManagerConsole';
import { WorkerConsole } from './components/roles/WorkerConsole';
import { RitualsProvider, useRituals } from './store/ritualsStore';

const RitualsWorkspace: React.FC = () => {
  const { session, currentUser, customerTab } = useRituals();

  if (!session.authenticated) {
    return <AuthGate />;
  }

  return (
    <AppShell>
      {currentUser.role === 'customer' && (
        <>
          {customerTab === 'home' && <HomeView />}
          {customerTab === 'restaurants' && <RestaurantsCartView />}
          {customerTab === 'groups' && <GroupsView />}
          {customerTab === 'orders' && <OrdersOtpView />}
          {customerTab === 'profile' && <ProfileFollowersView />}
        </>
      )}
      {currentUser.role === 'manager' && <ManagerConsole />}
      {currentUser.role === 'worker' && <WorkerConsole />}
      {currentUser.role === 'admin' && <AdminConsole />}
    </AppShell>
  );
};

export default function App() {
  return (
    <RitualsProvider>
      <RitualsWorkspace />
    </RitualsProvider>
  );
}
