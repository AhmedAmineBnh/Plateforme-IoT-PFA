import { useState } from 'react';
import { ApiError } from '../api/client';
import { testMessage, type DataFormat, type MessageTestResult } from '../api/profiles';
import { exampleMessage, mappingFromRows, type MappingRow } from './mappingRows';

const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 6 });

/** Essaie un message avec la configuration affichée, même si elle n'est pas encore enregistrée. */
export function MessageTester({ rows, format }: { rows: MappingRow[]; format: DataFormat }) {
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tested, setTested] = useState<{ config: string; result: MessageTestResult } | null>(null);
  const config = JSON.stringify([format, rows, message]);
  // Un résultat ne vaut que pour la configuration et le message testés.
  const result = tested?.config === config ? tested.result : null;
  const example = exampleMessage(rows, format);

  async function runTest() {
    setError(null);
    setTested(null);
    if (!message.trim()) {
      setError('Collez un message à tester.');
      return;
    }
    const read = rows.length > 0 ? mappingFromRows(rows) : { mapping: {} };
    if ('issue' in read) {
      setError(read.issue.message);
      return;
    }
    setPending(true);
    try {
      setTested({ config, result: await testMessage(format, read.mapping, message) });
    } catch (reason) {
      setError(reason instanceof ApiError && reason.status === 422
        ? 'Test refusé. Vérifiez les mesures et la taille du message (20 000 caractères au maximum).'
        : 'Impossible de tester le message. Réessayez dans un instant.');
    } finally {
      setPending(false);
    }
  }

  return (
    <fieldset className="mapping-editor message-tester" aria-busy={pending}>
      <legend>Tester un message</legend>
      <p className="field-hint">Collez un message de l’appareil pour voir ce qui sera lu. Rien n’est enregistré.</p>
      <label className="profile-field">
        Message reçu
        <textarea value={message} rows={5} spellCheck={false} onChange={(event) => {
          setMessage(event.target.value);
          setError(null);
        }} />
      </label>
      <div className="profiles-actions">
        <button className="profiles-secondary" type="button" disabled={pending} onClick={runTest}>
          {pending ? 'Test…' : 'Tester le message'}
        </button>
        {example && (
          <button className="profiles-secondary" type="button" disabled={pending} onClick={() => {
            setMessage(example);
            setError(null);
          }}>Remplir avec l’exemple</button>
        )}
      </div>

      {error && <p className="profiles-error" role="alert">{error}</p>}
      {result?.error && <p className="profiles-error" role="alert">Message illisible : {result.error}</p>}
      {result && !result.error && (
        <div className="result-panel">
          <p role="status">
            <strong>
              Valides : {result.measures.length} · Refusées : {result.rejected.length} · Absentes : {result.missing.length}
            </strong>
          </p>
          <div className="result-scroll">
            <table className="result-table">
              <thead><tr><th>Mesure</th><th>Valeur</th><th>Résultat</th></tr></thead>
              <tbody>
                {result.measures.map(({ key, value, unit, type }) => (
                  <tr key={`valid-${key}`}>
                    <td>{key}</td>
                    <td>{type === 'boolean' ? (value ? 'Oui' : 'Non') : `${numberFormat.format(value)} ${unit}`.trim()}</td>
                    <td><strong className="result-created">Valide</strong></td>
                  </tr>
                ))}
                {result.rejected.map(({ key, reason }) => (
                  <tr key={`rejected-${key}`}>
                    <td>{key}</td><td>—</td>
                    <td><strong className="result-error">Refusée</strong><small>{reason}</small></td>
                  </tr>
                ))}
                {result.missing.map((key) => (
                  <tr key={`missing-${key}`}>
                    <td>{key}</td><td>—</td>
                    <td><strong className="result-duplicate">Absente</strong><small>Introuvable dans le message</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </fieldset>
  );
}
