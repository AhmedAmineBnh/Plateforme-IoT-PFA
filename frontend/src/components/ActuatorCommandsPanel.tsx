import { useId, useState } from 'react';
import type { Device } from '../api/devices';
import type { Profile } from '../api/profiles';
import { ActuatorCommandControls, getActuatorOptions, type ActuatorSelection } from './ActuatorCommandControls';

export function ActuatorCommandsPanel({ devices, profiles, disabled, onSendingChange }: {
  devices: Device[];
  profiles: Profile[];
  disabled: boolean;
  onSendingChange: (sending: boolean) => void;
}) {
  const titleId = useId();
  const [selection, setSelection] = useState<ActuatorSelection>({ device_id: null, data_key: null });
  const actuators = getActuatorOptions(devices, profiles);

  if (actuators.length === 0) return null;

  return (
    <section className="status-panel actuator-commands" aria-labelledby={titleId}>
      <h2 id={titleId}>Commander un actionneur</h2>
      <ActuatorCommandControls actuators={actuators} selection={selection} onSelectionChange={setSelection}
        disabled={disabled} onSendingChange={onSendingChange} />
    </section>
  );
}
