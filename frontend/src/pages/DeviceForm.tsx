import { lazy, Suspense, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { Device, DeviceInput } from '../api/devices';
import type { Profile } from '../api/profiles';

const DeviceMap = lazy(() => import('../dashboard/DeviceMap'));
const automatic = 'auto';

type FormError = { message: string; field?: 'name' | 'profile' | 'topic' | 'position' };

/** null si le champ est vide, NaN si le texte n'est pas un nombre. */
function readCoordinate(text: string): number | null {
  return text.trim() === '' ? null : Number(text.trim().replace(',', '.'));
}

async function saveError(reason: unknown, editing: boolean): Promise<FormError> {
  if (reason instanceof ApiError) {
    switch (reason.status) {
      case 403:
        return { message: 'Vous n’avez pas l’autorisation d’enregistrer cet équipement.' };
      case 404: {
        const body: { detail?: unknown } | undefined = await reason.response?.json().catch(() => undefined);
        if (!editing || body?.detail === 'Profil introuvable') {
          return { field: 'profile', message: 'Le profil sélectionné n’existe plus. Choisissez-en un autre ou annulez et actualisez la liste.' };
        }
        if (body?.detail === 'Device introuvable') {
          return { message: 'Cet équipement n’existe plus. Annulez, puis actualisez la liste.' };
        }
        return { message: 'L’équipement ou le profil sélectionné n’existe plus. Annulez, puis actualisez la liste.' };
      }
      case 409:
        return { field: 'topic', message: 'Ce topic est déjà utilisé par un autre équipement.' };
      case 422:
        return { message: 'Données refusées. Vérifiez le topic (un seul # à la fin, pas devices/…) et la position.' };
    }
  }
  return { message: 'Impossible d’enregistrer l’équipement. Réessayez dans un instant.' };
}

export function DeviceForm({ device, suggestedTopic, profiles, onSave, onCancel }: {
  device: Device | null;
  suggestedTopic?: string;
  profiles: Profile[];
  onSave: (input: DeviceInput) => Promise<void>;
  onCancel: () => void;
}) {
  const formId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const profileSelect = useRef<HTMLSelectElement>(null);
  const [name, setName] = useState(device?.name ?? '');
  const [profileValue, setProfileValue] = useState(device ? String(device.profile_id) : automatic);
  const [topic, setTopic] = useState(device?.topic ?? suggestedTopic ?? '');
  const [latitude, setLatitude] = useState(device?.latitude?.toString() ?? '');
  const [longitude, setLongitude] = useState(device?.longitude?.toString() ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const selectedProfile = profiles.find(({ id }) => String(id) === profileValue);
  const isAutomatic = profileValue === automatic;
  const missingProfile = !isAutomatic && !selectedProfile;
  const lat = readCoordinate(latitude);
  const lng = readCoordinate(longitude);
  const validPosition = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const points = useMemo(() => validPosition
    ? [{ id: 0, name: 'Position choisie', latitude: lat, longitude: lng, online: true }]
    : [], [validPosition, lat, lng]);
  const errorId = `${formId}-error`;
  const profileHintId = `${formId}-profile-hint`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const deviceName = name === device?.name ? name : name.trim();
    if (!deviceName || [...deviceName].length > 100) {
      setError({ field: 'name', message: 'Le nom de l’équipement doit contenir entre 1 et 100 caractères.' });
      nameInput.current?.focus();
      return;
    }

    if (missingProfile) {
      setError({ field: 'profile', message: 'Sélectionnez un profil disponible.' });
      profileSelect.current?.focus();
      return;
    }

    if (!validPosition && (lat !== null || lng !== null)) {
      setError({ field: 'position', message: 'Indiquez une latitude entre -90 et 90 et une longitude entre -180 et 180.' });
      return;
    }

    setError(null);
    setPending(true);
    try {
      await onSave({
        name: deviceName, profile_id: selectedProfile?.id ?? null, topic: topic.trim() || null, latitude: lat, longitude: lng,
      });
    } catch (reason) {
      setError(await saveError(reason, device !== null));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="status-panel device-form-panel" aria-labelledby={`${formId}-title`}>
      <h2 id={`${formId}-title`}>{device ? 'Modifier l’équipement' : 'Créer un équipement'}</h2>
      <form className="device-form" method="post" onSubmit={handleSubmit} noValidate aria-busy={pending}>
        <fieldset className="device-form-fields" disabled={pending}>
          <label className="device-field">
            Nom de l’équipement
            <input
              ref={nameInput}
              name="name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error?.field === 'name') setError(null);
              }}
              aria-invalid={error?.field === 'name' || undefined}
              aria-describedby={error?.field === 'name' ? errorId : undefined}
              autoFocus
              required
            />
          </label>

          <label className="device-field">
            Profil
            <select
              ref={profileSelect}
              name="profile_id"
              value={missingProfile ? '' : profileValue}
              onChange={(event) => {
                setProfileValue(event.target.value);
                if (error?.field === 'profile') setError(null);
              }}
              aria-invalid={error?.field === 'profile' || missingProfile || undefined}
              aria-describedby={error?.field === 'profile' ? errorId : profileHintId}
              required
            >
              <option value="" disabled>Sélectionnez un profil</option>
              <option value={automatic}>Détection automatique</option>
              {profiles.map(({ id, name: profileName }) => <option key={id} value={id}>{profileName}</option>)}
            </select>
          </label>
          <p id={profileHintId} className={missingProfile ? 'devices-profile-guidance' : 'field-hint'}>
            {missingProfile
              ? 'Le profil associé n’est plus disponible. Choisissez un autre profil.'
              : isAutomatic
                ? 'Pour tout appareil : le format et les mesures sont reconnus à la réception.'
                : 'Le profil fixe les mesures, les unités, les limites et les règles d’alarme.'}
          </p>

          <label className="device-field">
            Topic MQTT de l’appareil (facultatif)
            <input name="topic" value={topic} placeholder="maison/salon/#" maxLength={200}
              aria-invalid={error?.field === 'topic' || undefined}
              onChange={(event) => {
                setTopic(event.target.value);
                if (error?.field === 'topic') setError(null);
              }} />
            <span className="field-hint">À remplir si l’appareil impose son topic. Un # final accepte toutes ses valeurs.</span>
          </label>

          <div className="device-position">
            <label className="device-field">
              Latitude (facultatif)
              <input value={latitude} inputMode="decimal" placeholder="33.5731" onChange={(event) => setLatitude(event.target.value)}
                aria-invalid={error?.field === 'position' || undefined} />
            </label>
            <label className="device-field">
              Longitude (facultatif)
              <input value={longitude} inputMode="decimal" placeholder="-7.5898" onChange={(event) => setLongitude(event.target.value)}
                aria-invalid={error?.field === 'position' || undefined} />
            </label>
          </div>
          <Suspense fallback={<p role="status">Chargement de la carte…</p>}>
            <DeviceMap points={points} label="Cliquez pour choisir la position" onPick={(nextLatitude, nextLongitude) => {
              setLatitude(String(nextLatitude));
              setLongitude(String(nextLongitude));
            }} />
          </Suspense>
          <p className="field-hint">Cliquez sur la carte pour placer l’équipement.</p>
        </fieldset>

        {error && <p className="devices-error" id={errorId} role="alert">{error.message}</p>}
        <div className="devices-actions">
          <button className="devices-primary" type="submit" disabled={pending}>
            {pending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          <button className="devices-secondary" type="button" onClick={onCancel} disabled={pending}>
            Annuler
          </button>
        </div>
      </form>
    </section>
  );
}
