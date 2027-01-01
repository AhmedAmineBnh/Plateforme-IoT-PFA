import type { IconName } from '../components/Icon';

type MeasureInfo = { label: string; icon: IconName; tone: string };

const known: [names: string[], info: MeasureInfo][] = [
  [['temperature', 'température', 'temp'], { label: 'Température', icon: 'temperature', tone: 'tone-orange' }],
  [['humidity', 'humidité', 'humidite'], { label: 'Humidité', icon: 'humidity', tone: 'tone-sky' }],
  [['pressure', 'pression'], { label: 'Pression', icon: 'pressure', tone: 'tone-violet' }],
  [['distance'], { label: 'Distance', icon: 'distance', tone: 'tone-teal' }],
  [['motion', 'mouvement'], { label: 'Mouvement', icon: 'motion', tone: 'tone-pink' }],
  [['gas', 'gaz'], { label: 'Gaz', icon: 'gas', tone: 'tone-amber' }],
  [['power'], { label: 'Alimentation', icon: 'power', tone: 'tone-amber' }],
  [['speed', 'vitesse'], { label: 'Vitesse', icon: 'pressure', tone: 'tone-teal' }],
  [['battery', 'batterie', 'bat'], { label: 'Batterie', icon: 'battery', tone: 'tone-green' }],
  [['rssi', 'signal', 'linkquality'], { label: 'Signal', icon: 'signal', tone: 'tone-teal' }],
  [['level', 'niveau'], { label: 'Niveau', icon: 'humidity', tone: 'tone-blue' }],
  [['latitude', 'lat'], { label: 'Latitude', icon: 'map', tone: 'tone-violet' }],
  [['longitude', 'lon', 'lng', 'long'], { label: 'Longitude', icon: 'map', tone: 'tone-violet' }],
];

/** Libellé, icône et couleur d'une mesure courante ; sinon la clé telle quelle. */
export function measureInfo(key: string): MeasureInfo {
  const name = key.toLowerCase().split('.').at(-1) ?? ''; // « AM2301.Temperature » est une température
  return known.find(([names]) => names.includes(name))?.[1] ?? { label: key, icon: 'rule', tone: 'tone-blue' };
}
