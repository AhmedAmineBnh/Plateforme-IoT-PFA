import { useEffect, useState } from 'react';
import { listDiscoveredTopics, type DiscoveredTopic } from '../api/devices';
import { dateTimeFormat, formatMeasurement } from '../dashboard/measurementFormat';
import { Icon } from './Icon';

const refreshMs = 5_000;
const shownMeasures = 4;

export function DiscoveredDevices({ disabled, onAdd }: { disabled: boolean; onAdd: (topic: string) => void }) {
  const [topics, setTopics] = useState<DiscoveredTopic[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function load() {
      // La découverte est une aide : en cas d'échec, la page reste utilisable.
      const found = await listDiscoveredTopics(controller.signal).catch(() => null);
      if (controller.signal.aborted) return;
      if (found) setTopics(found);
      timer = window.setTimeout(() => void load(), refreshMs);
    }
    void load();
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  if (topics.length === 0) return null;
  return (
    <section className="status-panel discovered" aria-labelledby="discovered-title">
      <h2 id="discovered-title">Appareils détectés</h2>
      <p>Ils envoient des messages MQTT mais ne sont pas encore enregistrés.</p>
      <ul>
        {topics.map(({ topic, message, measures, seen_at }) => {
          const values = Object.entries(measures);
          return (
            <li key={topic}>
              <span className="card-icon"><Icon name="signal" /></span>
              <div>
                <strong>{topic}</strong>
                <p>{values.length > 0
                  ? values.slice(0, shownMeasures).map(([key, value]) => `${key} : ${formatMeasurement(value, '')}`).join(' · ')
                  : message}</p>
                <time dateTime={seen_at}>{dateTimeFormat.format(new Date(seen_at))}</time>
              </div>
              <button type="button" className="devices-primary" disabled={disabled} onClick={() => onAdd(topic)}>Ajouter</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
