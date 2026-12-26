import { useState, type FormEvent } from 'react';
import type { LayoutItem } from 'react-grid-layout';
import type { Geometry } from './layout';

export function WidgetGeometryForm({ label, item, columns, onApply, onCancel }: {
  label: string;
  item: LayoutItem;
  columns: number;
  onApply: (geometry: Geometry) => string | null;
  onCancel: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = {
      x: Number(data.get('column')) - 1,
      y: Number(data.get('row')) - 1,
      w: Number(data.get('width')),
      h: Number(data.get('height')),
    };
    setError(onApply(next));
  }

  return (
    <form className="status-panel dashboard-geometry" aria-label={`Position et taille du widget ${label}`} onSubmit={submit}>
      <h2>Position et taille · {label}</h2>
      <div className="dashboard-geometry-fields">
        <label className="device-field">
          Colonne
          <input type="number" name="column" min={1} max={columns} defaultValue={item.x + 1} autoFocus required />
        </label>
        <label className="device-field">
          Ligne
          <input type="number" name="row" min={1} defaultValue={item.y + 1} required />
        </label>
        <label className="device-field">
          Largeur
          <input type="number" name="width" min={item.minW} max={columns} defaultValue={item.w} required />
        </label>
        <label className="device-field">
          Hauteur
          <input type="number" name="height" min={item.minH} defaultValue={item.h} required />
        </label>
      </div>
      {error && <p className="devices-error" role="alert">{error}</p>}
      <div className="devices-actions">
        <button type="submit" className="devices-primary">Appliquer</button>
        <button type="button" className="devices-secondary" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  );
}
