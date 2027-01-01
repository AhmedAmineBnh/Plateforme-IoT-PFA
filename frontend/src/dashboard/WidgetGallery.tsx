import type { ReactNode } from 'react';
import { Instrument } from './Instruments';
import { Gauge } from './Gauge';
import { widgetTypes, type WidgetType } from './layout';

const blue = '#1d5bd8';
const grey = '#dbe4f3';

function Sketch({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 120 70" aria-hidden="true">{children}</svg>;
}

const previews: Record<WidgetType, ReactNode> = {
  value: <Sketch><text x="60" y="46" textAnchor="middle" fontSize="30" fontWeight="700" fill="#14233f">23,5</text></Sketch>,
  gauge: <Gauge value={62} unit="%" />,
  dial: <Instrument kind="dial" value={62} unit="" />,
  level: <Instrument kind="level" value={62} unit="%" />,
  battery: <Instrument kind="battery" value={82} unit="%" />,
  signal: <Instrument kind="signal" value={-62} unit="dBm" />,
  line: <Sketch><path d="M8 62h104" stroke={grey} strokeWidth="2" /><path d="m8 50 18-12 18 7 20-25 18 12 30-22" fill="none" stroke={blue} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /></Sketch>,
  bar: <Sketch>{[28, 44, 34, 56, 40, 50].map((height, index) => <rect key={index} x={10 + index * 18} y={64 - height} width="11" height={height} rx="3" fill={blue} />)}</Sketch>,
  history: <Sketch>{[8, 24, 40, 56].map((y) => <g key={y}><rect x="10" y={y} width="58" height="7" rx="3" fill={grey} /><rect x="84" y={y} width="26" height="7" rx="3" fill={blue} /></g>)}</Sketch>,
  switch: <Sketch><rect x="30" y="18" width="60" height="34" rx="17" fill="#16915a" /><circle cx="73" cy="35" r="13" fill="#fff" /></Sketch>,
  slider: <Sketch><rect x="10" y="32" width="100" height="7" rx="3.5" fill={grey} /><rect x="10" y="32" width="62" height="7" rx="3.5" fill={blue} /><circle cx="72" cy="35.5" r="11" fill="#fff" stroke={blue} strokeWidth="4" /></Sketch>,
  alarms: <Sketch>{[10, 38].map((y, index) => <g key={y}><rect x="8" y={y} width="104" height="22" rx="6" fill={index ? '#eef2f9' : '#fdeaea'} /><circle cx="21" cy={y + 11} r="5" fill={index ? '#8c9ab3' : '#c92222'} /><rect x="34" y={y + 8} width="62" height="6" rx="3" fill={index ? '#c5d0e2' : '#eba5a5'} /></g>)}</Sketch>,
  map: <Sketch><rect x="4" y="4" width="112" height="62" rx="8" fill="#dff0e3" /><path d="M4 48c30-16 44 10 112-18M38 4l14 62M88 4 76 66" fill="none" stroke="#fff" strokeWidth="5" /><path d="M62 14a12 12 0 0 1 12 12c0 9-12 21-12 21S50 35 50 26a12 12 0 0 1 12-12z" fill="#c92222" /><circle cx="62" cy="26" r="4.5" fill="#fff" /></Sketch>,
};

const groups: { title: string; types: WidgetType[] }[] = [
  { title: 'Mesures', types: ['value', 'line', 'bar', 'history'] },
  { title: 'Jauges et indicateurs', types: ['gauge', 'dial', 'level', 'battery', 'signal'] },
  { title: 'Carte, alarmes et commandes', types: ['map', 'alarms', 'switch', 'slider'] },
];

export function WidgetGallery({ disabled, onAdd }: { disabled: boolean; onAdd: (type: WidgetType) => void }) {
  return (
    <section className="status-panel widget-gallery" aria-label="Bibliothèque de widgets">
      {groups.map(({ title, types }) => (
        <div key={title}>
          <h2>{title}</h2>
          <ul>
            {types.map((type) => (
              <li key={type}>
                <button type="button" disabled={disabled} onClick={() => onAdd(type)}
                  aria-label={`Ajouter le widget ${widgetTypes[type].label}`}>
                  <span className="widget-thumbnail" aria-hidden="true">{previews[type]}</span>
                  <strong>{widgetTypes[type].label}</strong>
                  <span>{widgetTypes[type].description}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
