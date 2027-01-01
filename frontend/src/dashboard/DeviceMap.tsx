import { useEffect, useRef } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export type MapPoint = { id: number; name: string; latitude: number; longitude: number; online: boolean; detail?: string };

const defaultView: L.LatLngTuple = [31.8, -7.1]; // Maroc
const streetZoom = 15;

function popup({ name, online, detail }: MapPoint) {
  // textContent : le nom saisi par l'utilisateur n'est jamais lu comme du HTML.
  const content = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = name;
  const text = document.createElement('div');
  text.textContent = [online ? 'En ligne' : 'Hors ligne', detail].filter(Boolean).join(' · ');
  content.append(title, text);
  return content;
}

export default function DeviceMap({ points, label, onPick }: {
  points: MapPoint[]; label: string; onPick?: (latitude: number, longitude: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const shownIds = useRef('');
  const pick = useRef(onPick);

  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (!container.current) return;
    const created = L.map(container.current, { scrollWheelZoom: false }).setView(defaultView, 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(created);
    created.on('click', ({ latlng }) => {
      const { lat, lng } = latlng.wrap();
      pick.current?.(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
    });
    markers.current = L.layerGroup().addTo(created);
    map.current = created;
    const observer = new ResizeObserver(() => created.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      created.remove();
      map.current = null;
      shownIds.current = '';
    };
  }, []);

  useEffect(() => {
    const current = map.current;
    const layer = markers.current;
    if (!current || !layer) return;
    layer.clearLayers();
    for (const point of points) {
      L.circleMarker([point.latitude, point.longitude], {
        radius: 10, weight: 3, color: '#fff', fillOpacity: 1, fillColor: point.online ? '#16915a' : '#51617f',
      }).bindPopup(popup(point)).bindTooltip(point.name).addTo(layer);
    }

    const positions = points.map(({ latitude, longitude }): L.LatLngTuple => [latitude, longitude]);
    const ids = points.map(({ id }) => id).join();
    if (ids !== shownIds.current && positions.length > 0) {
      current.fitBounds(L.latLngBounds(positions), { padding: [36, 36], maxZoom: streetZoom, animate: false });
    } else if (positions.length === 1 && !current.getBounds().contains(positions[0])) {
      current.panTo(positions[0]); // suit un appareil mobile sorti du cadre
    }
    shownIds.current = ids;
  }, [points]);

  return <div ref={container} className="device-map" role="region" aria-label={label} />;
}
