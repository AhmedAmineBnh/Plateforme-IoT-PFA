import { useState, useSyncExternalStore } from 'react';
import { Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router';
import { signIn, type Session } from './api/auth';
import { getAccessToken, setAccessToken, subscribeToAccessToken } from './api/token';
import { AlarmsPage } from './pages/AlarmsPage';
import { DevicesPage } from './pages/DevicesPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilesPage } from './pages/ProfilesPage';

const adminSections = [
  {
    path: 'profils',
    title: 'Profils',
    description: 'Définir les types d’équipements et leurs données.',
    page: <ProfilesPage />,
  },
  {
    path: 'equipements',
    title: 'Équipements',
    description: 'Rattacher les capteurs et les actionneurs à un profil.',
    page: <DevicesPage />,
  },
    {
    path: 'alarmes',
    title: 'Alarmes',
    description: 'Suivre les dépassements de seuil.',
    page: <AlarmsPage />,
  },
  {
    path: 'tableaux-de-bord',
    title: 'Tableaux de bord',
    description: 'Préparer les pages et les widgets de visualisation.',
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
    <>
      <header className="app-header">
        <Brand />
      </header>
      <main className="public-page" id="contenu">
        <Outlet />
      </main>
    </>
  );
}

function AppLayout({ isAdmin, onSignOut }: { isAdmin: boolean; onSignOut: () => void }) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenu">Aller au contenu</a>
      <header className="app-header">
        <Brand />
        <button type="button" className="sign-in-link" onClick={onSignOut}>
          Déconnexion
        </button>
      </header>

      <aside className="sidebar">
        <nav aria-label="Navigation principale">
          {isAdmin && (
            <>
              <p className="sidebar-heading">Administration</p>
              <NavLink className="nav-link" to="/admin" end>Vue d’ensemble</NavLink>
              {adminSections.map(({ path, title }) => (
                <NavLink className="nav-link" key={path} to={`/admin/${path}`}>
                  {title}
                </NavLink>
              ))}
            </>
          )}
          <NavLink className={isAdmin ? 'nav-link viewer-link' : 'nav-link'} to="/app">
            Espace utilisateur
          </NavLink>
        </nav>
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
        {adminSections.map(({ path, title, description }) => (
          <li key={path}>
            <Link className="module-card" to={path}>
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

function StatusPage({ title, message }: { title: string; message: string }) {
  return (
    <>
      <header className="page-heading">
        <h1>{title}</h1>
      </header>
      <div className="status-panel">
        <p>{message}</p>
      </div>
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
          <Route path="app" element={(
            <StatusPage title="Vos pages" message="Les pages qui vous sont attribuées apparaîtront ici." />
          )} />
          <Route path="admin" element={<RequireSession session={activeSession} adminOnly />}>
            <Route index element={<AdminOverview />} />
            {adminSections.map(({ path, title, page }) => (
              <Route key={path} path={path} element={page ?? (
                <StatusPage title={title} message="Ce module est en cours de préparation." />
              )} />
            ))}
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}
