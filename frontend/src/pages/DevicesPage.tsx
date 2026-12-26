import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import { deleteDevice, listDevices, saveDevice, type Device, type DeviceInput } from '../api/devices';
import { listProfiles, type Profile } from '../api/profiles';
import { ActuatorCommandsPanel } from '../components/ActuatorCommandsPanel';
import { DeviceForm } from './DeviceForm';

type DevicesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; devices: Device[]; profiles: Profile[] };

type Notice = { type: 'success' | 'error'; message: string };

function DevicesTable({ devices, profiles, busy, deletingId, onEdit, onDelete }: {
  devices: Device[];
  profiles: Profile[];
  busy: boolean;
  deletingId: number | null;
  onEdit: (device: Device) => void;
  onDelete: (device: Device) => void;
}) {
  const profileNames = new Map(profiles.map(({ id, name }) => [id, name]));

  return (
    <div className="devices-table-scroll" role="region" aria-label="Liste des équipements" tabIndex={0}>
      <table className="devices-table">
        <thead>
          <tr>
            <th scope="col">Nom</th>
            <th scope="col">Profil</th>
            <th scope="col">Jeton</th>
            <th scope="col">Statut</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {devices.map((device) => {
            const online = device.status === 'online';
            return (
              <tr key={device.id}>
                <th scope="row">{device.name}</th>
                <td>{profileNames.get(device.profile_id) ?? `Profil n° ${device.profile_id}`}</td>
                <td><code className="device-token">{device.token}</code></td>
                <td>
                  <span className={online ? 'device-status device-status-online' : 'device-status'}>
                    {online ? 'En ligne' : 'Hors ligne'}
                  </span>
                </td>
                <td>
                  <div className="devices-actions">
                    <button
                      type="button"
                      className="devices-secondary"
                      aria-label={`Modifier ${device.name}`}
                      disabled={busy || profiles.length === 0}
                      onClick={() => onEdit(device)}
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      className="devices-danger"
                      aria-label={`Supprimer ${device.name}`}
                      disabled={busy}
                      onClick={() => onDelete(device)}
                    >
                      {deletingId === device.id ? 'Suppression…' : 'Supprimer'}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function DevicesPage() {
  const [state, setState] = useState<DevicesState>({ status: 'loading' });
  const [loadRequest, setLoadRequest] = useState(0);
  const [editor, setEditor] = useState<{ device: Device | null } | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [commandSending, setCommandSending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = editor !== null || deletingId !== null || commandSending;

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([listDevices(controller.signal), listProfiles(controller.signal)])
      .then(([devices, profiles]) => {
        if (!controller.signal.aborted) setState({ status: 'ready', devices, profiles });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof ApiError && error.status === 403
          ? 'Vous n’avez pas accès aux équipements ou aux profils.'
          : 'Impossible de charger les équipements et leurs profils.';
        setState({ status: 'error', message });
      });

    return () => controller.abort();
  }, [loadRequest]);

  function refresh() {
    setNotice(null);
    setState({ status: 'loading' });
    setLoadRequest((request) => request + 1);
  }

  function openEditor(device: Device | null) {
    setNotice(null);
    setEditor({ device });
  }

  async function handleSave(input: DeviceInput) {
    if (!editor) return;

    const id = editor.device?.id;
    const saved = await saveDevice(input, id);
    setState((current) => {
      if (current.status !== 'ready') return current;
      const devices = id === undefined
        ? [...current.devices, saved]
        : current.devices.map((device) => device.id === id ? saved : device);
      return { ...current, devices };
    });
    setEditor(null);
    setNotice({ type: 'success', message: id === undefined ? 'Équipement créé.' : 'Équipement modifié.' });
  }

  async function handleDelete(device: Device) {
    if (busy || !window.confirm(`Supprimer l’équipement « ${device.name} » ?`)) return;

    setNotice(null);
    setDeletingId(device.id);
    let message = 'Équipement supprimé.';

    try {
      await deleteDevice(device.id);
    } catch (error) {
      const status = error instanceof ApiError ? error.status : undefined;
      if (status === 404) {
        message = 'Cet équipement avait déjà été supprimé.';
      } else {
        setNotice({ type: 'error', message: status === 403
          ? 'Vous n’avez pas l’autorisation de supprimer cet équipement.'
          : 'Impossible de supprimer cet équipement. Réessayez.' });
        return;
      }
    } finally {
      setDeletingId(null);
    }

    setState((current) => current.status === 'ready'
      ? { ...current, devices: current.devices.filter(({ id }) => id !== device.id) }
      : current);
    setNotice({ type: 'success', message });
  }

  return (
    <>
      <header className="page-heading devices-heading">
        <div>
          <h1>Équipements</h1>
          <p>Associez vos équipements à un profil et consultez leur statut.</p>
        </div>
        <div className="devices-actions">
          <button type="button" className="devices-secondary" disabled={state.status !== 'ready' || busy} onClick={refresh}>
            Actualiser
          </button>
          <button
            type="button"
            className="devices-primary"
            disabled={state.status !== 'ready' || state.profiles.length === 0 || busy}
            onClick={() => openEditor(null)}
          >
            Nouvel équipement
          </button>
        </div>
      </header>

      {notice && (
        <p className={notice.type === 'error' ? 'devices-error' : 'devices-notice'} role={notice.type === 'error' ? 'alert' : 'status'}>
          {notice.message}
        </p>
      )}

      {state.status === 'ready' && state.profiles.length === 0 && (
        <p className="devices-profile-guidance">
          Créez un profil avant d’ajouter un équipement. <Link className="return-link" to="/admin/profils">Créer un profil</Link>
        </p>
      )}

      <div className={editor ? 'devices-layout devices-layout-editing' : 'devices-layout'}>
        <section className="status-panel devices-list" aria-label="Équipements enregistrés" aria-busy={state.status === 'loading'}>
          {state.status === 'loading' && <p role="status">Chargement des équipements…</p>}
          {state.status === 'error' && (
            <>
              <p className="devices-error" role="alert">{state.message}</p>
              <button type="button" className="devices-secondary" onClick={refresh}>Réessayer</button>
            </>
          )}
          {state.status === 'ready' && (state.devices.length === 0 ? <p>Aucun équipement pour le moment.</p> : (
            <DevicesTable
              devices={state.devices}
              profiles={state.profiles}
              busy={busy}
              deletingId={deletingId}
              onEdit={openEditor}
              onDelete={handleDelete}
            />
          ))}
        </section>

        {editor && state.status === 'ready' && (
          <DeviceForm
            key={editor.device?.id ?? 'new'}
            device={editor.device}
            profiles={state.profiles}
            onSave={handleSave}
            onCancel={() => setEditor(null)}
          />
        )}
      </div>

      {state.status === 'ready' && (
        <ActuatorCommandsPanel devices={state.devices} profiles={state.profiles} disabled={busy} onSendingChange={setCommandSending} />
      )}
    </>
  );
}
