import { Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router';

const adminSections = [
  {
    path: 'profils',
    title: 'Profils',
    description: 'Définir les types d’équipements et leurs données.',
  },
  {
    path: 'equipements',
    title: 'Équipements',
    description: 'Rattacher les capteurs et les actionneurs à un profil.',
  },
  {
    path: 'tableaux-de-bord',
    title: 'Tableaux de bord',
    description: 'Préparer les pages et les widgets de visualisation.',
  },
];

function AppLayout() {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenu">Aller au contenu</a>
      <header className="app-header">
        <Link className="brand" to="/">
          <span className="brand-mark" aria-hidden="true" />
          Plateforme IoT
        </Link>
        <NavLink className="sign-in-link" to="/login">Connexion</NavLink>
      </header>

      <aside className="sidebar">
        <nav aria-label="Navigation principale">
          <p className="sidebar-heading">Administration</p>
          <NavLink className="nav-link" to="/admin" end>Vue d’ensemble</NavLink>
          {adminSections.map(({ path, title }) => (
            <NavLink className="nav-link" key={path} to={`/admin/${path}`}>
              {title}
            </NavLink>
          ))}
          <NavLink className="nav-link viewer-link" to="/app">Espace utilisateur</NavLink>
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

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/admin" replace />} />
        <Route path="login" element={<StatusPage title="Connexion" message="Le formulaire de connexion sera disponible après l’intégration de l’authentification." />} />
        <Route path="admin">
          <Route index element={<AdminOverview />} />
          {adminSections.map(({ path, title }) => (
            <Route key={path} path={path} element={<StatusPage title={title} message="Ce module est en cours de préparation." />} />
          ))}
        </Route>
        <Route path="app" element={<StatusPage title="Vos pages" message="Les pages qui vous sont attribuées apparaîtront ici." />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
