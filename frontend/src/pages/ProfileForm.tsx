import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { listSensorModels, type DataFormat, type Profile, type ProfileInput, type SensorModel } from '../api/profiles';
import { MappingEditor } from '../profiles/MappingEditor';
import { MessageTester } from '../profiles/MessageTester';
import { emptyRow, mappingFromRows, rowsFromMapping, type RowIssue } from '../profiles/mappingRows';

type FormError = { message: string; field?: 'name' | 'interval'; row?: RowIssue };

const minInterval = 5;
const maxInterval = 2_592_000; // 30 jours

function readInterval(text: string): number | null {
  const seconds = Number(text);
  return text.trim() && Number.isInteger(seconds) && seconds >= minInterval && seconds <= maxInterval ? seconds : null;
}

function formatDuration(seconds: number): string {
  const units: [number, string][] = [[86_400, 'j'], [3600, 'h'], [60, 'min'], [1, 's']];
  const parts: string[] = [];
  for (const [size, label] of units) {
    const count = Math.floor(seconds / size);
    if (count > 0) parts.push(`${count} ${label}`);
    seconds %= size;
  }
  return parts.join(' ');
}

function saveError(reason: unknown): FormError {
  if (reason instanceof ApiError) {
    switch (reason.status) {
      case 403:
        return { message: 'Vous n’avez pas l’autorisation d’enregistrer ce profil.' };
      case 404:
        return { message: 'Ce profil n’existe plus.' };
      case 409:
        return { field: 'name', message: 'Un profil porte déjà ce nom.' };
      case 422:
        return { message: 'Les données du profil ont été refusées. Vérifiez les champs saisis.' };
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
  const intervalInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile?.name ?? '');
  const [deviceType, setDeviceType] = useState<ProfileInput['device_type']>(profile?.device_type ?? 'sensor');
  const [protocol, setProtocol] = useState<ProfileInput['protocol']>(profile?.protocol ?? 'mqtt');
  const [dataFormat, setDataFormat] = useState<DataFormat>(profile?.data_format ?? 'json');
  const [intervalText, setIntervalText] = useState(String(profile?.expected_interval ?? 60));
  const interval = readInterval(intervalText);
  // Un ancien profil sans mapping garde les valeurs brutes : on ne change pas ce choix à sa place.
  const [translated, setTranslated] = useState(!profile || Object.keys(profile.mapping).length > 0);
  const [rows, setRows] = useState(() => {
    const saved = rowsFromMapping(profile?.mapping ?? {});
    return saved.length > 0 ? saved : [emptyRow()];
  });
  const [keysText, setKeysText] = useState<string | null>(null);
  const [models, setModels] = useState<SensorModel[]>([]);
  const [modelId, setModelId] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const errorId = `${formId}-error`;

  useEffect(() => {
    const controller = new AbortController();
    // Les modèles sont une aide : sans eux, le formulaire reste utilisable.
    listSensorModels(controller.signal).then((result) => {
      if (!controller.signal.aborted) setModels(result);
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  function applyModel(id: string) {
    setModelId(id);
    const model = models.find((candidate) => candidate.id === id);
    if (!model) return;
    const previousNames = models.map((candidate) => candidate.name);
    if (!name.trim() || previousNames.includes(name)) setName(model.name);
    setDeviceType('sensor');
    setTranslated(true);
    setRows(rowsFromMapping(model.mapping));
    setError(null);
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

    if (interval === null) {
      setError({ field: 'interval', message: 'La fréquence d’envoi doit être un nombre entier de secondes, entre 5 et 2 592 000 (30 jours).' });
      intervalInput.current?.focus();
      return;
    }

    const result = translated ? mappingFromRows(rows) : { mapping: {} };
    if ('issue' in result) {
      setError({ message: result.issue.message, row: result.issue });
      return;
    }
    const { mapping } = result;
    const dataKeys = translated
      ? Object.keys(mapping)
      : keysText === null ? profile?.data_keys ?? [] : keysText.split(',').map((key) => key.trim()).filter(Boolean);
    if (translated && dataKeys.length === 0) {
      setError({ message: 'Ajoutez au moins une mesure.' });
      return;
    }

    setError(null);
    setPending(true);
    try {
      await onSave({
        name: profileName,
        device_type: deviceType,
        protocol,
        data_format: dataFormat,
        expected_interval: interval,
        data_keys: dataKeys,
        mapping,
      });
    } catch (reason) {
      setError(saveError(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="status-panel profile-form-panel" aria-labelledby={`${formId}-title`}>
      <h2 id={`${formId}-title`}>{profile ? 'Modifier le profil' : 'Créer un profil'}</h2>
      <form className="profile-form" method="post" onSubmit={handleSubmit} noValidate aria-busy={pending}>
        <fieldset className="profile-form-fields" disabled={pending}>
          {!profile && models.length > 0 && (
            <label className="profile-field">
              Partir d’un modèle de capteur
              <select value={modelId} onChange={(event) => applyModel(event.target.value)}>
                <option value="">Aucun, profil personnalisé</option>
                {models.map(({ id, name: modelName, description }) => (
                  <option key={id} value={id}>{modelName} : {description}</option>
                ))}
              </select>
            </label>
          )}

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
            <label className="profile-field">
              Format des messages
              <select name="data_format" value={dataFormat}
                onChange={(event) => setDataFormat(event.target.value as DataFormat)}>
                <option value="json">JSON</option>
                <option value="xml">XML</option>
                <option value="csv">CSV</option>
                <option value="auto">Détection automatique</option>
              </select>
            </label>
          </div>

          <label className="profile-field">
            Fréquence d’envoi attendue (en secondes)
            <input ref={intervalInput} name="expected_interval" type="number" min={minInterval} max={maxInterval} step={1}
              value={intervalText}
              onChange={(event) => {
                setIntervalText(event.target.value);
                if (error?.field === 'interval') setError(null);
              }}
              aria-invalid={error?.field === 'interval' || undefined}
              aria-describedby={error?.field === 'interval' ? errorId : undefined} />
            <span className="field-hint">
              {interval === null
                ? 'Entre 5 secondes et 30 jours.'
                : `L’équipement passe hors ligne après ${formatDuration(interval * 2)} sans mesure valide.`}
            </span>
          </label>

          <label className="check-field">
            <input type="checkbox" checked={translated} onChange={(event) => {
              setTranslated(event.target.checked);
              setError(null);
            }} />
            Définir les mesures attendues
          </label>

          {translated ? (
            <MappingEditor rows={rows} format={dataFormat} issue={error?.row ?? null} errorId={errorId}
              onChange={(next) => {
                setRows(next);
                if (error?.row) setError(null);
              }} />
          ) : (
            <label className="profile-field">
              Clés attendues, séparées par des virgules (facultatif)
              <input value={keysText ?? profile?.data_keys.join(', ') ?? ''} placeholder="temperature, humidity"
                onChange={(event) => setKeysText(event.target.value)} />
              <span className="field-hint">Toutes les valeurs numériques reçues sont enregistrées telles quelles.</span>
            </label>
          )}

          <MessageTester rows={translated ? rows : []} format={dataFormat} />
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
