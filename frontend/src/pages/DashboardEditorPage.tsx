import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { GridLayout, getFirstCollision, noCompactor, useContainerWidth, type Layout } from 'react-grid-layout';
import { MAX_GRID_ROWS } from 'react-grid-layout/core';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { listDevices, type DeviceBinding } from '../api/devices';
import { readOverview } from '../api/overview';
import { listProfiles } from '../api/profiles';
import {
  ActuatorCommandControls, getActuatorOptions, type ActuatorOption, type CommandControl,
} from '../components/ActuatorCommandControls';
import {
  dashboardGridSettings, gridColumns, gridItem, gridSize, widgetTypes,
  type Geometry, type GridSize, type WidgetDraft,
} from '../dashboard/layout';
import { AlarmList } from '../dashboard/AlarmList';
import { DeviceWidget, PositionMap } from '../dashboard/DeviceWidget';
import { getMeasurementSources, type MeasurementSource } from '../dashboard/measurementSources';
import { MeasurementWidget } from '../dashboard/MeasurementWidget';
import { PageAssignmentsPanel } from '../dashboard/PageAssignmentsPanel';
import { useDashboardPages } from '../dashboard/useDashboardPages';
import { WidgetGallery } from '../dashboard/WidgetGallery';
import { WidgetGeometryForm } from '../dashboard/WidgetGeometryForm';

type DeviceCatalog = { status: 'loading' | 'error' } | {
  status: 'ready'; actuators: Record<CommandControl, ActuatorOption[]>; measurements: MeasurementSource[];
};

const widgetCompactor = { ...noCompactor, preventCollision: true };
const dashboardDrag = { handle: '.dashboard-drag-handle', allowMobileScroll: true };

function DashboardWidgetCard({ widget, catalog, disabled, onRetry, onConfigure, onRemove, onBind }: {
  widget: WidgetDraft;
  catalog: DeviceCatalog;
  disabled: boolean;
  onRetry: () => void;
  onConfigure: (trigger: HTMLButtonElement) => void;
  onRemove: () => void;
  onBind: (selection: DeviceBinding) => void;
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
        {catalog.status === 'loading' && <p role="status">Chargement des équipements…</p>}
        {catalog.status === 'error' && (
          <>
            <p className="devices-error" role="alert">Impossible de charger les équipements.</p>
            <button type="button" className="devices-secondary" onClick={onRetry}>Réessayer</button>
          </>
        )}
        {catalog.status === 'ready' && (widget.type === 'switch' || widget.type === 'slider' ? (
          <ActuatorCommandControls control={widget.type} actuators={catalog.actuators[widget.type]} selection={widget} disabled={disabled}
            onSelectionChange={onBind} onSendingChange={setSending} />
        ) : widget.type === 'alarms' || widget.type === 'map' ? (
          <DeviceWidget sources={catalog.measurements} selection={widget} disabled={disabled} onSelectionChange={onBind}>
            {(deviceId) => widget.type === 'map'
              ? <PositionMap key={deviceId} deviceId={deviceId} />
              : <AlarmList deviceId={deviceId} />}
          </DeviceWidget>
        ) : (
          <MeasurementWidget kind={widget.type} sources={catalog.measurements} selection={widget} disabled={disabled}
            onSelectionChange={onBind} />
        ))}
      </div>
      <div className="dashboard-widget-actions">
        <button type="button" className="devices-secondary" disabled={disabled}
          onClick={(event) => onConfigure(event.currentTarget)}>Position et taille</button>
        <button type="button" className="devices-danger" disabled={disabled || sending} onClick={onRemove}>Supprimer</button>
      </div>
    </article>
  );
}

export function DashboardEditorPage() {
  const {
    draft, pageId, pageList, operation, dirty, notice,
    updateDraft, updateWidgets, addWidget, retryPages, startNew, openPage, confirmDiscard, saveDraft,
  } = useDashboardPages();
  const { widgets } = draft;
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [interactionSize, setInteractionSize] = useState<GridSize | null>(null);
  const editor = useRef<HTMLElement>(null);
  const [sharedPageId, setSharedPageId] = useState<number | null>(null);
  const sharedPage = pageList.pages.find(({ id }) => id === sharedPageId);
  const [assignmentsSaving, setAssignmentsSaving] = useState(false);
  const [catalog, setCatalog] = useState<DeviceCatalog>({ status: 'loading' });
  const [catalogRequest, setCatalogRequest] = useState(0);
  const geometryTrigger = useRef<HTMLButtonElement | null>(null);
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const size = interactionSize ?? gridSize(width);
  const columns = gridColumns[size];
  const layout = widgets.map((widget) => gridItem(widget, size));
  const selectedWidget = widgets.find(({ id }) => id === selectedWidgetId);
  const selectedItem = selectedWidget && gridItem(selectedWidget, size);
  const busy = operation !== null;
  const pageActionsLocked = busy || assignmentsSaving || interactionSize !== null || selectedItem !== undefined;
  const canSave = !pageActionsLocked && pageList.status !== 'loading' && dirty && Boolean(draft.title.trim());

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([listDevices(controller.signal), listProfiles(controller.signal), readOverview(controller.signal)])
      .then(([devices, profiles, overview]) => {
        if (controller.signal.aborted) return;
        setCatalog({
          status: 'ready',
          actuators: {
            switch: getActuatorOptions(devices, profiles, 'switch'),
            slider: getActuatorOptions(devices, profiles, 'slider'),
          },
          measurements: getMeasurementSources(devices, profiles, overview.devices),
        });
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

  function removeWidget(id: string) {
    updateWidgets((current) => current.filter((widget) => widget.id !== id));
    setSelectedWidgetId((selected) => selected === id ? null : selected);
  }

  function updateLayout(next: Layout) {
    const changedItems = new Map(next.map((item) => [item.i, item]));
    updateWidgets((current) => current.map((widget) => {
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
        <button type="button" className={galleryOpen ? 'devices-secondary' : 'devices-primary'} disabled={busy}
          aria-expanded={galleryOpen} onClick={() => setGalleryOpen((open) => !open)}>
          {galleryOpen ? 'Fermer la bibliothèque' : 'Ajouter un widget'}
        </button>
      </header>

      {galleryOpen && (
        <WidgetGallery disabled={busy} onAdd={(type) => {
          addWidget(type);
          setGalleryOpen(false);
        }} />
      )}

      <section className="status-panel dashboard-persistence" aria-labelledby="saved-dashboards">
        <div className="dashboard-list-heading">
          <h2 id="saved-dashboards">Tableaux de bord enregistrés</h2>
          <button type="button" className="devices-secondary" disabled={pageActionsLocked || (pageId === null && !dirty)}
            onClick={startNew}>Nouveau</button>
        </div>
        {pageList.status === 'loading' && <p role="status">Chargement des tableaux de bord…</p>}
        {pageList.status === 'error' && (
          <div className="devices-actions">
            <p className="devices-error" role="alert">Impossible de charger la liste des tableaux de bord.</p>
            <button type="button" className="devices-secondary" disabled={busy} onClick={retryPages}>Réessayer</button>
          </div>
        )}
        {pageList.status === 'ready' && pageList.pages.length === 0 && <p>Aucun tableau de bord enregistré.</p>}
        {pageList.pages.length > 0 && (
          <ul className="dashboard-list">
            {pageList.pages.map(({ id, title }) => (
              <li key={id}>
                <strong>{title}</strong>
                {id === pageId && <span className="device-status device-status-online">Ouvert</span>}
                <div className="devices-actions">
                  <button type="button" className="devices-primary" aria-label={`Modifier ${title}`}
                    disabled={pageActionsLocked || id === pageId}
                    onClick={() => void openPage(id).then(() => editor.current?.scrollIntoView({ block: 'start' }))}>Modifier</button>
                  <button type="button" className="devices-secondary" aria-label={`Partager ${title}`}
                    aria-pressed={id === sharedPageId} disabled={pageActionsLocked}
                    onClick={() => setSharedPageId(id === sharedPageId ? null : id)}>Partager</button>
                  <Link className="devices-secondary" aria-label={`Aperçu de ${title}`} to={`/app/${id}`} state={{ preview: true }}
                    onClick={(event) => {
                      if (pageActionsLocked || !confirmDiscard()) event.preventDefault();
                    }}>Aperçu</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {sharedPage && (
        <PageAssignmentsPanel key={sharedPage.id} pageId={sharedPage.id} title={sharedPage.title} disabled={busy}
          onSavingChange={setAssignmentsSaving} onClose={() => setSharedPageId(null)} />
      )}

      <section ref={editor} className="status-panel dashboard-persistence" aria-labelledby="dashboard-editor">
        <h2 id="dashboard-editor">{pageId === null ? 'Nouveau tableau de bord' : 'Modifier le tableau de bord'}</h2>
        <form className="dashboard-page-actions" onSubmit={(event) => {
          event.preventDefault();
          if (canSave) void saveDraft();
        }}>
          <label className="device-field dashboard-page-field">
            Nom du tableau de bord
            <input value={draft.title} disabled={busy} required onChange={(event) => {
              const title = Array.from(event.currentTarget.value).slice(0, 150).join('');
              updateDraft((current) => ({ ...current, title }));
            }} />
          </label>
          <button type="submit" className="devices-primary" disabled={!canSave}>
            {operation === 'saving' ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </form>

        {notice && <p className={notice.kind === 'error' ? 'devices-error' : 'dashboard-saved'}
          role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.message}</p>}
        {dirty && !busy && <p>Modifications non enregistrées.</p>}
      </section>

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
              gridConfig={{ ...dashboardGridSettings, cols: columns }}
              layout={layout}
              compactor={widgetCompactor}
              dragConfig={{ ...dashboardDrag, enabled: !busy }}
              resizeConfig={{ enabled: !busy }}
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
                    disabled={busy}
                    onRetry={retryCatalog}
                    onConfigure={(trigger) => {
                      geometryTrigger.current = trigger;
                      setSelectedWidgetId(widget.id);
                    }}
                    onRemove={() => removeWidget(widget.id)}
                    onBind={(selection) => updateWidgets((current) => current.map((item) => (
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
