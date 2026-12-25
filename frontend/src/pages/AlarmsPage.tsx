import { useEffect, useState } from 'react';
import { listAlarms, type Alarm } from '../api/alarms';

const REFRESH_MS = 5000;

export function AlarmsPage() {
  const [alarms, setAlarms] = useState<Alarm[] | null>(null);
  const [failed, setFailed] = useState(false);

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
      <header className="page-heading">
        <h1>Alarmes</h1>
        <p>Dépassements des règles de seuil, actualisés toutes les 5 secondes.</p>
      </header>

      {failed && <p className="devices-error" role="alert">Impossible de charger les alarmes.</p>}

      <section className="status-panel devices-list" aria-label="Alarmes">
        {alarms === null && !failed && <p role="status">Chargement des alarmes…</p>}
        {alarms?.length === 0 && <p>Aucune alarme pour le moment.</p>}
        {alarms && alarms.length > 0 && (
          <div className="devices-table-scroll" tabIndex={0}>
            <table className="devices-table">
              <thead>
                <tr>
                  <th scope="col">Équipement</th>
                  <th scope="col">Règle</th>
                  <th scope="col">Valeur</th>
                  <th scope="col">Date</th>
                </tr>
              </thead>
              <tbody>
                {alarms.map((alarm) => (
                  <tr key={alarm.id}>
                    <th scope="row">{alarm.device_name}</th>
                    <td>{alarm.data_key} {alarm.operator} {alarm.threshold}</td>
                    <td>{alarm.value}</td>
                    <td>{new Date(alarm.created_at).toLocaleString('fr-FR')}</td>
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