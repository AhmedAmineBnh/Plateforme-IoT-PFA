import { apiRequest } from './client';
import { gridColumns, widgetTypes, type WidgetDraft } from '../dashboard/layout';

export type PageSummary = { id: number; title: string };
/** Renvoyé par /me/pages seulement : l'utilisateur n'a pas accès aux profils. */
export type WidgetSource = { device_name: string; unit: string; min: number | null; max: number | null };
export type PageWidget = Omit<WidgetDraft, 'id'> & { source?: WidgetSource | null };
export type PageConfiguration = { title: string; widgets: PageWidget[] };
export type SavedPage = PageSummary & PageConfiguration;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isPageSummary(value: unknown): value is PageSummary {
  return isRecord(value) && isId(value.id) && typeof value.title === 'string';
}

function isPageWidget(value: unknown): value is PageWidget {
  if (!isRecord(value) || typeof value.type !== 'string' || !Object.hasOwn(widgetTypes, value.type) ||
    (value.device_id !== null && !isId(value.device_id)) ||
    (value.data_key !== null && typeof value.data_key !== 'string') || !isRecord(value.layout)) return false;

  const { layout } = value;
  return Object.keys(gridColumns).every((size) => {
    const position = layout[size];
    return isRecord(position) && [position.x, position.y, position.w, position.h].every(Number.isSafeInteger);
  });
}

async function readPage(response: Response): Promise<SavedPage> {
  const page: unknown = await response.json();
  const widgets = isRecord(page) ? page.widgets : null;
  if (!isPageSummary(page) || !Array.isArray(widgets) || !widgets.every(isPageWidget)) {
    throw new Error('Configuration de tableau de bord invalide');
  }
  return { id: page.id, title: page.title, widgets };
}

async function listPageSummaries(path: '/pages' | '/me/pages', signal: AbortSignal): Promise<PageSummary[]> {
  const response = await apiRequest(path, { signal, cache: 'no-store' });
  const pages: unknown = await response.json();
  if (!Array.isArray(pages) || !pages.every(isPageSummary)) throw new Error('Liste de tableaux de bord invalide');
  return pages;
}

export function listPages(signal: AbortSignal): Promise<PageSummary[]> {
  return listPageSummaries('/pages', signal);
}

export function listAssignedPages(signal: AbortSignal): Promise<PageSummary[]> {
  return listPageSummaries('/me/pages', signal);
}

export async function loadPage(id: number, signal: AbortSignal): Promise<SavedPage> {
  return readPage(await apiRequest(`/pages/${id}`, { signal }));
}

export async function loadAssignedPage(id: number, signal: AbortSignal): Promise<SavedPage> {
  return readPage(await apiRequest(`/me/pages/${id}`, { signal, cache: 'no-store' }));
}

export async function savePage(id: number | null, input: PageConfiguration, signal: AbortSignal): Promise<SavedPage> {
  const response = await apiRequest(id === null ? '/pages' : `/pages/${id}`, {
    method: id === null ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  });
  return readPage(response);
}
