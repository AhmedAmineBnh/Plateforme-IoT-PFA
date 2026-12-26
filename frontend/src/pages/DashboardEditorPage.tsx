import { useEffect, useRef, useState } from 'react';
import { GridLayout, getFirstCollision, noCompactor, useContainerWidth, type Layout } from 'react-grid-layout';
import { MAX_GRID_ROWS } from 'react-grid-layout/core';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { listDevices } from '../api/devices';
import { listProfiles } from '../api/profiles';
import {
  ActuatorCommandControls, getActuatorOptions, type ActuatorOption, type ActuatorSelection,
} from '../components/ActuatorCommandControls';
import {
  createWidget, gridColumns, gridItem, gridSize, widgetTypes, type Geometry, type GridSize, type WidgetDraft, type WidgetType,
} from '../dashboard/layout';
import { WidgetGeometryForm } from '../dashboard/WidgetGeometryForm';

type ActuatorCatalog = { status: 'loading' | 'error' } | { status: 'ready'; actuators: ActuatorOption[] };

const widgetCompactor = { ...noCompactor, preventCollision: true };
const dashboardDrag = { handle: '.dashboard-drag-handle', allowMobileScroll: true };

function DashboardWidgetCard({ widget, catalog, onRetry, onConfigure, onRemove, onBind }: {
  widget: WidgetDraft;
  catalog: ActuatorCatalog;
  onRetry: () => void;
  onConfigure: (trigger: HTMLButtonElement) => void;
  onRemove: () => void;
  onBind: (selection: ActuatorSelection) => void;
}) {
  const [sending, setSending] = useState(false);
  const { label } = widgetTypes[widget.type];

  return (
    <article className="dashboard-widget" aria-label={`Widget ${label}`}>
      <div className="dashboard-drag-handle" title="Déplacer le widget">
        <span className="dashboard-grip" aria-hidden="true">⠿</span>
        <h2>{label}</h2>
      </div>
      <div className="dashboard-widget-content">
        {widget.type === 'switch' ? (
          <>
            {catalog.status === 'loading' && <p role="status">Chargement des actionneurs…</p>}
            {catalog.status === 'error' && (
              <>
                <p className="devices-error" role="alert">Impossible de charger les actionneurs.</p>
                <button type="button" className="devices-secondary" onClick={onRetry}>Réessayer</button>
              </>
            )}
            {catalog.status === 'ready' && (
              <ActuatorCommandControls actuators={catalog.actuators} selection={widget} onSelectionChange={onBind} onSendingChange={setSending} />
            )}
          </>
        ) : (
          <p>{widget.type === 'line' ? 'Aucune série liée.' : 'Aucune mesure liée.'}</p>
        )}
      </div>
      <div className="dashboard-widget-actions">
        <button type="button" className="devices-secondary" onClick={(event) => onConfigure(event.currentTarget)}>Position et taille</button>
        <button type="button" className="devices-danger" disabled={sending} onClick={onRemove}>Supprimer</button>
      </div>
    </article>
  );
}

export function DashboardEditorPage() {
  const [widgets, setWidgets] = useState<WidgetDraft[]>([]);
  const [widgetType, setWidgetType] = useState<WidgetType>('switch');
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [interactionSize, setInteractionSize] = useState<GridSize | null>(null);
  const [catalog, setCatalog] = useState<ActuatorCatalog>({ status: 'loading' });
  const [catalogRequest, setCatalogRequest] = useState(0);
  const nextWidgetId = useRef(1);
  const geometryTrigger = useRef<HTMLButtonElement | null>(null);
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const size = interactionSize ?? gridSize(width);
  const columns = gridColumns[size];
  const layout = widgets.map((widget) => gridItem(widget, size));
  const selectedWidget = widgets.find(({ id }) => id === selectedWidgetId);
  const selectedItem = selectedWidget && gridItem(selectedWidget, size);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listDevices(controller.signal), listProfiles(controller.signal)])
      .then(([devices, profiles]) => {
        if (!controller.signal.aborted) setCatalog({ status: 'ready', actuators: getActuatorOptions(devices, profiles) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalog({ status: 'error' });
      });
    return () => controller.abort();
  }, [catalogRequest]);

  function retryCatalog() {
    setCatalog({ status: 'loading' });
    setCatalogRequest((request) => request + 1);
  }

  function addWidget() {
    const id = `widget-${nextWidgetId.current++}`;
    setWidgets((current) => [...current, createWidget(id, widgetType, current)]);
  }

  function removeWidget(id: string) {
    setWidgets((current) => current.filter((widget) => widget.id !== id));
    setSelectedWidgetId((selected) => selected === id ? null : selected);
  }

  function updateLayout(next: Layout) {
    const changedItems = new Map(next.map((item) => [item.i, item]));
    setWidgets((current) => current.map((widget) => {
      const position = changedItems.get(widget.id);
      if (!position) return widget;

      const { x, y, w, h } = position;
      const previous = widget.layout[size];
      if (previous.x === x && previous.y === y && previous.w === w && previous.h === h) return widget;
      return { ...widget, layout: { ...widget.layout, [size]: { x, y, w, h } } };
    }));
  }

  function finishInteraction(next: Layout) {
    updateLayout(next);
    setInteractionSize(null);
  }

  function applyGeometry(geometry: Geometry) {
    if (!selectedItem) return 'Ce widget est introuvable.';
    if (!Object.values(geometry).every(Number.isSafeInteger) || geometry.x < 0 || geometry.y < 0 ||
      geometry.w < (selectedItem.minW ?? 1) || geometry.h < (selectedItem.minH ?? 1) ||
      geometry.x + geometry.w > columns || geometry.y + geometry.h > MAX_GRID_ROWS) {
      return 'La position et la taille doivent rester dans les limites de la grille.';
    }

    const next = { ...selectedItem, ...geometry };
    if (getFirstCollision(layout, next)) return 'Cette zone est déjà occupée par un autre widget.';

    updateLayout([next]);
    closeGeometry();
    return null;
  }

  function closeGeometry() {
    setSelectedWidgetId(null);
    geometryTrigger.current?.focus();
  }

  return (
    <>
      <header className="page-heading dashboard-heading">
        <div>
          <h1>Tableaux de bord</h1>
          <p>Composez votre page en déplaçant et en redimensionnant les widgets.</p>
        </div>
        <div className="dashboard-add">
          <label className="device-field">
            Type de widget
            <select value={widgetType} onChange={(event) => setWidgetType(event.target.value as WidgetType)}>
              {Object.entries(widgetTypes).map(([type, { label }]) => <option key={type} value={type}>{label}</option>)}
            </select>
          </label>
          <button type="button" className="devices-primary" onClick={addWidget}>Ajouter un widget</button>
        </div>
      </header>

      {selectedWidget && selectedItem && (
        <WidgetGeometryForm
          key={`${size}/${selectedItem.i}/${selectedItem.x}/${selectedItem.y}/${selectedItem.w}/${selectedItem.h}`}
          label={widgetTypes[selectedWidget.type].label}
          item={selectedItem}
          columns={columns}
          onApply={applyGeometry}
          onCancel={closeGeometry}
        />
      )}

      <section aria-label="Grille des widgets" className="dashboard-grid-region">
        <div ref={containerRef}>
          {widgets.length === 0 && (
            <div className="status-panel dashboard-empty"><p>Aucun widget dans ce tableau de bord.</p></div>
          )}
          {mounted && width > 0 && widgets.length > 0 && (
            <GridLayout
              width={width}
              gridConfig={{ cols: columns, rowHeight: 31, containerPadding: [0, 0], margin: [12, 12], maxRows: MAX_GRID_ROWS }}
              layout={layout}
              compactor={widgetCompactor}
              dragConfig={dashboardDrag}
              onDragStart={() => setInteractionSize(size)}
              onDragStop={finishInteraction}
              onResizeStart={() => setInteractionSize(size)}
              onResizeStop={finishInteraction}
            >
              {widgets.map((widget) => (
                <div key={widget.id} className="dashboard-grid-item" data-widget-id={widget.id}>
                  <DashboardWidgetCard
                    widget={widget}
                    catalog={catalog}
                    onRetry={retryCatalog}
                    onConfigure={(trigger) => {
                      geometryTrigger.current = trigger;
                      setSelectedWidgetId(widget.id);
                    }}
                    onRemove={() => removeWidget(widget.id)}
                    onBind={(selection) => setWidgets((current) => current.map((item) => (
                      item.id === widget.id ? { ...item, ...selection } : item
                    )))}
                  />
                </div>
              ))}
            </GridLayout>
          )}
        </div>
      </section>
    </>
  );
}
