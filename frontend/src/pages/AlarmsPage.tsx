import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AlarmStatus } from '../components/AlarmStatus';
import { listAlarms, type Alarm } from '../api/alarms';

const REFRESH_MS = 5000;

export function AlarmsPage() {
  const [alarms, setAlarms] = useState<Alarm[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [params, setParams] = useSearchParams();
  const activeOnly = params.has('actives');
  const active = alarms?.filter(({ resolved_at }) => resolved_at === null) ?? [];
  const visible = activeOnly ? active : alarms ?? [];

  useEffect(() => {
    const controller = new AbortController();

    function load() {
      listAlarms(controller.signal)
        .then((result) => {
          setAlarms(result);
          setFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    }

    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, []);

  return (
    <>
      <header className="page-heading devices-heading">
        <div>
          <h1>Alarmes</h1>
          <p>Les 100 dernières alarmes, actualisées toutes les 5 secondes.</p>
        </div>
        <label className="check-field">
          <input type="checkbox" checked={activeOnly} 
            onChange={(event) => setParams(event.target.checked ? { actives: '1' } : {}, { replace: true })} />
          Alarmes actives seulement ({active.length})
        </label>
      </header>

      {failed && <p className="devices-error" role="alert">Impossible de charger les alarmes.</p>}

      <section className="status-panel devices-list" aria-label="Alarmes">
        {alarms === null && !failed && <p role="status">Chargement des alarmes…</p>}
        {alarms && visible.length === 0 && <p>{activeOnly ? 'Aucune alarme active.' : 'Aucune alarme pour le moment.'}</p>}
        {visible.length > 0 && (
          <div className="devices-table-scroll" tabIndex={0}>
            <table className="devices-table">
              <thead>
                <tr>
                  <th scope="col">État</th>
                  <th scope="col">Équipement</th>
                  <th scope="col">Règle</th>
                  <th scope="col">Valeur</th>
                  <th scope="col">Début</th>
                  <th scope="col">Fin</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((alarm) => (
                  <tr key={alarm.id}>
                    <td><AlarmStatus alarm={alarm} /></td>
                    <th scope="row">
                      <Link className="return-link" to={`/admin/equipements?equipement=${alarm.device_id}`}>{alarm.device_name}</Link>
                    </th>
                    <td>{alarm.data_key} {alarm.operator} {alarm.threshold}</td>
                    <td>{alarm.value}</td>
                    <td>{new Date(alarm.created_at).toLocaleString('fr-FR')}</td>
                    <td>{alarm.resolved_at ? new Date(alarm.resolved_at).toLocaleString('fr-FR') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}