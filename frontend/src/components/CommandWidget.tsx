import { useState } from 'react';
import { ApiError } from '../api/client';
import { sendDeviceCommand } from '../api/devices';
import { useActuatorState } from '../hooks/useActuatorState';
import type { TelemetryTransport } from '../hooks/useLiveMeasurements';
import { ActuatorState } from './ActuatorState';

type CommandResult =
  | { status: 'sending' }
  | { status: 'sent' | 'error'; deviceId: number; commandKey: string; message: string };

const commandErrors: Partial<Record<number, string>> = {
  403: 'Vous n’avez pas l’autorisation d’envoyer cette commande.',
  404: 'Cet équipement est introuvable. Actualisez la liste.',
  409: 'Cet équipement n’est plus configuré comme actionneur.',
  422: 'La commande ne correspond pas au mapping du profil. Vérifiez sa configuration.',
  503: 'Le broker MQTT est indisponible. Réessayez plus tard.',
};

export function CommandWidget({ deviceId, commandKey, disabled = false, onSendingChange, transport = 'websocket' }: {
  deviceId: number | undefined;
  commandKey: string;
  disabled?: boolean;
  onSendingChange?: (sending: boolean) => void;
  transport?: TelemetryTransport;
}) {
  const [result, setResult] = useState<CommandResult | null>(null);
  const actuator = useActuatorState(deviceId, commandKey, transport);
  const sending = result?.status === 'sending';
  const feedback = result && result.status !== 'sending' &&
    result.deviceId === deviceId && result.commandKey === commandKey ? result : null;
  const canSend = !disabled && !sending && deviceId !== undefined && commandKey.length > 0 &&
    (transport === 'polling' ? actuator.history === 'ready' || actuator.reading !== null : actuator.stream !== 'connecting');

  async function send(value: boolean) {
    if (!canSend || deviceId === undefined) return;

    setResult({ status: 'sending' });
    onSendingChange?.(true);
    try {
      await sendDeviceCommand(deviceId, commandKey, value);
      const message = value ? 'Commande ON envoyée.' : 'Commande OFF envoyée.';
      setResult({ status: 'sent', deviceId, commandKey, message });
    } catch (error) {
      const detail = error instanceof ApiError ? commandErrors[error.status] : undefined;
      const message = detail ?? 'Impossible de vérifier l’envoi de la commande.';
      setResult({ status: 'error', deviceId, commandKey, message });
    } finally {
      onSendingChange?.(false);
    }
  }

  return (
    <div className="actuator-command-widget">
      {deviceId !== undefined && commandKey && <ActuatorState {...actuator} />}
      <div className="devices-actions" role="group" aria-label="Envoyer une commande ON/OFF">
        <button type="button" className="devices-primary" disabled={!canSend} onClick={() => void send(true)}>ON</button>
        <button type="button" className="devices-secondary" disabled={!canSend} onClick={() => void send(false)}>OFF</button>
      </div>
      {sending && <p role="status">Envoi de la commande…</p>}
      {feedback?.status === 'sent' && <p className="devices-notice" role="status">{feedback.message}</p>}
      {feedback?.status === 'error' && <p className="devices-error" role="alert">{feedback.message}</p>}
    </div>
  );
}
