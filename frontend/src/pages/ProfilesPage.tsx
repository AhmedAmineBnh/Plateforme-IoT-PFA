import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { deleteProfile, listProfiles, saveProfile, type Profile, type ProfileInput } from '../api/profiles';
import { ProfileForm } from './ProfileForm';

type ProfilesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profiles: Profile[] };

type Notice = { type: 'success' | 'error'; message: string };

const deviceTypes = { sensor: 'Capteur', actuator: 'Actionneur' };

function measureLabels({ mapping, data_keys }: Profile): string[] {
  const rules = Object.entries(mapping);
  if (rules.length === 0) return [...new Set(data_keys)];
  return rules.map(([key, { unit }]) => unit ? `${key} (${unit})` : key);
}

function ProfilesTable({ profiles, busy, deletingId, onEdit, onDelete }: {
  profiles: Profile[];
  busy: boolean;
  deletingId: number | null;
  onEdit: (profile: Profile) => void;
  onDelete: (profile: Profile) => void;
}) {
  return (
    <div className="profiles-table-scroll" role="region" aria-label="Liste des profils" tabIndex={0}>
      <table className="profiles-table">
        <thead>
          <tr>
            <th scope="col">Nom</th>
            <th scope="col">Type</th>
            <th scope="col">Protocole</th>
            <th scope="col">Format</th>
            <th scope="col">Mesures</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {profiles.map((profile) => (
            <tr key={profile.id}>
              <th scope="row">{profile.name}</th>
              <td>{deviceTypes[profile.device_type]}</td>
              <td>{profile.protocol.toUpperCase()}</td>
              <td>{profile.data_format.toUpperCase()}</td>
              <td>
                {measureLabels(profile).length > 0 ? (
                  <ul className="profiles-key-list">
                    {measureLabels(profile).map((label) => <li key={label}><code>{label}</code></li>)}
                  </ul>
                ) : '—'}
              </td>
              <td>
                <div className="profiles-actions">
                  <button
                    type="button"
                    className="profiles-secondary"
                    aria-label={`Modifier ${profile.name}`}
                    disabled={busy}
                    onClick={() => onEdit(profile)}
                  >
                    Modifier
                  </button>
                  <button
                    type="button"
                    className="profiles-danger"
                    aria-label={`Supprimer ${profile.name}`}
                    disabled={busy}
                    onClick={() => onDelete(profile)}
                  >
                    {deletingId === profile.id ? 'Suppression…' : 'Supprimer'}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ProfilesPage() {
  const [state, setState] = useState<ProfilesState>({ status: 'loading' });
  const [loadRequest, setLoadRequest] = useState(0);
  const [editor, setEditor] = useState<{ profile: Profile | null } | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = editor !== null || deletingId !== null;

  useEffect(() => {
    const controller = new AbortController();

    listProfiles(controller.signal)
      .then((profiles) => {
        if (!controller.signal.aborted) setState({ status: 'ready', profiles });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof ApiError && error.status === 403
          ? 'Vous n’avez pas accès à la liste des profils.'
          : 'Impossible de charger les profils.';
        setState({ status: 'error', message });
      });

    return () => controller.abort();
  }, [loadRequest]);

  function retry() {
    setState({ status: 'loading' });
    setLoadRequest((request) => request + 1);
  }

  function openEditor(profile: Profile | null) {
    setNotice(null);
    setEditor({ profile });
  }

  async function handleSave(input: ProfileInput) {
    if (!editor) return;

    const id = editor.profile?.id;
    const saved = await saveProfile(input, id);
    setState((current) => {
      if (current.status !== 'ready') return current;
      const profiles = id === undefined
        ? [...current.profiles, saved]
        : current.profiles.map((profile) => profile.id === id ? saved : profile);
      return { status: 'ready', profiles };
    });
    setEditor(null);
    setNotice({ type: 'success', message: id === undefined ? 'Profil créé.' : 'Profil modifié.' });
  }

  async function handleDelete(profile: Profile) {
    if (busy || !window.confirm(`Supprimer le profil « ${profile.name} » ?`)) return;

    setNotice(null);
    setDeletingId(profile.id);
    let message = 'Profil supprimé.';

    try {
      await deleteProfile(profile.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        message = 'Ce profil avait déjà été supprimé.';
      } else {
        setNotice({ type: 'error', message: error instanceof ApiError && error.status === 409
          ? 'Ce profil est utilisé par au moins un équipement. Détachez les équipements avant de le supprimer.'
          : 'Impossible de supprimer ce profil. Réessayez.' });
        return;
      }
    } finally {
      setDeletingId(null);
    }

    setState((current) => current.status === 'ready'
      ? { status: 'ready', profiles: current.profiles.filter(({ id }) => id !== profile.id) }
      : current);
    setNotice({ type: 'success', message });
  }

  return (
    <>
      <header className="page-heading profiles-heading">
        <div>
          <h1>Profils</h1>
          <p>Définissez les données attendues pour chaque type d’équipement.</p>
        </div>
        <button
          type="button"
          className="profiles-primary"
          disabled={state.status !== 'ready' || busy}
          onClick={() => openEditor(null)}
        >
          Nouveau profil
        </button>
      </header>

      {notice && (
        <p className={notice.type === 'error' ? 'profiles-error' : 'profiles-notice'} role={notice.type === 'error' ? 'alert' : 'status'}>
          {notice.message}
        </p>
      )}

      <div className={editor ? 'profiles-layout profiles-layout-editing' : 'profiles-layout'}>
        <section className="status-panel profiles-list" aria-label="Profils d’équipements" aria-busy={state.status === 'loading'}>
          {state.status === 'loading' && <p role="status">Chargement des profils…</p>}
          {state.status === 'error' && (
            <>
              <p className="profiles-error" role="alert">{state.message}</p>
              <button type="button" className="profiles-secondary" onClick={retry}>Réessayer</button>
            </>
          )}
          {state.status === 'ready' && (state.profiles.length === 0 ? <p>Aucun profil pour le moment.</p> : (
            <ProfilesTable
              profiles={state.profiles}
              busy={busy}
              deletingId={deletingId}
              onEdit={openEditor}
              onDelete={handleDelete}
            />
          ))}
        </section>

        {editor && (
          <ProfileForm
            key={editor.profile?.id ?? 'new'}
            profile={editor.profile}
            onSave={handleSave}
            onCancel={() => setEditor(null)}
          />
        )}
      </div>
    </>
  );
}
