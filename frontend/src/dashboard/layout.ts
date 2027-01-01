import { bottom, getFirstCollision, type LayoutItem } from 'react-grid-layout';
import { MAX_GRID_ROWS } from 'react-grid-layout/core';
import type { DeviceBinding } from '../api/devices';

export const widgetTypes = {
  switch: { label: 'Commande', height: 7, description: 'Allumer ou éteindre' },
  slider: { label: 'Curseur', height: 9, description: 'Régler une valeur' },
  value: { label: 'Valeur', height: 6, description: 'Dernière mesure' },
  gauge: { label: 'Jauge', height: 9, description: 'Mesure sur un arc' },
  dial: { label: 'Cadran', height: 9, description: 'Aiguille analogique' },
  level: { label: 'Réservoir', height: 9, description: 'Niveau de remplissage' },
  battery: { label: 'Batterie', height: 8, description: 'Charge restante' },
  signal: { label: 'Signal', height: 8, description: 'Qualité de réception' },
  line: { label: 'Courbe', height: 8, description: 'Évolution dans le temps' },
  bar: { label: 'Barres', height: 8, description: 'Mesures récentes' },
  history: { label: 'Historique', height: 9, description: 'Tableau des mesures' },
  alarms: { label: 'Alarmes', height: 8, description: 'Alarmes d’un équipement' },
  map: { label: 'Carte', height: 10, description: 'Position d’un équipement' },
};

export const gridColumns = { wide: 12, medium: 6, narrow: 1 };
export const dashboardGridSettings = {
  rowHeight: 31, containerPadding: [0, 0] as const, margin: [12, 12] as const, maxRows: MAX_GRID_ROWS,
};
export type GridSize = keyof typeof gridColumns;
export type WidgetType = keyof typeof widgetTypes;
export type Geometry = Pick<LayoutItem, 'x' | 'y' | 'w' | 'h'>;

export type WidgetDraft = DeviceBinding & {
  id: string;
  type: WidgetType;
  layout: Record<GridSize, Geometry>;
};

export type DashboardDraft = { title: string; widgets: WidgetDraft[] };

export function gridSize(width: number): GridSize {
  if (width >= 800) return 'wide';
  if (width >= 560) return 'medium';
  return 'narrow';
}

export function gridItem(widget: WidgetDraft, size: GridSize): LayoutItem {
  return { i: widget.id, ...widget.layout[size], minW: size === 'wide' ? 4 : size === 'medium' ? 3 : 1, minH: 3 };
}

function firstOpenPosition(id: string, type: WidgetType, widgets: WidgetDraft[], size: GridSize): Geometry {
  const columns = gridColumns[size];
  const w = size === 'narrow' ? 1 : columns / 2;
  const h = widgetTypes[type].height;
  const layout = widgets.map((widget) => gridItem(widget, size));
  const rows = [...new Set([0, ...layout.map((item) => item.y + item.h)])].sort((a, b) => a - b);

  for (const y of rows) {
    for (let x = 0; x <= columns - w; x++) {
      if (!getFirstCollision(layout, { i: id, x, y, w, h })) return { x, y, w, h };
    }
  }

  return { x: 0, y: bottom(layout), w, h };
}

export function createWidget(id: string, type: WidgetType, widgets: WidgetDraft[]): WidgetDraft {
  return {
    id,
    type,
    device_id: null,
    data_key: null,
    layout: {
      wide: firstOpenPosition(id, type, widgets, 'wide'),
      medium: firstOpenPosition(id, type, widgets, 'medium'),
      narrow: firstOpenPosition(id, type, widgets, 'narrow'),
    },
  };
}
