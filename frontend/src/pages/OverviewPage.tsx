import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { readOverview, type LatestMeasure, type Overview, type OverviewDevice } from '../api/overview';
import { Icon, type IconName } from '../components/Icon';
import { hasNoValidMeasure } from '../components/deviceMessages';
import { NetworkIllustration } from '../components/NetworkIllustration';
import { measureInfo } from '../dashboard/measureInfo';
import { dateTimeFormat, formatMeasurement } from '../dashboard/measurementFormat';

const DeviceMap = lazy(() => import('../dashboard/DeviceMap'));
const refreshMs = 5_000;
const shownMeasures = 6;

function devicePath(id: number) {
  return `/admin/equipements?equipement=${id}`;
}

function StatTile({ icon, label, value, detail, to, tone }: {
  icon: IconName; label: string; value: string; detail: string; to: string; tone: string;
}) {
  return (
    <li>
      <Link className={`stat-tile ${tone}`} to={to}>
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

function MeasureTile({ measure }: { measure: LatestMeasure }) {
  const { label, icon, tone } = measureInfo(measure.key);
  return (
    <div className={`measure-tile ${tone}`}>
      <Icon name={icon} />
      <dt>{label}</dt>
      <dd>{measureText(measure)}</dd>
    </div>
  );
}

function DeviceOverview({ device }: { device: OverviewDevice }) {
  const online = device.status === 'online';
  // Un appareil générique peut envoyer des dizaines de valeurs ; sa position est déjà sur la carte.
  const measures = device.measures.filter(({ key }) => !device.position || measureInfo(key).icon !== 'map');
  const hiddenCount = Math.max(0, measures.length - shownMeasures);
  return (
    <li className="device-card">
      <header>
        <span className="card-icon"><Icon name="device" /></span>
        <div>
          <h3><Link to={devicePath(device.id)}>{device.name}</Link></h3>
          <p>{device.profile_name}</p>
        </div>
        <span className={online ? 'device-status device-status-online' : 'device-status'}>
          {online ? 'En ligne' : 'Hors ligne'}
        </span>
      </header>
      {device.measures.length > 0 ? (
        <dl className="latest-measures">
          {measures.slice(0, shownMeasures).map((measure) => (
            <MeasureTile key={measure.key} measure={measure} />
          ))}
        </dl>
      ) : <p className="field-hint">Aucune mesure reçue.</p>}
      {hasNoValidMeasure(device) && <p className="device-warning">Message reçu, aucune mesure valide</p>}
      <p className="field-hint">
        {hiddenCount > 0 && `${hiddenCount} ${hiddenCount > 1 ? 'autres mesures' : 'autre mesure'}. `}
        {device.last_seen ? `Dernier message : ${dateTimeFormat.format(new Date(device.last_seen))}` : 'Jamais connecté'}
      </p>
    </li>
  );
}

function DevicesMap({ devices }: { devices: OverviewDevice[] }) {
  const points = useMemo(() => devices.flatMap(({ id, name, status, profile_name, position }) => position
    ? [{ id, name, online: status === 'online', detail: profile_name, latitude: position.latitude, longitude: position.longitude }]
    : []), [devices]);
  return (
    <section aria-labelledby="overview-map">
      <h2 id="overview-map">Carte des équipements</h2>
      <Suspense fallback={<p role="status">Chargement de la carte…</p>}>
        <DeviceMap points={points} label="Carte des équipements" />
      </Suspense>
      {points.length === 0 && (
        <p className="field-hint">
          Aucun équipement n’a de position. <Link className="return-link" to="/admin/equipements">Placer un équipement</Link>
        </p>
      )}
    </section>
  );
}

function OverviewContent({ overview }: { overview: Overview }) {
  const { devices, active_alarms: alarms, active_alarm_count: alarmCount } = overview;
  const online = devices.filter(({ status }) => status === 'online').length;
  const offline = devices.length - online;
  const summary = alarmCount > 0
    ? `${alarmCount} ${alarmCount > 1 ? 'alarmes actives' : 'alarme active'} à vérifier`
    : offline > 0
      ? `Aucune alarme, ${offline} ${offline > 1 ? 'équipements hors ligne' : 'équipement hors ligne'}`
      : 'Tout fonctionne normalement';

  return (
    <>
      <section className={`overview-hero ${alarmCount > 0 ? 'overview-hero-alert' : ''}`} aria-label="État général">
        <div>
          <h1>Vue d’ensemble</h1>
          <p className="overview-state"><Icon name={alarmCount > 0 ? 'alarm' : 'check'} />{summary}</p>
          <p>Actualisé toutes les 5 secondes.</p>
        </div>
        <NetworkIllustration />
      </section>

      <ul className="stat-grid" aria-label="Indicateurs">
        <StatTile icon="device" label="Équipements en ligne" value={`${online} / ${devices.length}`}
          detail="Voir la liste" to="/admin/equipements?statut=online" tone="tone-green" />
        <StatTile icon="signal" label="Équipements hors ligne" value={String(offline)}
          detail={offline > 0 ? 'À vérifier' : 'Aucun'} to="/admin/equipements?statut=offline" tone="tone-amber" />
        <StatTile icon="alarm" label="Alarmes actives" value={String(alarmCount)}
          detail={alarmCount > 0 ? 'À vérifier' : 'Tout est normal'} to="/admin/alarmes?actives=1" tone={alarmCount > 0 ? 'tone-red' : 'tone-blue'} />
        <StatTile icon="dashboard" label="Mesures reçues" value={overview.measures_last_24h.toLocaleString('fr-FR')}
          detail="Dernières 24 heures" to="/admin/tableaux-de-bord" tone="tone-violet" />
      </ul>

      <div className="overview-layout">
        <DevicesMap devices={devices} />
        <section aria-labelledby="overview-alarms">
          <h2 id="overview-alarms">Alarmes actives</h2>
          <div className="status-panel">
            {alarms.length === 0 ? (
              <p className="all-clear"><span className="card-icon tone-green"><Icon name="check" /></span>Aucune alarme active</p>
            ) : (
              <ul className="alarm-list">
                {alarms.map((alarm) => (
                  <li key={alarm.id}>
                    <Link className="alarm-item" to={devicePath(alarm.device_id)}>
                      <strong>{alarm.device_name}</strong>
                      <span>{alarm.data_key} {alarm.operator} {alarm.threshold} (valeur : {alarm.value})</span>
                      <time dateTime={alarm.created_at}>Depuis le {dateTimeFormat.format(new Date(alarm.created_at))}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {alarmCount > alarms.length && <p>Et {alarmCount - alarms.length} autres.</p>}
            <Link className="return-link" to="/admin/alarmes">Voir toutes les alarmes</Link>
          </div>
        </section>
      </div>

      <section className="overview-devices" aria-labelledby="overview-devices">
        <h2 id="overview-devices">Dernières mesures</h2>
        {devices.length === 0 ? (
          <div className="status-panel">
            <p>Aucun équipement. <Link className="return-link" to="/admin/equipements">Ajouter un équipement</Link></p>
          </div>
        ) : (
          <ul className="device-grid">
            {devices.map((device) => <DeviceOverview key={device.id} device={device} />)}
          </ul>
        )}
      </section>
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
      {!overview && <header className="page-heading"><h1>Vue d’ensemble</h1></header>}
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
