import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';

export function LoginPage({
  onSignIn,
}: {
  onSignIn: (email: string, password: string) => Promise<void>;
}) {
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
          <input name="email" type="email" autoComplete="username" maxLength={255} required />
        </label>
        <label className="login-field">
          Mot de passe
          <input name="password" type="password" autoComplete="current-password" maxLength={1024} required />
        </label>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="login-submit" type="submit" disabled={pending}>
          {pending ? 'Connexion en cours…' : 'Se connecter'}
        </button>
      </form>
    </>
  );
}
