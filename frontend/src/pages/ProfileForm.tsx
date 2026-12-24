import { useId, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { Profile, ProfileInput } from '../api/profiles';

type FormError = { message: string; field?: 'name' | 'mapping' };

async function validationError(response?: Response): Promise<FormError> {
  const body: { detail?: unknown } | undefined = await response?.json().catch(() => undefined);
  const detail = body?.detail;
  const mappingIssue = Array.isArray(detail) && detail.find((issue) =>
    Array.isArray(issue?.loc) && issue.loc[0] === 'body' && issue.loc[1] === 'mapping');

  if (mappingIssue) {
    const path = mappingIssue.loc.slice(2).join(' → ');
    const context = path ? ` pour « ${path} »` : '';
    return { field: 'mapping', message: `Mapping JSON invalide${context}. Vérifiez la règle.` };
  }

  return { message: 'Les données du profil ont été refusées. Vérifiez les champs saisis.' };
}

async function saveError(reason: unknown): Promise<FormError> {
  if (reason instanceof ApiError) {
    switch (reason.status) {
      case 403:
        return { message: 'Vous n’avez pas l’autorisation d’enregistrer ce profil.' };
      case 404:
        return { message: 'Ce profil n’existe plus.' };
      case 409:
        return { field: 'name', message: 'Un profil porte déjà ce nom.' };
      case 422:
        return validationError(reason.response);
    }
  }
  return { message: 'Impossible d’enregistrer le profil. Réessayez dans un instant.' };
}

export function ProfileForm({ profile, onSave, onCancel }: {
  profile: Profile | null;
  onSave: (input: ProfileInput) => Promise<void>;
  onCancel: () => void;
}) {
  const formId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const mappingInput = useRef<HTMLTextAreaElement>(null);
  const addKeyButton = useRef<HTMLButtonElement>(null);
  const nextKeyId = useRef(profile?.data_keys.length ?? 0);
  const newKeyId = useRef<number | null>(null);
  const [name, setName] = useState(profile?.name ?? '');
  const [deviceType, setDeviceType] = useState<ProfileInput['device_type']>(profile?.device_type ?? 'sensor');
  const [protocol, setProtocol] = useState<ProfileInput['protocol']>(profile?.protocol ?? 'mqtt');
  const [dataKeys, setDataKeys] = useState(() => (profile?.data_keys ?? []).map((value, id) => ({ id, value })));
  const [mappingText, setMappingText] = useState(() => JSON.stringify(profile?.mapping ?? {}, null, 2));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const errorId = `${formId}-error`;

  function addKey() {
    const id = nextKeyId.current++;
    newKeyId.current = id;
    setDataKeys((keys) => [...keys, { id, value: '' }]);
  }

  function removeKey(id: number) {
    setDataKeys((keys) => keys.filter((key) => key.id !== id));
    addKeyButton.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const profileName = name === profile?.name ? name : name.trim();
    if (!profileName || [...profileName].length > 100) {
      setError({ field: 'name', message: 'Le nom du profil doit contenir entre 1 et 100 caractères.' });
      nameInput.current?.focus();
      return;
    }

    let mapping: unknown;
    try {
      mapping = JSON.parse(mappingText);
    } catch {
      mapping = null;
    }
    if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) {
      setError({ field: 'mapping', message: 'Saisissez un objet JSON valide pour le mapping.' });
      mappingInput.current?.focus();
      return;
    }

    setError(null);
    setPending(true);
    try {
      await onSave({
        name: profileName,
        device_type: deviceType,
        protocol,
        data_keys: dataKeys.map(({ value }) => value),
        mapping: mapping as Record<string, unknown>,
      });
    } catch (reason) {
      setError(await saveError(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="status-panel profile-form-panel" aria-labelledby={`${formId}-title`}>
      <h2 id={`${formId}-title`}>{profile ? 'Modifier le profil' : 'Créer un profil'}</h2>
      <form className="profile-form" method="post" onSubmit={handleSubmit} noValidate aria-busy={pending}>
        <fieldset className="profile-form-fields" disabled={pending}>
          <label className="profile-field">
            Nom du profil
            <input
              ref={nameInput}
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={error?.field === 'name' || undefined}
              aria-describedby={error?.field === 'name' ? errorId : undefined}
              autoFocus
              required
            />
          </label>

          <div className="profile-form-options">
            <label className="profile-field">
              Type d’équipement
              <select name="device_type" value={deviceType}
                onChange={(event) => setDeviceType(event.target.value as ProfileInput['device_type'])}>
                <option value="sensor">Capteur</option>
                <option value="actuator">Actionneur</option>
              </select>
            </label>
            <label className="profile-field">
              Protocole
              <select name="protocol" value={protocol}
                onChange={(event) => setProtocol(event.target.value as ProfileInput['protocol'])}>
                <option value="mqtt">MQTT</option>
                <option value="http">HTTP</option>
              </select>
            </label>
          </div>

          <fieldset className="profile-data-keys">
            <legend>Clés de données</legend>
            {dataKeys.map(({ id, value }, index) => (
              <div className="profile-key-row" key={id}>
                <label className="profile-field">
                  Clé {index + 1}
                  <input
                    value={value}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setDataKeys((keys) => keys.map((key) => key.id === id ? { id, value: nextValue } : key));
                    }}
                    ref={(input) => {
                      if (input && newKeyId.current === id) {
                        input.focus();
                        newKeyId.current = null;
                      }
                    }}
                  />
                </label>
                <button className="profiles-secondary" type="button" onClick={() => removeKey(id)}
                  aria-label={`Retirer la clé ${index + 1}`}>
                  Retirer
                </button>
              </div>
            ))}
            <button ref={addKeyButton} className="profiles-secondary" type="button" onClick={addKey}>
              Ajouter une clé
            </button>
          </fieldset>

          <label className="profile-field">
            Mapping JSON
            <textarea
              ref={mappingInput}
              name="mapping"
              rows={6}
              spellCheck={false}
              value={mappingText}
              onChange={(event) => setMappingText(event.target.value)}
              aria-invalid={error?.field === 'mapping' || undefined}
              aria-describedby={error?.field === 'mapping' ? errorId : undefined}
            />
          </label>
          <details className="profile-mapping-example">
            <summary>Exemple de mapping</summary>
            <code>{'{"temperature": {"path": "data.temp_c", "type": "number", "unit": "°C"}}'}</code>
          </details>
        </fieldset>

        {error && <p className="profiles-error" id={errorId} role="alert">{error.message}</p>}
        <div className="profiles-actions">
          <button className="profiles-primary" type="submit" disabled={pending}>
            {pending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          <button className="profiles-secondary" type="button" onClick={onCancel} disabled={pending}>
            Annuler
          </button>
        </div>
      </form>
    </section>
  );
}
