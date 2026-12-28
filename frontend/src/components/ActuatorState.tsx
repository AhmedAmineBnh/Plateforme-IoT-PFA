import type { ActuatorStatus } from '../hooks/useActuatorState';
import { dateTimeFormat } from '../dashboard/measurementFormat';

const streamMessages: Record<Exclude<ActuatorStatus['stream'], 'live'>, string> = {
  connecting: 'Connexion au flux de télémétrie…',
  waiting: 'En attente d’un état envoyé par l’actionneur.',
  reconnecting: 'Flux de télémétrie interrompu. Reconnexion en cours…',
  unavailable: 'Flux de télémétrie indisponible.',
};

export function ActuatorState({ stream, reading, history, retryHistory }: ActuatorStatus) {
  const label = reading && stream !== 'live' ? 'Dernier état connu' : 'État de l’actionneur';
  const stateText = reading ? (reading.on ? 'ON' : 'OFF') : 'Inconnu';
  const waitingMessage = !reading && history === 'loading' ? 'Chargement du dernier état enregistré…' : null;

  return (
    <div className="actuator-state" role="status">
      <p className="actuator-state-reading">
        {label}
        <span className={stream === 'live' && reading?.on ? 'device-status device-status-online' : 'device-status'}>
          {stateText}
        </span>
        {reading && <time dateTime={new Date(reading.timestamp).toISOString()}>{dateTimeFormat.format(reading.timestamp)}</time>}
      </p>
      {stream !== 'live' && <p>{waitingMessage ?? streamMessages[stream]}</p>}
      {history === 'error' && !reading && (
        <div className="devices-actions">
          <p className="devices-error" role="alert">Impossible de charger le dernier état enregistré.</p>
          <button type="button" className="devices-secondary" onClick={retryHistory}>Réessayer</button>
        </div>
      )}
    </div>
  );
}
