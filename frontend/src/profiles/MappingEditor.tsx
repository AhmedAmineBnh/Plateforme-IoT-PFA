import { useRef } from 'react';
import type { DataFormat } from '../api/profiles';
import { emptyRow, exampleMessage, type MappingRow, type RowField, type RowIssue } from './mappingRows';

const pathHints: Record<DataFormat, string> = {
  json: 'Clé JSON, par exemple « temperature », ou « data.temp » si la valeur est imbriquée.',
  auto: 'Clé JSON, par exemple « temperature », ou « data.temp » si la valeur est imbriquée.',
  xml: 'Nom de la balise sans la racine, par exemple « temperature » ou « air.temp ».',
  csv: 'Titre de la colonne dans la ligne d’en-têtes.',
};

export function MappingEditor({ rows, format, issue, errorId, onChange }: {
  rows: MappingRow[];
  format: DataFormat;
  issue: RowIssue | null;
  errorId: string;
  onChange: (rows: MappingRow[]) => void;
}) {
  const addButton = useRef<HTMLButtonElement>(null);
  const example = exampleMessage(rows, format);

  function update(id: number, change: Partial<MappingRow>) {
    onChange(rows.map((row) => row.id === id ? { ...row, ...change } : row));
  }

  function invalid(row: MappingRow, field: RowField) {
    const isInvalid = issue?.rowId === row.id && issue.field === field;
    return { 'aria-invalid': isInvalid || undefined, 'aria-describedby': isInvalid ? errorId : undefined };
  }

  return (
    <fieldset className="mapping-editor">
      <legend>Mesures</legend>
      <p className="field-hint">{pathHints[format]}</p>
      {rows.map((row, index) => (
        <div className="mapping-row" key={row.id} role="group" aria-label={`Mesure ${index + 1}`}>
          <label className="profile-field">
            Nom
            <input value={row.name} placeholder="temperature" {...invalid(row, 'name')} onChange={(event) => {
              const name = event.target.value;
              // Le chemin suit le nom tant qu'il n'a pas été personnalisé.
              update(row.id, row.path === row.name ? { name, path: name } : { name });
            }} />
          </label>
          <label className="profile-field">
            Chemin dans le message
            <input value={row.path} placeholder="data.temp" {...invalid(row, 'path')}
              onChange={(event) => update(row.id, { path: event.target.value })} />
          </label>
          <label className="profile-field">
            Type
            <select value={row.type} onChange={(event) => update(row.id, { type: event.target.value as MappingRow['type'] })}>
              <option value="number">Nombre</option>
              <option value="boolean">Oui / Non</option>
            </select>
          </label>
          {row.type === 'number' && (
            <>
              <label className="profile-field">
                Unité
                <input value={row.unit} placeholder="°C" onChange={(event) => update(row.id, { unit: event.target.value })} />
              </label>
              <label className="profile-field">
                Min
                <input value={row.min} inputMode="decimal" {...invalid(row, 'min')}
                  onChange={(event) => update(row.id, { min: event.target.value })} />
              </label>
              <label className="profile-field">
                Max
                <input value={row.max} inputMode="decimal" {...invalid(row, 'max')}
                  onChange={(event) => update(row.id, { max: event.target.value })} />
              </label>
            </>
          )}
          <button className="profiles-secondary mapping-remove" type="button" aria-label={`Retirer la mesure ${index + 1}`}
            onClick={() => {
              onChange(rows.filter(({ id }) => id !== row.id));
              addButton.current?.focus();
            }}>Retirer</button>
        </div>
      ))}
      <button ref={addButton} className="profiles-secondary" type="button" onClick={() => onChange([...rows, emptyRow()])}>
        Ajouter une mesure
      </button>
      {example && (
        <figure className="message-example">
          <figcaption>Exemple de message {format.toUpperCase()} attendu</figcaption>
          <pre tabIndex={0}>{example}</pre>
        </figure>
      )}
    </fieldset>
  );
}
