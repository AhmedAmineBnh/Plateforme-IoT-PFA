import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { listPages, loadPage, savePage, type PageConfiguration, type PageSummary, type SavedPage } from '../api/pages';
import { createWidget, type DashboardDraft, type WidgetDraft, type WidgetType } from './layout';

type PageList = { status: 'loading' | 'ready' | 'error'; pages: PageSummary[] };
type Notice = { kind: 'error' | 'success'; message: string };
type Operation = 'opening' | 'saving';

const emptyDraft: DashboardDraft = { title: '', widgets: [] };
const discardMessage = 'Abandonner les modifications non enregistrées de ce tableau de bord ?';

function configuration({ title, widgets }: DashboardDraft): PageConfiguration {
  return {
    title: title.trim(),
    widgets: widgets.map(({ type, device_id, data_key, layout }) => ({ type, device_id, data_key, layout })),
  };
}

export function useDashboardPages() {
  const [editor, setEditor] = useState({ id: null as number | null, draft: emptyDraft, saved: emptyDraft });
  const [pageList, setPageList] = useState<PageList>({ status: 'loading', pages: [] });
  const [listRequest, setListRequest] = useState(0);
  const [selectedPageId, setSelectedPageId] = useState<number | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const nextWidgetId = useRef(1);
  const activeRequest = useRef<AbortController | null>(null);
  const dirty = JSON.stringify(editor.draft) !== JSON.stringify(editor.saved);

  useEffect(() => {
    const controller = new AbortController();
    listPages(controller.signal).then((pages) => {
      if (!controller.signal.aborted) setPageList({ status: 'ready', pages });
    }).catch(() => {
      if (!controller.signal.aborted) setPageList((current) => ({ ...current, status: 'error' }));
    });
    return () => controller.abort();
  }, [listRequest]);

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    if (!dirty) return;
    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [dirty]);

  function updateDraft(update: (draft: DashboardDraft) => DashboardDraft) {
    setNotice(null);
    setEditor((current) => ({ ...current, draft: update(current.draft) }));
  }

  function updateWidgets(update: (widgets: WidgetDraft[]) => WidgetDraft[]) {
    updateDraft((draft) => ({ ...draft, widgets: update(draft.widgets) }));
  }

  function addWidget(type: WidgetType) {
    const id = `widget-${nextWidgetId.current++}`;
    updateWidgets((widgets) => [...widgets, createWidget(id, type, widgets)]);
  }

  function retryPages() {
    setPageList((current) => ({ ...current, status: 'loading' }));
    setListRequest((current) => current + 1);
  }

  function startNew() {
    if (activeRequest.current || (dirty && !window.confirm(discardMessage))) return;
    setEditor({ id: null, draft: emptyDraft, saved: emptyDraft });
    setSelectedPageId(null);
    setNotice(null);
  }

  function keepPage({ id, title, widgets }: SavedPage, previousWidgets: WidgetDraft[] = []) {
    const draft = {
      title,
      widgets: widgets.map(({ type, device_id, data_key, layout }, index) => ({
        type, device_id, data_key, layout,
        id: previousWidgets[index]?.id ?? `widget-${nextWidgetId.current++}`,
      })),
    };
    setEditor({ id, draft, saved: draft });
    setSelectedPageId(id);
    setPageList((current) => ({
      ...current,
      pages: [...current.pages.filter((page) => page.id !== id), { id, title }].sort((first, second) => first.id - second.id),
    }));
  }

  async function run(next: Operation, request: (signal: AbortSignal) => Promise<void>) {
    const controller = new AbortController();
    activeRequest.current = controller;
    setOperation(next);
    setNotice(null);
    try {
      await request(controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      const status = error instanceof ApiError ? error.status : undefined;
      let message = next === 'opening'
        ? 'Impossible d’ouvrir le tableau de bord. Réessayez.'
        : 'Impossible d’enregistrer le tableau de bord. Votre brouillon est conservé.';
      if (status === 404) message = 'Ce tableau de bord est introuvable. Votre brouillon est conservé.';
      if (status === 422 && next === 'saving') message = 'Vérifiez le nom, les dispositions et les équipements sélectionnés.';
      setNotice({ kind: 'error', message });
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setOperation(null);
    }
  }

  async function openSelected() {
    if (activeRequest.current || selectedPageId === null || (dirty && !window.confirm(discardMessage))) return;
    await run('opening', async (signal) => {
      const page = await loadPage(selectedPageId, signal);
      if (!signal.aborted) {
        keepPage(page);
        setNotice({ kind: 'success', message: 'Tableau de bord ouvert.' });
      }
    });
  }

  async function saveDraft() {
    if (activeRequest.current || pageList.status === 'loading' || !dirty || !editor.draft.title.trim()) return;
    await run('saving', async (signal) => {
      const page = await savePage(editor.id, configuration(editor.draft), signal);
      if (!signal.aborted) {
        keepPage(page, editor.draft.widgets);
        setNotice({ kind: 'success', message: 'Tableau de bord enregistré.' });
      }
    });
  }

  return {
    draft: editor.draft, pageId: editor.id, pageList, selectedPageId, setSelectedPageId, operation, dirty, notice,
    updateDraft, updateWidgets, addWidget, retryPages, startNew, openSelected, saveDraft,
  };
}
