import { useEffect, useState } from 'react';
import { readDevice, type Device } from '../api/devices';
import type { Profile } from '../api/profiles';
import { dateTimeFormat } from '../dashboard/measurementFormat';
import { exampleMessage, rowsFromMapping } from '../profiles/mappingRows';
import { Icon } from './Icon';

type Method = 'mqtt' | 'http' | 'esp32';
const methods: { id: Method; label: string }[] = [
  { id: 'mqtt', label: 'MQTT' }, { id: 'http', label: 'HTTP' }, { id: 'esp32', label: 'ESP32 / ESP8266' },
];
const contentTypes = { json: 'application/json', auto: 'application/json', xml: 'application/xml', csv: 'text/csv' };
const mqttPort = String(import.meta.env.VITE_MQTT_PORT || 1883);
const httpPort = '8000';
const checkMs = 3_000;

function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="connect-code">
      <div>
        <span>{label}</span>
        <button type="button" className="devices-secondary" onClick={() => {
          navigator.clipboard.writeText(code).then(() => setCopied(true)).catch(() => setCopied(false));
        }}>{copied ? 'Copié' : 'Copier'}</button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

function arduinoCode(url: string, contentType: string, message: string) {
  return `#include <Arduino.h>
#ifdef ESP32
  #include <WiFi.h>
  #include <HTTPClient.h>
#else
  #include <ESP8266WiFi.h>
  #include <ESP8266HTTPClient.h>
#endif

void setup() {
  WiFi.begin("NOM_DU_WIFI", "MOT_DE_PASSE");
  while (WiFi.status() != WL_CONNECTED) delay(500);
}

void loop() {
  WiFiClient client;
  HTTPClient http;
  http.begin(client, "${url}");
  http.addHeader("Content-Type", "${contentType}");
  // Remplacez les valeurs par celles de votre capteur.
  http.POST(R"(${message})");
  http.end();
  delay(10000);
}`;
}

export function DeviceConnect({ device, profile, onClose }: {
  device: Device; profile: Profile | undefined; onClose: () => void;
}) {
  const [method, setMethod] = useState<Method>('mqtt');
  const [host, setHost] = useState('localhost');
  const [lastSeen, setLastSeen] = useState(device.last_seen);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function check() {
      // Une lecture manquée n'est pas grave : la suivante arrive dans 3 secondes.
      const current = await readDevice(device.id, controller.signal).catch(() => null);
      if (controller.signal.aborted) return;
      if (current) setLastSeen(current.last_seen);
      timer = window.setTimeout(() => void check(), checkMs);
    }
    void check();
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [device.id]);

  const format = profile?.data_format ?? 'json';
  const keys = profile?.data_keys.length ? profile.data_keys : ['temperature'];
  const plainMapping = Object.fromEntries(keys.map((key) => [key, { path: key }]));
  const hasMapping = Object.keys(profile?.mapping ?? {}).length > 0;
  const message = exampleMessage(rowsFromMapping(hasMapping && profile ? profile.mapping : plainMapping), format);
  const perValue = device.topic?.endsWith('/#');
  const topic = device.topic?.replace(/#$/, 'temperature') ?? `devices/${device.token}/telemetry`;
  const address = host.trim() || 'localhost';
  const url = `http://${address}:${httpPort}/api/v1/${device.token}/telemetry`;
  const received = lastSeen !== null && lastSeen !== device.last_seen;

  return (
    <section className="status-panel connect-panel" aria-labelledby="connect-title">
      <header>
        <h2 id="connect-title">Connecter {device.name}</h2>
        <button type="button" className="devices-secondary" onClick={onClose}>Fermer</button>
      </header>

      <p className={received ? 'connect-status connect-status-ok' : 'connect-status'} role="status">
        <Icon name={received ? 'check' : 'signal'} />
        {received
          ? `Message reçu le ${dateTimeFormat.format(new Date(lastSeen))}. L’appareil est connecté.`
          : 'En attente d’un nouveau message…'}
      </p>

      <label className="device-field">
        Adresse de ce PC
        <input value={host} onChange={(event) => setHost(event.target.value)} />
        <span className="field-hint">
          Un appareil du réseau a besoin de l’adresse IP du PC (commande ipconfig) et de LAN_BIND=0.0.0.0 dans le fichier .env.
        </span>
      </label>

      <div className="connect-methods" role="group" aria-label="Méthode de connexion">
        {methods.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={method === id} onClick={() => setMethod(id)}>{label}</button>
        ))}
      </div>

      {method === 'mqtt' && (
        <>
          <dl className="connect-settings">
            <div><dt>Serveur</dt><dd>{address}</dd></div>
            <div><dt>Port</dt><dd>{mqttPort}</dd></div>
          </dl>
          <CodeBlock label="Topic" code={topic} />
          <CodeBlock label="Exemple de message" code={perValue ? '23.5' : message} />
        </>
      )}
      {method === 'http' && (
        <>
          <CodeBlock label="Adresse (POST)" code={url} />
          <CodeBlock label="Exemple de message" code={message} />
        </>
      )}
      {method === 'esp32' && <CodeBlock label="Code Arduino" code={arduinoCode(url, contentTypes[format], message)} />}
    </section>
  );
}
