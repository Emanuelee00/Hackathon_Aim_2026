// « Mesures d'impact » : les tableaux de chaque structure (colonnes données par le serveur, backend/features/equipe/impact),
// leur enregistrement automatique, l'Excel, et les totaux que l'équipe additionne.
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

// Le fichier est lu par le serveur ; la page demande ensuite avant de remplacer ses tableaux.
export async function readExcel(file) {
  const body = new FormData();
  body.append('file', file);
  const response = await fetch('/api/impact/import', { method: 'POST', body });
  if (!response.ok) throw await failure(response, 'L’import a échoué.');
  return (await response.json()).tables;
}

// Les tableaux tels que la page les montre, pour ne rien perdre d'une modification pas encore partie.
export async function saveExcel(structure, tables) {
  const response = await fetch(`/api/impact/${structure.id}/excel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tables }) });
  if (!response.ok) throw await failure(response, 'L’enregistrement du fichier Excel a échoué.');
  download(`Mesures d'impact - ${structure.name}.xlsx`, await response.blob(), response.headers.get('Content-Type'));
}

// Chaque tableau part au serveur peu après sa dernière modification ; en quittant la page, ce qui attend part aussitôt.
export function useAutosave() {
  const [error, setError] = useState('');
  const waiting = useRef({});
  const send = (key, keepalive = false) => {
    const { url, rows } = waiting.current[key];
    delete waiting.current[key];
    return fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rows), keepalive })
      .then(response => { if (!response.ok) throw new Error(url); setError(''); })
      .catch(() => setError('Les dernières modifications ne sont pas enregistrées : vérifiez la connexion, elles repartiront à la prochaine modification.'));
  };
  useEffect(() => () => Object.keys(waiting.current).forEach(key => { clearTimeout(waiting.current[key].timer); send(key, true); }), []);
  const save = (structureId, sheetId, rows) => {
    const key = `${structureId}/${sheetId}`;
    clearTimeout(waiting.current[key]?.timer);
    waiting.current[key] = { url: `/api/impact/${key}`, rows, timer: setTimeout(() => send(key), 400) };
  };
  return { save, error };
}

// « 1 200 », « 3,5 » : un nombre ; une case vide ou du texte n'en est pas un.
export function numberOf(value) {
  const text = String(value ?? '').replace(/[\s  ]/g, '').replace(',', '.');
  if (!text || !/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

// Les colonnes chiffrées d'un tableau, additionnées pour chaque structure et pour tout le lieu.
export function totals(sheet, structures, tables) {
  const numeric = sheet.columns.filter(column => column.kind === 'number');
  const sum = rows => Object.fromEntries(numeric.map(column => [column.key, rows.reduce((total, row) => total + (numberOf(row[column.key]) ?? 0), 0)]));
  const rows = structures.map(structure => ({ structure, values: sum(tables[structure.id]?.[sheet.id] || []) }));
  const all = Object.fromEntries(numeric.map(column => [column.key, rows.reduce((total, row) => total + row.values[column.key], 0)]));
  return { columns: numeric, rows, all };
}

// Toutes les structures dans un seul tableau : chaque ligne dit de quelle structure elle vient.
export function combinedRows(structures, tables, sheetId) {
  return structures.flatMap(structure => (tables[structure.id]?.[sheetId] || []).map(row => ({ ...row, id: `${structure.id}/${row.id}`, structure: structure.name })));
}

export function filterRows(rows, query) {
  const words = query.trim().toLowerCase();
  if (!words) return rows;
  return rows.filter(row => Object.entries(row).some(([key, value]) => key !== 'id' && String(value).toLowerCase().includes(words)));
}

// Trié comme une liste de boutique ; les nombres comme des nombres, les cases vides toujours à la fin.
export function sortRows(rows, sort, kinds) {
  if (!sort) return rows;
  const sign = sort.direction === 'desc' ? -1 : 1;
  const value = row => {
    const raw = row[sort.key];
    if (raw === undefined || raw === '') return null;
    return kinds[sort.key] === 'number' ? numberOf(raw) ?? String(raw) : String(raw).toLocaleLowerCase('fr');
  };
  return [...rows].sort((a, b) => {
    const [first, second] = [value(a), value(b)];
    if (first === second) return 0;
    if (first === null) return 1;
    if (second === null) return -1;
    if (typeof first === 'number' && typeof second === 'number') return (first - second) * sign;
    return String(first).localeCompare(String(second), 'fr') * sign;
  });
}

// Le nombre de lignes déjà écrites qu'un import remplacerait.
export function replacedRows(tables, imported) {
  return Object.keys(imported).reduce((count, sheetId) => count + (tables[sheetId]?.length || 0), 0);
}

// Les semaines du questionnaire : le lundi, écrit « 2026-11-30 » comme la colonne « Semaine du ».
const isoDay = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function mondayOf(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  return isoDay(monday);
}
export function shiftWeek(week, weeks) {
  const [year, month, day] = week.split('-').map(Number);
  return isoDay(new Date(year, month - 1, day + 7 * weeks));
}
export const weekLabel = week => `Semaine du ${new Date(`${week}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`;

// Les questions du questionnaire groupées par partie : « Coworking · Nouvelles inscriptions » va sous « Coworking ».
export function questionGroups(sheet) {
  const groups = [];
  for (const column of sheet.columns.filter(item => item.key !== 'week')) {
    const [part, question] = column.label.includes(' · ') ? column.label.split(' · ') : ['', column.label];
    const last = groups.at(-1);
    if (last && last.title === part) last.questions.push({ ...column, question });
    else groups.push({ title: part, questions: [{ ...column, question }] });
  }
  return groups;
}

// La réponse d'une semaine : la ligne de cette semaine change, ou une ligne naît à la première réponse.
export function answerWeek(rows, week, key, value) {
  const row = rows.find(item => item.week === week);
  if (row) return rows.map(item => (item === row ? { ...item, [key]: value } : item));
  return value ? [...rows, { id: crypto.randomUUID(), week, [key]: value }] : rows;
}
