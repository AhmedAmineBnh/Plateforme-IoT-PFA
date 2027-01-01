import { useSearchParams } from 'react-router';
import type { Device } from '../api/devices';
import type { Profile } from '../api/profiles';
import { dateTimeFormat } from '../dashboard/measurementFormat';
import { hasNoValidMeasure } from './deviceMessages';

const statusFilters = { online: 'En ligne', offline: 'Hors ligne', invalid: 'Sans mesure valide' };

/** Recherche sans tenir compte des majuscules ni des accents. */
function plainText(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function matchesStatus(device: Device, status: string): boolean {
  if (status === 'invalid') return hasNoValidMeasure(device);
  return !Object.hasOwn(statusFilters, status) || device.status === status;
}

export function DevicesTable({ devices, profiles, busy, deletingId, onConnect, onEdit, onDelete }: {
  devices: Device[];
  profiles: Profile[];
  busy: boolean;
  deletingId: number | null;
  onConnect: (device: Device) => void;
  onEdit: (device: Device) => void;
  onDelete: (device: Device) => void;
}) {
  // Les filtres sont dans l'adresse : la vue d'ensemble et les alarmes peuvent ouvrir une liste déjà filtrée.
  const [params, setParams] = useSearchParams();
  const search = params.get('recherche') ?? '';
  const status = params.get('statut') ?? '';
  const profileId = params.get('profil') ?? '';
  const deviceId = params.get('equipement') ?? '';
  const filtered = Boolean(search || status || profileId || deviceId);
  const profileNames = new Map(profiles.map(({ id, name }) => [id, name]));
  const words = plainText(search).split(/\s+/).filter(Boolean);

  const visible = devices.filter((device) => {
    const text = plainText([device.name, device.identifier, device.topic].filter(Boolean).join(' '));
    return words.every((word) => text.includes(word)) && matchesStatus(device, status)
      && (!profileId || String(device.profile_id) === profileId) && (!deviceId || String(device.id) === deviceId);
  });

  function setFilter(name: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('equipement'); // un filtre choisi à la main porte sur toute la liste
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });
  }

  return (
    <section className="status-panel" aria-label="Liste des équipements">
      <div className="device-filters" role="search">
        <label className="device-field">
          Rechercher
          <input type="search" value={search} placeholder="Nom, identifiant ou topic"
            onChange={(event) => setFilter('recherche', event.target.value)} />
        </label>
        <label className="device-field">
          Statut
          <select value={status} onChange={(event) => setFilter('statut', event.target.value)}>
            <option value="">Tous</option>
            {Object.entries(statusFilters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="device-field">
          Profil
          <select value={profileId} onChange={(event) => setFilter('profil', event.target.value)}>
            <option value="">Tous</option>
            {profiles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      <div className="device-filter-summary">
        <p role="status">{filtered ? `Affichés : ${visible.length} sur ${devices.length}` : `Équipements : ${devices.length}`}</p>
        {filtered && (
          <button type="button" className="devices-secondary" onClick={() => setParams({}, { replace: true })}>Tout afficher</button>
        )}
      </div>

      {visible.length === 0 ? <p>Aucun équipement ne correspond à ces filtres.</p> : (
        <div className="devices-table-scroll" role="region" aria-label="Tableau des équipements" tabIndex={0}>
          <table className="devices-table equipment-table">
            <thead>
              <tr>
                <th scope="col">Équipement</th>
                <th scope="col">Profil</th>
                <th scope="col">Statut</th>
                <th scope="col">Dernière mesure valide</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((device) => (
                <tr key={device.id}>
                  <th scope="row">
                    {device.name}
                    {device.identifier && <small>{device.identifier}</small>}
                    {device.topic && <small>Topic : {device.topic}</small>}
                  </th>
                  <td data-label="Profil">{profileNames.get(device.profile_id) ?? `Profil n° ${device.profile_id}`}</td>
                  <td data-label="Statut">
                    <span className={device.status === 'online' ? 'device-status device-status-online' : 'device-status'}>
                      {statusFilters[device.status]}
                    </span>
                    {hasNoValidMeasure(device) && <small className="device-warning">Message reçu, aucune mesure valide</small>}
                  </td>
                  <td data-label="Dernière mesure valide">
                    {device.last_measure_at ? dateTimeFormat.format(new Date(device.last_measure_at)) : 'Jamais'}
                  </td>
                  <td>
                    <div className="devices-actions">
                      <button type="button" className="devices-primary" aria-label={`Connecter ${device.name}`} disabled={busy}
                        onClick={() => onConnect(device)}>Connecter</button>
                      <button type="button" className="devices-secondary" aria-label={`Modifier ${device.name}`} disabled={busy}
                        onClick={() => onEdit(device)}>Modifier</button>
                      <button type="button" className="devices-danger" aria-label={`Supprimer ${device.name}`} disabled={busy}
                        onClick={() => onDelete(device)}>{deletingId === device.id ? 'Suppression…' : 'Supprimer'}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
