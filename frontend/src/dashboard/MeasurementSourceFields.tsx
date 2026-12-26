import type { DeviceBinding } from '../api/devices';
import type { MeasurementSource } from './measurementSources';

export function MeasurementSourceFields({ sources, selection, disabled, onSelectionChange }: {
  sources: MeasurementSource[];
  selection: DeviceBinding;
  disabled: boolean;
  onSelectionChange: (next: DeviceBinding) => void;
}) {
  const source = sources.find(({ id }) => id === selection.device_id);
  const unavailableDevice = selection.device_id !== null && !source;
  const selectedKey = source ? selection.data_key ?? '' : '';
  const unavailableKey = Boolean(source && selectedKey && !source.allowCustomKey &&
    !source.keys.some(({ key }) => key === selectedKey));

  function selectKey(key: string) {
    onSelectionChange({ device_id: selection.device_id, data_key: key || null });
  }

  if (sources.length === 0 && !unavailableDevice) return <p>Aucun équipement disponible.</p>;

  return (
    <div className="measurement-source-fields">
      <label className="device-field">
        Équipement
        <select value={selection.device_id ?? ''} disabled={disabled} aria-invalid={unavailableDevice || undefined}
          onChange={(event) => {
            const value = event.currentTarget.value;
            const device = sources.find(({ id }) => String(id) === value);
            onSelectionChange({ device_id: device?.id ?? null, data_key: null });
          }}>
          <option value="">Choisir un équipement</option>
          {unavailableDevice && <option value={selection.device_id ?? ''} disabled>Équipement indisponible</option>}
          {sources.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>

      <label className="device-field">
        Clé de mesure
        {source?.allowCustomKey ? (
          <input value={selectedKey} placeholder="Ex. data.temperature" disabled={disabled} onChange={(event) => {
            const key = Array.from(event.currentTarget.value).filter((character) => character !== '\0').slice(0, 100).join('');
            selectKey(key);
          }} />
        ) : (
          <select value={selectedKey} disabled={disabled || !source} aria-invalid={unavailableKey || undefined}
            onChange={(event) => selectKey(event.currentTarget.value)}>
            <option value="">Choisir une clé</option>
            {unavailableKey && <option value={selectedKey} disabled>{selectedKey} (indisponible)</option>}
            {source?.keys.map(({ key, unit }) => (
              <option key={key} value={key}>{unit ? `${key} (${unit})` : key}</option>
            ))}
          </select>
        )}
      </label>
    </div>
  );
}
