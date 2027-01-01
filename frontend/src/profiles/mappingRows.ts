import type { DataFormat, Mapping, MappingRule } from '../api/profiles';

/** Une ligne du formulaire : les nombres restent du texte pendant la saisie. */
export type MappingRow = {
  id: number;
  name: string;
  path: string;
  type: MappingRule['type'];
  unit: string;
  min: string;
  max: string;
};

export type RowField = 'name' | 'path' | 'min' | 'max';
export type RowIssue = { rowId: number; field: RowField; message: string };

let nextRowId = 1;

export function emptyRow(): MappingRow {
  return { id: nextRowId++, name: '', path: '', type: 'number', unit: '', min: '', max: '' };
}

export function rowsFromMapping(mapping: Mapping): MappingRow[] {
  return Object.entries(mapping).map(([name, rule]) => ({
    id: nextRowId++,
    name,
    path: rule.path,
    type: rule.type ?? 'number',
    unit: rule.unit ?? '',
    min: rule.min == null ? '' : String(rule.min),
    max: rule.max == null ? '' : String(rule.max),
  }));
}

function readLimit(text: string): number | null {
  return text.trim() === '' ? null : Number(text.trim().replace(',', '.'));
}

export function mappingFromRows(rows: MappingRow[]): { mapping: Mapping } | { issue: RowIssue } {
  const entries: [string, MappingRule][] = [];
  const names = new Set<string>();

  for (const row of rows) {
    const issue = (field: RowField, message: string) => ({ issue: { rowId: row.id, field, message } });
    const name = row.name.trim();
    const path = row.path.trim();
    if (!name || Array.from(name).length > 100) return issue('name', 'Chaque mesure doit avoir un nom de 1 à 100 caractères.');
    if (names.has(name)) return issue('name', `La mesure « ${name} » est définie deux fois.`);
    if (!path || Array.from(path).length > 200) return issue('path', `Indiquez où lire « ${name} » dans le message.`);

    const numeric = row.type === 'number';
    const min = numeric ? readLimit(row.min) : null;
    const max = numeric ? readLimit(row.max) : null;
    if (min !== null && !Number.isFinite(min)) return issue('min', `Le minimum de « ${name} » doit être un nombre.`);
    if (max !== null && !Number.isFinite(max)) return issue('max', `Le maximum de « ${name} » doit être un nombre.`);
    if (min !== null && max !== null && min >= max) {
      return issue('max', `Le maximum de « ${name} » doit être supérieur au minimum.`);
    }

    names.add(name);
    entries.push([name, { path, type: row.type, unit: numeric ? row.unit.trim() : '', min, max }]);
  }
  return { mapping: Object.fromEntries(entries) };
}

function sampleValue(row: MappingRow): number | boolean {
  if (row.type === 'boolean') return true;
  const min = readLimit(row.min);
  const max = readLimit(row.max);
  if (min !== null && max !== null && Number.isFinite(min) && Number.isFinite(max)) {
    return Number((min + (max - min) / 2).toFixed(1));
  }
  return min !== null && Number.isFinite(min) ? min : max !== null && Number.isFinite(max) ? max : 23.5;
}

type Tree = Map<string, Tree | number | boolean>;

function toJson(tree: Tree): unknown {
  return Object.fromEntries([...tree].map(([key, value]) => [key, value instanceof Map ? toJson(value) : value]));
}

function toXml(tree: Tree, indent: string): string {
  return [...tree].map(([key, value]) => value instanceof Map
    ? `${indent}<${key}>\n${toXml(value, `${indent}  `)}\n${indent}</${key}>`
    : `${indent}<${key}>${value}</${key}>`).join('\n');
}

/** Message que l'équipement doit envoyer pour que toutes les lignes soient lues. */
export function exampleMessage(rows: MappingRow[], format: DataFormat): string {
  const values = new Map(rows.filter(({ path }) => path.trim()).map((row) => [row.path.trim(), sampleValue(row)]));
  if (values.size === 0) return '';
  if (format === 'csv') return `${[...values.keys()].join(',')}\n${[...values.values()].join(',')}`;

  const root: Tree = new Map();
  for (const [path, value] of values) {
    const parts = path.split('.');
    const last = parts.pop() ?? path;
    let node = root;
    for (const part of parts) {
      const next = node.get(part);
      const child: Tree = next instanceof Map ? next : new Map();
      node.set(part, child);
      node = child;
    }
    node.set(last, value);
  }
  return format === 'xml' ? `<data>\n${toXml(root, '  ')}\n</data>` : JSON.stringify(toJson(root), null, 2);
}
