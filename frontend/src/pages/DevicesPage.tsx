import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { deleteDevice, listDevices, saveDevice, type Device, type DeviceInput } from '../api/devices';
import { listProfiles, type Profile } from '../api/profiles';
import { ActuatorCommandsPanel } from '../components/ActuatorCommandsPanel';
import { DeviceConnect } from '../components/DeviceConnect';
import { DeviceImport } from '../components/DeviceImport';
import { DiscoveredDevices } from '../components/DiscoveredDevices';
import { Icon } from '../components/Icon';
import { dateTimeFormat } from '../dashboard/measurementFormat';
import { DeviceForm } from './DeviceForm';

type DevicesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; devices: Device[]; profiles: Profile[] };

type Notice = { type: 'success' | 'error'; message: string };

function DeviceCards({ devices, profiles, busy, deletingId, onConnect, onEdit, onDelete }: {
  devices: Device[];
  profiles: Profile[];
  busy: boolean;
  deletingId: number | null;
  onConnect: (device: Device) => void;
  onEdit: (device: Device) => void;
  onDelete: (device: Device) => void;
}) {
  const profileNames = new Map(profiles.map(({ id, name }) => [id, name]));

  return (
    <ul className="device-grid" aria-label="Liste des équipements">
      {devices.map((device) => {
        const online = device.status === 'online';
        return (
          <li key={device.id} className="device-card">
            <header>
              <span className="card-icon"><Icon name="device" /></span>
              <div>
                <h2>{device.name}</h2>
                <p>{profileNames.get(device.profile_id) ?? `Profil n° ${device.profile_id}`}</p>
              </div>
              <span className={online ? 'device-status device-status-online' : 'device-status'}>
                {online ? 'En ligne' : 'Hors ligne'}
              </span>
            </header>
            <dl>
              <dt>Dernier message</dt>
              <dd>{device.last_seen ? dateTimeFormat.format(new Date(device.last_seen)) : 'Jamais'}</dd>
              {device.identifier && <><dt>Identifiant</dt><dd>{device.identifier}</dd></>}
              <dt>Jeton</dt>
              <dd><code className="device-token">{device.token}</code></dd>
              {device.topic && <><dt>Topic MQTT</dt><dd><code className="device-token">{device.topic}</code></dd></>}
            </dl>
            <div className="devices-actions">
              <button type="button" className="devices-primary" aria-label={`Connecter ${device.name}`} disabled={busy}
                onClick={() => onConnect(device)}>Connecter</button>
              <button
                type="button"
                className="devices-secondary"
                aria-label={`Modifier ${device.name}`}
                disabled={busy}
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
          </li>
        );
      })}
    </ul>
  );
}

export function DevicesPage() {
  const [state, setState] = useState<DevicesState>({ status: 'loading' });
  const [loadRequest, setLoadRequest] = useState(0);
  const [editor, setEditor] = useState<{ device: Device | null; topic?: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const [connectingId, setConnectingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [commandSending, setCommandSending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = editor !== null || importing || deletingId !== null || commandSending;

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

  function openEditor(device: Device | null, topic?: string) {
    setNotice(null);
    setConnectingId(null);
    setEditor({ device, topic });
  }

  async function handleSave(input: DeviceInput) {
    if (!editor) return;

    const id = editor.device?.id;
    const saved = await saveDevice(input, id);
    // Le profil générique est créé au premier besoin : la liste peut avoir changé.
    const profiles = await listProfiles(new AbortController().signal).catch(() => null);
    setState((current) => {
      if (current.status !== 'ready') return current;
      const devices = id === undefined
        ? [...current.devices, saved]
        : current.devices.map((device) => device.id === id ? saved : device);
      return { ...current, devices, profiles: profiles ?? current.profiles };
    });
    setEditor(null);
    if (id === undefined) setConnectingId(saved.id);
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

  const connecting = state.status === 'ready' ? state.devices.find(({ id }) => id === connectingId) : undefined;

  return (
    <>
      <header className="page-heading devices-heading">
        <div>
          <h1>Équipements</h1>
          <p>Ajoutez n’importe quel appareil MQTT ou HTTP et suivez son statut.</p>
        </div>
        <div className="devices-actions">
          <button type="button" className="devices-secondary" disabled={state.status !== 'ready' || busy} onClick={refresh}>
            Actualiser
          </button>
          <button type="button" className="devices-secondary" disabled={state.status !== 'ready' || busy} onClick={() => {
            setNotice(null);
            setConnectingId(null);
            setImporting(true);
          }}>
            Importer un CSV
          </button>
          <button
            type="button"
            className="devices-primary"
            disabled={state.status !== 'ready' || busy}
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

      <DiscoveredDevices disabled={state.status !== 'ready' || busy} onAdd={(topic) => openEditor(null, topic)} />

      <div className={editor || importing || connecting ? 'devices-layout devices-layout-editing' : 'devices-layout'}>
        <section className="devices-list" aria-label="Équipements enregistrés" aria-busy={state.status === 'loading'}>
          {state.status === 'loading' && <p role="status">Chargement des équipements…</p>}
          {state.status === 'error' && (
            <>
              <p className="devices-error" role="alert">{state.message}</p>
              <button type="button" className="devices-secondary" onClick={refresh}>Réessayer</button>
            </>
          )}
          {state.status === 'ready' && (state.devices.length === 0 ? <p>Aucun équipement pour le moment.</p> : (
            <DeviceCards
              devices={state.devices}
              profiles={state.profiles}
              busy={busy}
              deletingId={deletingId}
              onConnect={(device) => {
                setNotice(null);
                setConnectingId(device.id);
              }}
              onEdit={(device) => openEditor(device)}
              onDelete={handleDelete}
            />
          ))}
        </section>

        {editor && state.status === 'ready' && (
          <DeviceForm
            key={editor.device?.id ?? 'new'}
            device={editor.device}
            suggestedTopic={editor.topic}
            profiles={state.profiles}
            onSave={handleSave}
            onCancel={() => setEditor(null)}
          />
        )}
        {importing && state.status === 'ready' && (
          <DeviceImport
            profiles={state.profiles}
            onImported={() => setLoadRequest((request) => request + 1)}
            onClose={() => setImporting(false)}
          />
        )}
        {connecting && state.status === 'ready' && (
          <DeviceConnect
            key={connecting.id}
            device={connecting}
            profile={state.profiles.find(({ id }) => id === connecting.profile_id)}
            onClose={() => setConnectingId(null)}
          />
        )}
      </div>

      {state.status === 'ready' && (
        <ActuatorCommandsPanel devices={state.devices} profiles={state.profiles} disabled={busy} onSendingChange={setCommandSending} />
      )}
    </>
  );
}
