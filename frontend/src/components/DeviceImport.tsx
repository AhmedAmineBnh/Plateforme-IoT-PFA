import { useId, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { importDevices, type ImportResult } from '../api/devices';
import type { Profile } from '../api/profiles';

const statusLabels = { created: 'Créé', duplicate: 'Doublon', error: 'Erreur' };

async function importError(reason: unknown): Promise<string> {
  if (reason instanceof ApiError) {
    if (reason.status === 403) return 'Vous n’avez pas l’autorisation d’importer des équipements.';
    if (reason.status === 404) return 'Ce profil n’existe plus. Choisissez-en un autre.';
    if (reason.status === 409 || reason.status === 422) {
      const body: { detail?: unknown } | undefined = await reason.response?.json().catch(() => undefined);
      if (typeof body?.detail === 'string') return body.detail;
    }
  }
  return 'L’import n’a pas abouti. Vous pouvez renvoyer le même fichier : il ne crée pas de doublon.';
}

export function DeviceImport({ profiles, onImported, onClose }: {
  profiles: Profile[];
  onImported: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const [profileId, setProfileId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setResult(null);
    if (!profileId || !file) {
      setError(profileId ? 'Choisissez un fichier CSV.' : 'Choisissez le profil des équipements.');
      return;
    }
    setError(null);
    setPending(true);
    try {
      const imported = await importDevices(Number(profileId), file);
      setResult(imported);
      if (imported.created > 0) onImported();
    } catch (reason) {
      setError(await importError(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="status-panel device-form-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>Importer des équipements</h2>
      <form className="device-form" onSubmit={handleSubmit} noValidate aria-busy={pending}>
        <fieldset className="device-form-fields" disabled={pending}>
          <label className="device-field">
            Profil des équipements
            <select value={profileId} autoFocus onChange={(event) => setProfileId(event.target.value)}>
              <option value="" disabled>Sélectionnez un profil</option>
              {profiles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
            {profiles.length === 0 && <span className="field-hint">Créez d’abord un profil dans la page Profils.</span>}
          </label>
          <label className="device-field">
            Fichier CSV
            <input type="file" accept=".csv,.txt,text/csv" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            <span className="field-hint">
              L’identifiant est unique : numéro de série ou adresse MAC. Les équipements déjà présents sont ignorés.
            </span>
          </label>
          <figure className="message-example">
            <figcaption>Exemple de fichier</figcaption>
            <pre tabIndex={0}>{'nom;identifiant\nSonde serre;SN-001\nSonde cave;SN-002'}</pre>
          </figure>
        </fieldset>

        {error && <p className="devices-error" role="alert">{error}</p>}
        <div className="devices-actions">
          <button className="devices-primary" type="submit" disabled={pending}>{pending ? 'Import…' : 'Importer'}</button>
          <button className="devices-secondary" type="button" onClick={onClose} disabled={pending}>Fermer</button>
        </div>
      </form>

      {result && (
        <div className="result-panel">
          <p role="status">
            <strong>Créés : {result.created} · Doublons : {result.duplicates} · Erreurs : {result.errors}</strong>
          </p>
          <div className="result-scroll" tabIndex={0} role="region" aria-label="Résultat de chaque ligne">
            <table className="result-table">
              <thead><tr><th>Ligne</th><th>Nom</th><th>Identifiant</th><th>Résultat</th></tr></thead>
              <tbody>
                {result.lines.map(({ line, name, identifier, status, detail }) => (
                  <tr key={line}>
                    <td>{line}</td>
                    <td>{name || '—'}</td>
                    <td>{identifier || '—'}</td>
                    <td><strong className={`result-${status}`}>{statusLabels[status]}</strong>{detail && <small>{detail}</small>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
