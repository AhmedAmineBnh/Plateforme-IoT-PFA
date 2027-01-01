import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { Icon } from '../components/Icon';

export function LoginPage({
  onSignIn,
}: {
  onSignIn: (email: string, password: string) => Promise<void>;
}) {
  const [passwordShown, setPasswordShown] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const fields = new FormData(event.currentTarget);
    const email = String(fields.get('email') ?? '').trim();
    const password = String(fields.get('password') ?? '');

    setError(null);
    setPending(true);

    try {
      await onSignIn(email, password);
    } catch (reason) {
      const invalidCredentials = reason instanceof ApiError && (reason.status === 401 || reason.status === 422);
      setError(invalidCredentials
        ? 'Adresse e-mail ou mot de passe incorrect.'
        : 'Connexion impossible pour le moment. Réessayez dans un instant.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <header className="page-heading">
        <h1>Connexion</h1>
      </header>
      <form className="status-panel login-form" onSubmit={handleSubmit} aria-busy={pending}>
        <label className="login-field">
          Adresse e-mail
          <span className="login-input">
            <Icon name="mail" />
            <input name="email" type="email" autoComplete="username" maxLength={255} required />
          </span>
        </label>
        <div className="login-field">
          <label htmlFor="login-password">Mot de passe</label>
          <span className="login-input">
            <Icon name="lock" />
            <input id="login-password" name="password" type={passwordShown ? 'text' : 'password'}
              autoComplete="current-password" maxLength={1024} required />
            <button type="button" aria-pressed={passwordShown} aria-label="Afficher le mot de passe"
              onClick={() => setPasswordShown((shown) => !shown)}>{passwordShown ? 'Masquer' : 'Afficher'}</button>
          </span>
        </div>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="login-submit" type="submit" disabled={pending}>
          {pending ? 'Connexion en cours…' : 'Se connecter'}
        </button>
      </form>
      <p className="login-help">Pas de compte ? Contactez l’administrateur.</p>
    </>
  );
}
