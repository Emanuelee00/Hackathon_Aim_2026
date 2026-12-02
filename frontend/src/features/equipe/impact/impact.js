// « Mesures d'impact »: each structure's tables, as in its sheet of the team's workbook
// (backend/features/equipe/impact), their autosave, the Excel files, and what the team counts from them.
import { useEffect, useRef, useState } from 'react';
import { download } from '../../../shared/lib/exports.js';

const failure = async (response, fallback) => {
  const data = await response.json().catch(() => ({}));
  return new Error(typeof data.detail === 'string' ? data.detail : fallback);
};

export async function loadImpact() {
  const response = await fetch('/api/impact');
  if (!response.ok) throw await failure(response, 'Les tableaux n’ont pas pu être chargés. Rechargez la page dans un instant.');
  return response.json();
}

// The server reads the file (the structure's sheet); the page then asks before replacing its tables.
export async function readExcel(structure, file) {
  const body = new FormData();
  body.append('file', file);
  const response = await fetch(`/api/impact/${structure.id}/import`, { method: 'POST', body });
  if (!response.ok) throw await failure(response, 'L’import a échoué.');
  return (await response.json()).tables;
}

// The tables as the page shows them, so a change not saved yet is not missed.
export async function saveExcel(structure, tables) {
  const response = await fetch(`/api/impact/${structure.id}/excel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tables }) });
  if (!response.ok) throw await failure(response, 'L’enregistrement du fichier Excel a échoué.');
  download(`Mesures d'impact - ${structure.name}.xlsx`, await response.blob(), response.headers.get('Content-Type'));
}

// Each table goes to the server shortly after its last change, one request at a time per table, so an older version
// never lands after a newer one; what is waiting goes at once when the page is left or closed.
export function useAutosave() {
  const [error, setError] = useState('');
  // Per table: the version not sent yet, its timer, whether a request is on its way.
  const tables = useRef({});
  const send = (key, leaving = false) => {
    const entry = tables.current[key];
    clearTimeout(entry.timer);
    if (!entry.table || (entry.busy && !leaving)) return;
    const { table } = entry;
    entry.table = null;
    entry.busy = true;
    fetch(`/api/impact/${key}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(table), keepalive: leaving })
      .then(response => { if (!response.ok) throw new Error(key); setError(''); })
      .catch(() => setError('Les dernières modifications ne sont pas enregistrées : vérifiez la connexion, elles repartiront à la prochaine modification.'))
      .finally(() => { entry.busy = false; send(key); });
  };
  useEffect(() => {
    const flush = () => Object.keys(tables.current).forEach(key => send(key, true));
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);
  const save = (structureId, table) => {
    const key = `${structureId}/${table.id}`;
    const entry = (tables.current[key] ||= {});
    entry.table = table;
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => send(key), 400);
  };
  return { save, error };
}

// « 1 200 », « 3,5 »: a number; an empty cell or text is not.
export function numberOf(value) {
  const text = String(value ?? '').replace(/[\s  ]/g, '').replace(',', '.');
  if (!text || !/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

// Sorted like a listing: numbers as numbers, empty cells always last.
export function sortRows(rows, sort) {
  if (!sort) return rows;
  const sign = sort.direction === 'desc' ? -1 : 1;
  const value = row => (row[sort.key] ? numberOf(row[sort.key]) ?? String(row[sort.key]).toLocaleLowerCase('fr') : null);
  return [...rows].sort((a, b) => {
    const [first, second] = [value(a), value(b)];
    if (first === second) return 0;
    if (first === null) return 1;
    if (second === null) return -1;
    if (typeof first === 'number' && typeof second === 'number') return (first - second) * sign;
    return String(first).localeCompare(String(second), 'fr') * sign;
  });
}

// A structure's answers to the « Choix » menu: how many figures are measured already, could be, or are not relevant.
export function choiceCounts(tables, choices) {
  const counts = Object.fromEntries(choices.map(choice => [choice, 0]));
  for (const table of tables) {
    const menus = table.columns.filter(column => column.kind === 'choice').map(column => column.key);
    for (const row of table.rows) {
      const keys = row.kind === 'choices' ? table.columns.slice(1).map(column => column.key) : row.kind === 'part' ? [] : menus;
      keys.forEach(key => { if (row[key] in counts) counts[row[key]] += 1; });
    }
  }
  return counts;
}

// One more column (a month, a week…), before a last « Commentaire libre » column, as in the file.
export function addColumn(table, label) {
  const numbers = table.columns.filter(column => /^c\d+$/.test(column.key)).map(column => Number(column.key.slice(1)));
  const key = `c${Math.max(...numbers) + 1}`;
  const column = { key, label, kind: 'text', width: 120 };
  const last = table.columns.at(-1);
  const columns = /^commentaire/i.test(last.label) && table.columns.length > 1 ? [...table.columns.slice(0, -1), column, last] : [...table.columns, column];
  return { ...table, columns };
}

// How many lines already written an import would replace.
export function replacedRows(tables, imported) {
  return imported.reduce((count, table) => count + (tables.find(item => item.id === table.id)?.rows.length || 0), 0);
}

// A column removed with what is written in it; the first one (indicators, markers) always stays.
export function removeColumn(table, key) {
  if (key === table.columns[0].key) return table;
  const rows = table.rows.map(({ [key]: _removed, ...row }) => row);
  return { ...table, columns: table.columns.filter(column => column.key !== key), rows };
}

// An empty line, under a given line or at the end of the table.
export function insertRow(table, afterId) {
  const row = { id: crypto.randomUUID() };
  const index = table.rows.findIndex(item => item.id === afterId);
  const rows = index < 0 ? [...table.rows, row] : [...table.rows.slice(0, index + 1), row, ...table.rows.slice(index + 1)];
  return { table: { ...table, rows }, id: row.id };
}

// The month shown, as "2026-11"; the figures of a monthly table are kept by month (row["2026-11"]).
export const MONTH_KEY = 'month';
export const currentMonth = (today = new Date()) => `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

export function shiftMonth(month, step) {
  const [year, number] = month.split('-').map(Number);
  return currentMonth(new Date(year, number - 1 + step, 1));
}

export function monthLabel(month) {
  const text = new Date(`${month}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return text[0].toUpperCase() + text.slice(1);
}

// A monthly table as the page shows it: the month's figures in a column of their own, after « Choix ».
export function monthView(table, month) {
  if (!table.monthly) return table;
  const column = { key: MONTH_KEY, label: monthLabel(month), kind: 'text', width: 120 };
  const at = Math.min(2, table.columns.length);
  const rows = table.rows.map(row => (row[month] ? { ...row, [MONTH_KEY]: row[month] } : row));
  return { ...table, columns: [...table.columns.slice(0, at), column, ...table.columns.slice(at)], rows };
}

// Back from the page: the month column's cells become the month's figures.
export function fromMonthView(view, month) {
  if (!view.monthly) return view;
  const rows = view.rows.map(({ [MONTH_KEY]: value, ...row }) => {
    if (value) return { ...row, [month]: value };
    const { [month]: _cleared, ...rest } = row;
    return rest;
  });
  return { ...view, columns: view.columns.filter(column => column.key !== MONTH_KEY), rows };
}

// In a one-line-per-person table: the people there at some point of the month (arrived by its end, not gone before it).
export function presentIn(table, month) {
  const [arrival, departure] = table.columns.filter(column => column.kind === 'date').map(column => column.key);
  if (!arrival) return 0;
  const [start, end] = [`${month}-01`, `${month}-31`];
  return table.rows.filter(row => !row.kind && row[arrival] && row[arrival] <= end && !(departure && row[departure] && row[departure] < start)).length;
}

// A structure's figure for a place total: its indicator line's figure for the month, or the people present.
export function sourceFigure(source, tables, month) {
  const table = (tables || []).find(item => item.id === source?.table);
  if (!table) return null;
  if (!source.row) return presentIn(table, month);
  const row = table.rows.find(item => item.id === source.row);
  return row ? numberOf(row[month]) : null;
}

export function placeTotal(total, tables, month) {
  return Object.entries(total.sources).reduce((sum, [structureId, source]) => sum + (sourceFigure(source, tables[structureId], month) || 0), 0);
}

// The team's totals go to the server one after the other, so the last choice is the one kept.
let totalsQueue = Promise.resolve();
export function saveTotals(totals) {
  totalsQueue = totalsQueue.catch(() => {}).then(async () => {
    const response = await fetch('/api/impact/totals', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(totals) });
    if (!response.ok) throw await failure(response, 'Les totaux n’ont pas pu être enregistrés.');
  });
  return totalsQueue;
}
