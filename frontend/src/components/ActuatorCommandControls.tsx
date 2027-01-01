import { useState } from 'react';
import type { Device, DeviceBinding } from '../api/devices';
import type { Mapping, Profile } from '../api/profiles';
import { CommandWidget } from './CommandWidget';
import { SliderWidget } from './SliderWidget';

export type CommandControl = 'switch' | 'slider';

export type ActuatorOption = {
  id: number;
  name: string;
  commandKeys: string[];
  allowCustomKey: boolean;
  rules: Mapping;
};

export function getActuatorOptions(
  devices: Device[], profiles: Profile[], control: CommandControl = 'switch',
): ActuatorOption[] {
  const keyType = control === 'switch' ? 'boolean' : 'number';
  const actuatorProfiles = new Map<number, Pick<ActuatorOption, 'commandKeys' | 'allowCustomKey' | 'rules'>>();
  for (const profile of profiles) {
    if (profile.device_type !== 'actuator') continue;

    const mapping = Object.entries(profile.mapping ?? {});
    const commandKeys = mapping.length > 0
      ? mapping.filter(([, rule]) => (rule.type ?? 'number') === keyType)
        .map(([key]) => key)
      : [...new Set(profile.data_keys.filter((key) => key.trim() && Array.from(key).length <= 100))];
    actuatorProfiles.set(profile.id, {
      commandKeys,
      rules: profile.mapping ?? {},
      allowCustomKey: mapping.length === 0 && commandKeys.length === 0,
    });
  }

  return devices.flatMap(({ id, name, profile_id }) => {
    const commands = actuatorProfiles.get(profile_id);
    return commands ? [{ id, name, ...commands }] : [];
  });
}

export function ActuatorCommandControls({
  control = 'switch', actuators, selection, onSelectionChange, disabled = false, onSendingChange,
}: {
  control?: CommandControl;
  actuators: ActuatorOption[];
  selection: DeviceBinding;
  onSelectionChange: (next: DeviceBinding) => void;
  disabled?: boolean;
  onSendingChange?: (sending: boolean) => void;
}) {
  const [sending, setSending] = useState(false);
  const controlsDisabled = disabled || sending;
  const actuator = actuators.find(({ id }) => id === selection.device_id);
  const commandKeys = actuator?.commandKeys ?? [];
  const keyLabel = control === 'switch' ? 'booléenne' : 'numérique';
  const selectedKey = selection.data_key ?? '';
  const customKey = selectedKey.trim();
  const commandKey = actuator?.allowCustomKey && Array.from(customKey).length <= 100
    ? customKey
    : (commandKeys.includes(selectedKey) ? selectedKey : '');
  const rule = actuator && Object.hasOwn(actuator.rules, commandKey) ? actuator.rules[commandKey] : undefined;

  function selectKey(key: string) {
    onSelectionChange({ ...selection, data_key: key || null });
  }

  function handleSendingChange(next: boolean) {
    setSending(next);
    onSendingChange?.(next);
  }

  if (actuators.length === 0) return <p>Aucun actionneur disponible.</p>;

  return (
    <>
      <div className="actuator-command-fields">
        <label className="device-field">
          Actionneur
          <select value={actuator?.id ?? ''} disabled={controlsDisabled} onChange={(event) => {
            const id = event.currentTarget.value;
            const nextActuator = actuators.find((option) => String(option.id) === id);
            onSelectionChange({ device_id: nextActuator?.id ?? null, data_key: null });
          }}>
            <option value="">Choisir un actionneur</option>
            {actuators.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="device-field">
          Commande
          {actuator?.allowCustomKey ? (
            <input value={selectedKey} disabled={controlsDisabled} onChange={(event) => {
              selectKey(Array.from(event.currentTarget.value).slice(0, 100).join(''));
            }} />
          ) : (
            <select value={commandKey} disabled={controlsDisabled || commandKeys.length === 0}
              onChange={(event) => selectKey(event.currentTarget.value)}>
              <option value="">Choisir une clé</option>
              {commandKeys.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          )}
        </label>
      </div>
      {actuator && !actuator.allowCustomKey && commandKeys.length === 0 && (
        <p>Le mapping de ce profil ne définit aucune clé {keyLabel}.</p>
      )}
      {control === 'switch' ? (
        <CommandWidget deviceId={actuator?.id} commandKey={commandKey} disabled={controlsDisabled}
          onSendingChange={handleSendingChange} />
      ) : actuator && commandKey && (
        <SliderWidget key={`${actuator.id}/${commandKey}`} deviceId={actuator.id} commandKey={commandKey}
          unit={rule?.unit} min={rule?.min} max={rule?.max} disabled={controlsDisabled} onSendingChange={handleSendingChange} />
      )}
    </>
  );
}
