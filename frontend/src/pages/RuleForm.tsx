import { useId, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { Profile } from '../api/profiles';
import type { Rule, RuleInput, RuleOperator } from '../api/rules';

const errors: Partial<Record<number, string>> = {
  404: 'La règle ou le profil n’existe plus. Annulez, puis actualisez la page.',
  422: 'La règle a été refusée. Vérifiez la mesure et le seuil.',
};

export function RuleForm({ rule, profiles, onSave, onCancel }: {
  rule: Rule | null;
  profiles: Profile[];
  onSave: (input: RuleInput) => Promise<void>;
  onCancel: () => void;
}) {
  const titleId = useId();
  const [profileId, setProfileId] = useState(rule?.profile_id ?? profiles[0]?.id);
  const [dataKey, setDataKey] = useState(rule?.data_key ?? '');
  const [operator, setOperator] = useState<RuleOperator>(rule?.operator ?? '>');
  const [threshold, setThreshold] = useState(rule ? String(rule.threshold) : '');
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const profile = profiles.find(({ id }) => id === profileId);
  const mapping = profile?.mapping ?? {};
  const keys = Object.keys(mapping).length > 0 ? Object.keys(mapping) : [...new Set(profile?.data_keys)];
  const measure = Object.hasOwn(mapping, dataKey) ? mapping[dataKey] : undefined;
  const isBoolean = measure?.type === 'boolean';

  function selectKey(key: string) {
    setDataKey(key);
    const nextIsBoolean = Object.hasOwn(mapping, key) && mapping[key].type === 'boolean';
    if (nextIsBoolean) {
      setOperator('=');
      setThreshold('1');
    } else if (isBoolean) {
      setOperator('>');
      setThreshold('');
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = Number(threshold.trim().replace(',', '.'));
    if (profileId === undefined || !dataKey.trim()) return setError('Choisissez un profil et une mesure.');
    if (!threshold.trim() || !Number.isFinite(value)) return setError('Le seuil doit être un nombre.');

    setError(null);
    setPending(true);
    try {
      await onSave({ profile_id: profileId, data_key: dataKey.trim(), operator, threshold: value, enabled });
    } catch (reason) {
      setError((reason instanceof ApiError && errors[reason.status]) || 'Impossible d’enregistrer la règle. Réessayez.');
      setPending(false);
    }
  }

  return (
    <section className="status-panel rule-form-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{rule ? 'Modifier la règle' : 'Créer une règle'}</h2>
      <form className="device-form" onSubmit={handleSubmit} noValidate aria-busy={pending}>
        <fieldset className="device-form-fields" disabled={pending}>
          <div className="rule-fields">
            <label className="device-field">
              Profil
              <select value={profileId ?? ''} autoFocus onChange={(event) => {
                setProfileId(Number(event.target.value));
                setDataKey('');
                setOperator('>');
                setThreshold('');
              }}>
                {profiles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="device-field">
              Mesure
              {keys.length > 0 ? (
                <select value={keys.includes(dataKey) ? dataKey : ''} onChange={(event) => selectKey(event.target.value)}>
                  <option value="" disabled>Choisir une mesure</option>
                  {keys.map((key) => <option key={key} value={key}>{key}</option>)}
                </select>
              ) : (
                <input value={dataKey} maxLength={100} placeholder="temperature"
                  onChange={(event) => setDataKey(event.target.value)} />
              )}
            </label>
            {isBoolean ? (
              <label className="device-field">
                Alarme quand la valeur est
                <select value={threshold} onChange={(event) => setThreshold(event.target.value)}>
                  <option value="1">Oui</option>
                  <option value="0">Non</option>
                </select>
              </label>
            ) : (
              <>
                <label className="device-field">
                  Condition
                  <select value={operator} onChange={(event) => setOperator(event.target.value as RuleOperator)}>
                    <option value=">">Supérieure à</option>
                    <option value="<">Inférieure à</option>
                    <option value="=">Égale à</option>
                  </select>
                </label>
                <label className="device-field">
                  {measure?.unit ? `Seuil (${measure.unit})` : 'Seuil'}
                  <input value={threshold} inputMode="decimal" onChange={(event) => setThreshold(event.target.value)} />
                </label>
              </>
            )}
          </div>
          <label className="check-field">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            Règle activée
          </label>
        </fieldset>
        {error && <p className="devices-error" role="alert">{error}</p>}
        <div className="devices-actions">
          <button className="devices-primary" type="submit" disabled={pending}>
            {pending ? 'Enregistrement…' : 'Enregistrer'}
          </button>
          <button className="devices-secondary" type="button" onClick={onCancel} disabled={pending}>Annuler</button>
        </div>
      </form>
    </section>
  );
}
