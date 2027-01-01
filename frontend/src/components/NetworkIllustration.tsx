import { Icon, type IconName } from './Icon';

const nodes: { x: number; y: number; icon: IconName; color: string }[] = [
  { x: 70, y: 70, icon: 'temperature', color: '#ffb086' },
  { x: 330, y: 60, icon: 'humidity', color: '#8fd6ff' },
  { x: 365, y: 210, icon: 'motion', color: '#ffa9cd' },
  { x: 200, y: 300, icon: 'power', color: '#ffe08a' },
  { x: 38, y: 220, icon: 'pressure', color: '#cdbbff' },
];

/** Capteurs reliés à la plateforme : décor, ignoré par les lecteurs d'écran. */
export function NetworkIllustration() {
  return (
    <svg className="network" viewBox="0 0 400 340" aria-hidden="true">
      <circle cx="200" cy="165" r="120" className="network-orbit" />
      <circle cx="200" cy="165" r="78" className="network-orbit" />
      {nodes.map(({ x, y }) => <line key={`${x}-${y}`} x1={x} y1={y} x2="200" y2="165" className="network-link" />)}
      <circle cx="200" cy="165" r="46" fill="#fff" />
      <g color="#1d5bd8"><svg x="174" y="139" width="52" height="52"><Icon name="device" /></svg></g>
      {nodes.map(({ x, y, icon, color }) => (
        <g key={icon} color="#14305f">
          <circle cx={x} cy={y} r="30" fill={color} />
          <svg x={x - 17} y={y - 17} width="34" height="34"><Icon name={icon} /></svg>
        </g>
      ))}
    </svg>
  );
}
