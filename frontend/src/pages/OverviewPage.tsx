import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { readOverview, type LatestMeasure, type Overview, type OverviewDevice } from '../api/overview';
import { Icon, type IconName } from '../components/Icon';
import { dateTimeFormat, formatMeasurement } from '../dashboard/measurementFormat';

const refreshMs = 5_000;

function StatTile({ icon, label, value, detail, to, alert = false }: {
  icon: IconName; label: string; value: string; detail: string; to: string; alert?: boolean;
}) {
  return (
    <li>
      <Link className={alert ? 'stat-tile stat-tile-alert' : 'stat-tile'} to={to}>
        <span className="card-icon"><Icon name={icon} /></span>
        <span className="stat-label">{label}</span>
        <strong className="stat-value">{value}</strong>
        <span className="stat-detail">{detail}</span>
      </Link>
    </li>
  );
}

function measureText({ type, value, unit }: LatestMeasure): string {
  return type === 'boolean' ? (value === 1 ? 'Oui' : 'Non') : formatMeasurement(value, unit);
}

function DeviceOverview({ device }: { device: OverviewDevice }) {
  const online = device.status === 'online';
  return (
    <li className={online ? 'device-card device-card-online' : 'device-card'}>
      <header>
        <span className="card-icon"><Icon name="device" /></span>
        <div>
          <h3>{device.name}</h3>
          <p>{device.profile_name}</p>
        </div>
        <span className={online ? 'device-status device-status-online' : 'device-status'}>
          {online ? 'En ligne' : 'Hors ligne'}
        </span>
      </header>
      {device.measures.length > 0 ? (
        <dl className="latest-measures">
          {device.measures.map((measure) => (
            <div key={measure.key}>
              <dt>{measure.key}</dt>
              <dd>{measureText(measure)}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="field-hint">Aucune mesure reçue.</p>}
      <p className="field-hint">
        {device.last_seen ? `Dernier message : ${dateTimeFormat.format(new Date(device.last_seen))}` : 'Jamais connecté'}
      </p>
    </li>
  );
}

function OverviewContent({ overview }: { overview: Overview }) {
  const { devices, active_alarms: alarms, active_alarm_count: alarmCount } = overview;
  const online = devices.filter(({ status }) => status === 'online').length;
  const offline = devices.length - online;

  return (
    <>
      <ul className="stat-grid" aria-label="Indicateurs">
        <StatTile icon="device" label="Équipements en ligne" value={`${online} / ${devices.length}`}
          detail={offline === 0 ? 'Aucun hors ligne' : `${offline} hors ligne`} to="/admin/equipements" />
        <StatTile icon="alarm" label="Alarmes actives" value={String(alarmCount)} alert={alarmCount > 0}
          detail={alarmCount > 0 ? 'À vérifier' : 'Tout est normal'} to="/admin/alarmes" />
        <StatTile icon="dashboard" label="Mesures reçues" value={overview.measures_last_24h.toLocaleString('fr-FR')}
          detail="Dernières 24 heures" to="/admin/tableaux-de-bord" />
      </ul>

      <div className="overview-layout">
        <section aria-labelledby="overview-devices">
          <h2 id="overview-devices">Dernières mesures</h2>
          {devices.length === 0 ? (
            <div className="status-panel">
              <p>Aucun équipement. Commencez par <Link className="return-link" to="/admin/profils">créer un profil</Link>,
                puis <Link className="return-link" to="/admin/equipements">ajoutez un équipement</Link>.</p>
            </div>
          ) : (
            <ul className="device-grid">
              {devices.map((device) => <DeviceOverview key={device.id} device={device} />)}
            </ul>
          )}
        </section>

        <section aria-labelledby="overview-alarms">
          <h2 id="overview-alarms">Alarmes actives</h2>
          <div className="status-panel">
            {alarms.length === 0 ? <p>Aucune alarme active.</p> : (
              <ul className="alarm-list">
                {alarms.map((alarm) => (
                  <li key={alarm.id} className="alarm-item">
                    <strong>{alarm.device_name}</strong>
                    <span>{alarm.data_key} {alarm.operator} {alarm.threshold} (valeur : {alarm.value})</span>
                    <time dateTime={alarm.created_at}>Depuis le {dateTimeFormat.format(new Date(alarm.created_at))}</time>
                  </li>
                ))}
              </ul>
            )}
            {alarmCount > alarms.length && <p>Et {alarmCount - alarms.length} autres.</p>}
            <Link className="return-link" to="/admin/alarmes">Voir toutes les alarmes</Link>
          </div>
        </section>
      </div>
    </>
  );
}

export function OverviewPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function load() {
      try {
        const result = await readOverview(controller.signal);
        if (controller.signal.aborted) return;
        setOverview(result);
        setFailed(false);
      } catch {
        if (controller.signal.aborted) return;
        setFailed(true);
      }
      timer = window.setTimeout(() => void load(), refreshMs);
    }
    void load();
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  return (
    <>
      <header className="page-heading">
        <h1>Vue d’ensemble</h1>
        <p>État de la plateforme, actualisé toutes les 5 secondes.</p>
      </header>
      {failed && (
        <p className="devices-error" role="alert">
          {overview ? 'Actualisation impossible. Les dernières données connues restent affichées.' : 'Impossible de charger la vue d’ensemble. Nouvel essai automatique.'}
        </p>
      )}
      {!overview && !failed && <p role="status">Chargement de la vue d’ensemble…</p>}
      {overview && <OverviewContent overview={overview} />}
    </>
  );
}
