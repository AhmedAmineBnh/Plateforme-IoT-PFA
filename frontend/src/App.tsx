import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router';
import { signIn, type Session } from './api/auth';
import { getAccessToken, setAccessToken, subscribeToAccessToken } from './api/token';
import { AlarmsPage } from './pages/AlarmsPage';
import { Icon, type IconName } from './components/Icon';
import { DashboardEditorPage } from './pages/DashboardEditorPage';
import { DevicesPage } from './pages/DevicesPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilesPage } from './pages/ProfilesPage';
import { RulesPage } from './pages/RulesPage';
import { UserDashboardPage, UserPagesPage } from './pages/UserPagesPage';

type AdminSection = { path: string; icon: IconName; title: string; description: string; page: ReactNode };

const adminSections: AdminSection[] = [
  {
    path: 'profils',
    icon: 'profile',
    title: 'Profils',
    description: 'Définir les types d’équipements et leurs données.',
    page: <ProfilesPage />,
  },
  {
    path: 'equipements',
    icon: 'device',
    title: 'Équipements',
    description: 'Rattacher les capteurs et les actionneurs à un profil.',
    page: <DevicesPage />,
  },
  {
    path: 'regles',
    icon: 'rule',
    title: 'Règles d’alarme',
    description: 'Choisir les seuils qui déclenchent une alarme.',
    page: <RulesPage />,
  },
  {
    path: 'alarmes',
    icon: 'alarm',
    title: 'Alarmes',
    description: 'Suivre les dépassements de seuil.',
    page: <AlarmsPage />,
  },
  {
    path: 'tableaux-de-bord',
    icon: 'dashboard',
    title: 'Tableaux de bord',
    description: 'Préparer les pages et les widgets de visualisation.',
    page: <DashboardEditorPage />,
  },
];

function Brand() {
  return (
    <Link className="brand" to="/">
      <span className="brand-mark" aria-hidden="true" />
      Plateforme IoT
    </Link>
  );
}

function PublicLayout() {
  return (
    <div className="public-shell">
      <main className="public-page" id="contenu">
        <Brand />
        <Outlet />
      </main>
    </div>
  );
}

function AppLayout({ isAdmin, onSignOut }: { isAdmin: boolean; onSignOut: () => void }) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenu">Aller au contenu</a>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Navigation principale">
          {isAdmin && (
            <>
              <p className="sidebar-heading">Administration</p>
              <NavLink className="nav-link" to="/admin" end>
                <Icon name="overview" />Vue d’ensemble
              </NavLink>
              {adminSections.map(({ path, icon, title }) => (
                <NavLink className="nav-link" key={path} to={`/admin/${path}`}>
                  <Icon name={icon} />{title}
                </NavLink>
              ))}
            </>
          )}
          <p className="sidebar-heading">Visualisation</p>
          <NavLink className="nav-link" to="/app">
            <Icon name="pages" />Espace utilisateur
          </NavLink>
        </nav>
        <div className="sidebar-account">
          <span className="role-badge">{isAdmin ? 'Administrateur' : 'Utilisateur'}</span>
          <button type="button" className="sign-out" onClick={onSignOut}>
            <Icon name="logout" />Déconnexion
          </button>
        </div>
      </aside>

      <main id="contenu" className="page" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}

function AdminOverview() {
  return (
    <>
      <header className="page-heading">
        <h1>Administration</h1>
        <p>Configurez vos équipements et les pages de visualisation.</p>
      </header>
      <ul className="module-grid" aria-label="Modules d’administration">
        {adminSections.map(({ path, icon, title, description }) => (
          <li key={path}>
            <Link className="module-card" to={path}>
              <span className="card-icon"><Icon name={icon} /></span>
              <h2>{title}</h2>
              <p>{description}</p>
              <span className="module-arrow" aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function NotFound() {
  return (
    <>
      <header className="page-heading">
        <h1>Page introuvable</h1>
      </header>
      <Link className="return-link" to="/">Revenir à l’accueil</Link>
    </>
  );
}

function RequireSession({ session, adminOnly = false }: { session: Session | null; adminOnly?: boolean }) {
  if (!session) return <Navigate to="/login" replace />;
  if (adminOnly && session.role !== 'admin') return <Navigate to="/app" replace />;
  return <Outlet />;
}

export function App() {
  const token = useSyncExternalStore(subscribeToAccessToken, getAccessToken);
  const [session, setSession] = useState<Session | null>(null);
  const activeSession = session?.accessToken === token ? session : null;
  const isAdmin = activeSession?.role === 'admin';
  const home = isAdmin ? '/admin' : '/app';

  async function handleSignIn(email: string, password: string) {
    setSession(null);
    setSession(await signIn(email, password));
  }

  function handleSignOut() {
    setAccessToken(null);
    setSession(null);
  }

  return (
    <Routes>
      <Route index element={<Navigate to={activeSession ? home : '/login'} replace />} />

      <Route element={<PublicLayout />}>
        <Route path="login" element={activeSession
          ? <Navigate to={home} replace />
          : <LoginPage onSignIn={handleSignIn} />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route element={<RequireSession session={activeSession} />}>
        <Route element={<AppLayout isAdmin={isAdmin} onSignOut={handleSignOut} />}>
          <Route path="app">
            <Route index element={<UserPagesPage isAdmin={isAdmin} />} />
            <Route path=":pageId" element={<UserDashboardPage />} />
          </Route>
          <Route path="admin" element={<RequireSession session={activeSession} adminOnly />}>
            <Route index element={<AdminOverview />} />
            {adminSections.map(({ path, page }) => (
              <Route key={path} path={path} element={page} />
            ))}
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}
