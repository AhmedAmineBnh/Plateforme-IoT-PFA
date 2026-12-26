import type { ActuatorStatus } from '../hooks/useActuatorState';

const streamMessages: Record<Exclude<ActuatorStatus['stream'], 'live'>, string> = {
  connecting: 'Connexion au flux de télémétrie…',
  waiting: 'En attente d’un état envoyé par l’actionneur.',
  reconnecting: 'Flux de télémétrie interrompu. Reconnexion en cours…',
  unavailable: 'Flux de télémétrie indisponible.',
};

export function ActuatorState({ stream, reading }: ActuatorStatus) {
  const label = reading && stream !== 'live' ? 'Dernier état connu' : 'État de l’actionneur';
  const stateText = reading ? (reading.on ? 'ON' : 'OFF') : 'Inconnu';

  return (
    <div className="actuator-state" role="status">
      <p className="actuator-state-reading">
        {label}
        <span className={stream === 'live' && reading?.on ? 'device-status device-status-online' : 'device-status'}>
          {stateText}
        </span>
      </p>
      {stream !== 'live' && <p>{streamMessages[stream]}</p>}
    </div>
  );
}
