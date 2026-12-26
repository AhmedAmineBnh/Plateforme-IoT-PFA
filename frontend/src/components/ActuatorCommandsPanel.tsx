import { useState } from 'react';
import type { Device } from '../api/devices';
import type { Profile } from '../api/profiles';
import { CommandWidget } from './CommandWidget';

export function ActuatorCommandsPanel({ devices, profiles, disabled, onSendingChange }: {
  devices: Device[];
  profiles: Profile[];
  disabled: boolean;
  onSendingChange: (sending: boolean) => void;
}) {
  const [selectedDevice, setSelectedDevice] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const actuatorProfiles = new Map(profiles.filter(({ device_type }) => device_type === 'actuator')
    .map((profile) => [profile.id, profile]));
  const actuators = devices.filter(({ profile_id }) => actuatorProfiles.has(profile_id));
  const device = actuators.find(({ id }) => String(id) === selectedDevice);
  const profile = device && actuatorProfiles.get(device.profile_id);
  const mapping = Object.entries(profile?.mapping ?? {});
  const commandKeys = mapping.length > 0
    ? mapping.filter(([, rule]) => rule && typeof rule === 'object' && 'type' in rule && rule.type === 'boolean')
      .map(([key]) => key)
    : [...new Set(profile?.data_keys.filter((key) => key.trim() && Array.from(key).length <= 100))];
  const customKey = profile && mapping.length === 0 && commandKeys.length === 0;
  const commandKey = customKey ? selectedKey.trim() : commandKeys.find((key) => key === selectedKey) ?? '';

  if (actuators.length === 0) return null;

  return (
    <section className="status-panel actuator-commands" aria-labelledby="actuator-commands-title">
      <h2 id="actuator-commands-title">Commander un actionneur</h2>
      <div className="actuator-command-fields">
        <label className="device-field">
          Actionneur
          <select value={device ? selectedDevice : ''} disabled={disabled} onChange={(event) => {
            setSelectedDevice(event.target.value);
            setSelectedKey('');
          }}>
            <option value="">Choisir un actionneur</option>
            {actuators.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="device-field">
          Commande
          {customKey ? (
            <input value={selectedKey} disabled={disabled} onChange={(event) => {
              setSelectedKey(Array.from(event.target.value).slice(0, 100).join(''));
            }} />
          ) : (
            <select value={commandKey} disabled={disabled || commandKeys.length === 0} onChange={(event) => setSelectedKey(event.target.value)}>
              <option value="">Choisir une clé</option>
              {commandKeys.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          )}
        </label>
      </div>
      {profile && !customKey && commandKeys.length === 0 && <p>Le mapping de ce profil ne définit aucune clé booléenne.</p>}
      <CommandWidget deviceId={device?.id} commandKey={commandKey} disabled={disabled} onSendingChange={onSendingChange} />
    </section>
  );
}
