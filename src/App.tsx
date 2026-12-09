import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { LoginCard } from './components/auth/LoginCard';

const SocialWorkspace = lazy(() =>
  import('./components/social/SocialWorkspace').then((m) => ({ default: m.SocialWorkspace }))
);
const ChatWorkspace = lazy(() =>
  import('./components/chat/ChatWorkspace').then((m) => ({ default: m.ChatWorkspace }))
);
const WorkWorkspace = lazy(() => import('./components/work/WorkWorkspace').then((m) => ({ default: m.WorkWorkspace })));
const MeetingWorkspace = lazy(() =>
  import('./components/meeting/MeetingWorkspace').then((m) => ({ default: m.MeetingWorkspace }))
);
const SignWorkspace = lazy(() =>
  import('./components/sign/SignWorkspace').then((m) => ({ default: m.SignWorkspace }))
);
const HrmWorkspace = lazy(() => import('./components/hrm/HrmWorkspace').then((m) => ({ default: m.HrmWorkspace })));
const CrmWorkspace = lazy(() => import('./components/crm/CrmWorkspace').then((m) => ({ default: m.CrmWorkspace })));
const BiWorkspace = lazy(() => import('./components/bi/BiWorkspace').then((m) => ({ default: m.BiWorkspace })));
const NoCodeWorkspace = lazy(() =>
  import('./components/nocode/NoCodeWorkspace').then((m) => ({ default: m.NoCodeWorkspace }))
);
const ItAdminPortal = lazy(() =>
  import('./components/admin/ItAdminPortal').then((m) => ({ default: m.ItAdminPortal }))
);

const WorkspaceFallback: React.FC = () => (
  <div className="p-6 flex items-center justify-center text-xs font-semibold text-slate-400">
    Đang tải phân hệ...
  </div>
);

const ActiveWorkspace: React.FC = () => {
  const { activeModule, isLoggedOut } = useApp();

  if (isLoggedOut) {
    return <LoginCard fullPage />;
  }

  switch (activeModule) {
    case 'social':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <SocialWorkspace />
        </Suspense>
      );
    case 'chat':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <ChatWorkspace />
        </Suspense>
      );
    case 'work':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <WorkWorkspace />
        </Suspense>
      );
    case 'meeting':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <MeetingWorkspace />
        </Suspense>
      );
    case 'sign':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <SignWorkspace />
        </Suspense>
      );
    case 'hrm':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <HrmWorkspace />
        </Suspense>
      );
    case 'crm':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <CrmWorkspace />
        </Suspense>
      );
    case 'bi':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <BiWorkspace />
        </Suspense>
      );
    case 'nocode':
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <NoCodeWorkspace />
        </Suspense>
      );
    default:
      return (
        <Suspense fallback={<WorkspaceFallback />}>
          <SocialWorkspace />
        </Suspense>
      );
  }
};

function isAdminPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase();
  return normalized === '/admin';
}

const UserRoot: React.FC = () => {
  const { isLoggedOut } = useApp();
  if (isLoggedOut) {
    return <LoginCard fullPage />;
  }
  return (
    <AppShell>
      <ActiveWorkspace />
    </AppShell>
  );
};

export const App: React.FC = () => {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return (
    <AppProvider>
      {isAdminPath(pathname) ? (
        <Suspense fallback={<WorkspaceFallback />}>
          <ItAdminPortal />
        </Suspense>
      ) : (
        <UserRoot />
      )}
    </AppProvider>
  );
};

export default App;
