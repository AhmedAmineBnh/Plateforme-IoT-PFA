import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { GridLayout, noCompactor, useContainerWidth } from 'react-grid-layout';
import { ApiError } from '../api/client';
import { listAssignedPages, loadAssignedPage, type PageSummary, type PageWidget, type SavedPage } from '../api/pages';
import { Icon } from '../components/Icon';
import { CommandWidget } from '../components/CommandWidget';
import { SliderWidget } from '../components/SliderWidget';
import { AlarmList } from '../dashboard/AlarmList';
import { PositionMap } from '../dashboard/DeviceWidget';
import { dashboardGridSettings, gridColumns, gridItem, gridSize, widgetTypes } from '../dashboard/layout';
import { measureInfo } from '../dashboard/measureInfo';
import { MeasurementPreview } from '../dashboard/MeasurementWidget';

type PageList = { status: 'loading' | 'error' } | { status: 'ready'; pages: PageSummary[] };
type Dashboard = { status: 'loading' | 'error' | 'unavailable' } | { status: 'ready'; page: SavedPage };

const assignmentCheckMs = 5_000;

export function UserPagesPage({ isAdmin }: { isAdmin: boolean }) {
  const [result, setResult] = useState<PageList>({ status: 'loading' });
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listAssignedPages(controller.signal).then((pages) => {
      if (!controller.signal.aborted) setResult({ status: 'ready', pages });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ status: 'error' });
    });
    return () => controller.abort();
  }, [request]);

  function refresh() {
    setResult({ status: 'loading' });
    setRequest((current) => current + 1);
  }

  return (
    <>
      <header className="page-heading dashboard-heading">
        <div>
          <h1>{isAdmin ? 'Espace utilisateur' : 'Vos pages'}</h1>
          <p>{isAdmin
            ? 'Toutes les pages, telles que les utilisateurs les voient.'
            : 'Les tableaux de bord qui vous sont attribués.'}</p>
        </div>
        <button className="devices-secondary" type="button" disabled={result.status === 'loading'} onClick={refresh}>
          Actualiser
        </button>
      </header>
      {result.status === 'loading' && <p role="status">Chargement de vos pages…</p>}
      {result.status === 'error' && (
        <div className="status-panel user-pages-notice">
          <p className="devices-error" role="alert">Impossible de charger vos pages.</p>
          <button className="devices-secondary" type="button" onClick={refresh}>Réessayer</button>
        </div>
      )}
      {result.status === 'ready' && (result.pages.length > 0 ? (
        <ul className="module-grid" aria-label="Pages disponibles">
          {result.pages.map(({ id, title }) => (
            <li key={id}>
              <Link className="module-card user-page-card" to={`/app/${id}`}>
                <span className="card-icon"><Icon name="dashboard" /></span>
                <h2>{title}</h2>
                <span className="module-arrow" aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="status-panel">
          {isAdmin
            ? <p>Aucune page pour le moment. <Link className="return-link" to="/admin/tableaux-de-bord">Créer un tableau de bord</Link></p>
            : <p>Aucune page ne vous est attribuée.</p>}
        </div>
      ))}
    </>
  );
}

function WidgetContent({ widget }: { widget: PageWidget }) {
  const { type, device_id: deviceId, data_key: key, source } = widget;
  if (deviceId === null) return <p>Aucune source configurée.</p>;
  if (type === 'alarms') return <AlarmList deviceId={deviceId} />;
  if (type === 'map') return <PositionMap key={deviceId} deviceId={deviceId} />;
  if (key === null) return <p>Aucune source configurée.</p>;
  if (type === 'switch') return <CommandWidget deviceId={deviceId} commandKey={key} transport="polling" />;

  const scale = { unit: source?.unit, min: source?.min, max: source?.max };
  if (type === 'slider') {
    return <SliderWidget key={`${deviceId}/${key}`} deviceId={deviceId} commandKey={key} transport="polling" {...scale} />;
  }
  return <MeasurementPreview kind={type} deviceId={deviceId} dataKey={key} transport="polling" {...scale} />;
}

function ViewerWidget({ widget }: { widget: PageWidget }) {
  const { label } = widgetTypes[widget.type];
  const title = widget.source?.device_name ?? label;
  const info = widget.data_key ? measureInfo(widget.data_key) : null;
  const { icon, tone } = info ?? (widget.type === 'map'
    ? { icon: 'map' as const, tone: 'tone-teal' }
    : { icon: 'alarm' as const, tone: 'tone-red' });

  return (
    <article className="dashboard-widget user-dashboard-widget" aria-label={`Widget ${label} : ${title}`}>
      <header className="viewer-widget-header">
        <span className={`card-icon ${tone}`}><Icon name={icon} /></span>
        <div>
          <h2>{title}</h2>
          <p className="user-widget-source">{info && info.label !== label ? `${info.label} · ${label}` : label}</p>
        </div>
      </header>
      <div className="dashboard-widget-content">
        <WidgetContent widget={widget} />
      </div>
    </article>
  );
}

function DashboardViewer({ page }: { page: SavedPage }) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const size = gridSize(width);
  const widgets = page.widgets.map((widget, index) => ({ ...widget, id: `${page.id}-${index}` }));

  return (
    <section className="dashboard-grid-region" aria-label="Tableau de bord en lecture seule">
      <div ref={containerRef}>
        {widgets.length === 0 && <div className="status-panel"><p>Aucun widget dans ce tableau de bord.</p></div>}
        {mounted && width > 0 && widgets.length > 0 && (
          <GridLayout
            width={width}
            gridConfig={{ ...dashboardGridSettings, cols: gridColumns[size] }}
            layout={widgets.map((widget) => gridItem(widget, size))}
            compactor={noCompactor}
            dragConfig={{ enabled: false }}
            resizeConfig={{ enabled: false }}
          >
            {widgets.map((widget) => (
              <div className="dashboard-grid-item" key={widget.id}>
                <ViewerWidget widget={widget} />
              </div>
            ))}
          </GridLayout>
        )}
      </div>
    </section>
  );
}

function ViewerHeader({ title }: { title: string }) {
  const state: unknown = useLocation().state;
  const isPreview = typeof state === 'object' && state !== null && 'preview' in state;
  return (
    <header className="page-heading user-dashboard-heading">
      {isPreview
        ? <Link className="return-link" to="/admin/tableaux-de-bord">Retour aux tableaux de bord</Link>
        : <Link className="return-link" to="/app">Retour aux pages</Link>}
      <h1>{title}</h1>
    </header>
  );
}

function UnavailableDashboard() {
  return (
    <>
      <ViewerHeader title="Page indisponible" />
      <div className="status-panel"><p>Cette page est indisponible.</p></div>
    </>
  );
}

function AssignedDashboard({ pageId }: { pageId: number }) {
  const [result, setResult] = useState<Dashboard>({ status: 'loading' });
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let previous: string | undefined;
    let timer: number | undefined;

    async function checkAssignment() {
      try {
        const page = await loadAssignedPage(pageId, controller.signal);
        if (controller.signal.aborted) return;
        const snapshot = JSON.stringify(page);
        if (previous !== snapshot) setResult({ status: 'ready', page });
        previous = snapshot;
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
          setResult({ status: 'unavailable' });
          return;
        }
        if (previous === undefined) {
          setResult({ status: 'error' });
          return;
        }
      }
      timer = window.setTimeout(() => void checkAssignment(), assignmentCheckMs);
    }

    void checkAssignment();
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pageId, request]);

  if (result.status === 'unavailable') return <UnavailableDashboard />;

  return (
    <>
      <ViewerHeader title={result.status === 'ready' ? result.page.title : 'Tableau de bord'} />
      {result.status === 'loading' && <p role="status">Chargement du tableau de bord…</p>}
      {result.status === 'error' && (
        <div className="status-panel user-pages-notice">
          <p className="devices-error" role="alert">Impossible de charger ce tableau de bord.</p>
          <button className="devices-secondary" type="button" onClick={() => {
            setResult({ status: 'loading' });
            setRequest((current) => current + 1);
          }}>Réessayer</button>
        </div>
      )}
      {result.status === 'ready' && <DashboardViewer page={result.page} />}
    </>
  );
}

export function UserDashboardPage() {
  const { pageId } = useParams();
  const id = Number(pageId);
  if (!pageId || !/^[1-9]\d*$/.test(pageId) || id > 2_147_483_647) return <UnavailableDashboard />;
  return <AssignedDashboard key={id} pageId={id} />;
}
