import { useId, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { Device, DeviceInput } from '../api/devices';
import type { Profile } from '../api/profiles';

type FormError = { message: string; field?: 'name' | 'profile' };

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
        return { message: 'L’enregistrement a rencontré un conflit. Annulez, puis actualisez la liste.' };
      case 422:
        return { message: 'Les données de l’équipement ont été refusées. Vérifiez les champs saisis.' };
    }
  }
  return { message: 'Impossible d’enregistrer l’équipement. Réessayez dans un instant.' };
}

export function DeviceForm({ device, profiles, onSave, onCancel }: {
  device: Device | null;
  profiles: Profile[];
  onSave: (input: DeviceInput) => Promise<void>;
  onCancel: () => void;
}) {
  const formId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const profileSelect = useRef<HTMLSelectElement>(null);
  const [name, setName] = useState(device?.name ?? '');
  const [profileValue, setProfileValue] = useState(device ? String(device.profile_id) : '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const selectedProfile = profiles.find(({ id }) => String(id) === profileValue);
  const noProfiles = profiles.length === 0;
  const missingProfile = profileValue !== '' && !selectedProfile;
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

    if (!selectedProfile) {
      setError({ field: 'profile', message: 'Sélectionnez un profil disponible.' });
      profileSelect.current?.focus();
      return;
    }

    setError(null);
    setPending(true);
    try {
      await onSave({ name: deviceName, profile_id: selectedProfile.id });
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
              value={selectedProfile ? profileValue : ''}
              onChange={(event) => {
                setProfileValue(event.target.value);
                if (error?.field === 'profile') setError(null);
              }}
              aria-invalid={error?.field === 'profile' || missingProfile || undefined}
              aria-describedby={error?.field === 'profile' ? errorId : (noProfiles || missingProfile ? profileHintId : undefined)}
              disabled={noProfiles}
              required
            >
              <option value="" disabled>{noProfiles ? 'Aucun profil disponible' : 'Sélectionnez un profil'}</option>
              {profiles.map(({ id, name: profileName }) => <option key={id} value={id}>{profileName}</option>)}
            </select>
          </label>
          {(noProfiles || missingProfile) && (
            <p id={profileHintId} className="devices-profile-guidance">
              {noProfiles
                ? 'Créez un profil avant d’enregistrer un équipement.'
                : 'Le profil associé n’est plus disponible. Choisissez un autre profil.'}
            </p>
          )}
        </fieldset>

        {error && <p className="devices-error" id={errorId} role="alert">{error.message}</p>}
        <div className="devices-actions">
          <button className="devices-primary" type="submit" disabled={pending || noProfiles}>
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
