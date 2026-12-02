// « Mesures d'impact » : les tableaux de chaque structure, tels que dans son onglet du fichier de l'équipe
// (backend/features/equipe/impact), leur enregistrement automatique, l'Excel, et ce que l'équipe en compte.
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

// Le fichier est lu par le serveur (l'onglet de la structure) ; la page demande ensuite avant de remplacer ses tableaux.
export async function readExcel(structure, file) {
  const body = new FormData();
  body.append('file', file);
  const response = await fetch(`/api/impact/${structure.id}/import`, { method: 'POST', body });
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
    const { url, table } = waiting.current[key];
    delete waiting.current[key];
    return fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(table), keepalive })
      .then(response => { if (!response.ok) throw new Error(url); setError(''); })
      .catch(() => setError('Les dernières modifications ne sont pas enregistrées : vérifiez la connexion, elles repartiront à la prochaine modification.'));
  };
  useEffect(() => () => Object.keys(waiting.current).forEach(key => { clearTimeout(waiting.current[key].timer); send(key, true); }), []);
  const save = (structureId, table) => {
    const key = `${structureId}/${table.id}`;
    clearTimeout(waiting.current[key]?.timer);
    waiting.current[key] = { url: `/api/impact/${key}`, table, timer: setTimeout(() => send(key), 400) };
  };
  return { save, error };
}

// « 1 200 », « 3,5 » : un nombre ; une case vide ou du texte n'en est pas un.
export function numberOf(value) {
  const text = String(value ?? '').replace(/[\s  ]/g, '').replace(',', '.');
  if (!text || !/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

// Trié comme une liste de boutique ; les nombres comme des nombres, les cases vides toujours à la fin.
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

// Les réponses au menu « Choix » d'une structure : combien d'indicateurs déjà mesurés, à mesurer, pas pertinents.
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

// Une colonne de plus (un mois, une semaine…), avant « Commentaire libre » s'il est en dernier, comme dans le fichier.
export function addColumn(table, label) {
  const key = `c${Math.max(...table.columns.map(column => Number(column.key.slice(1)))) + 1}`;
  const column = { key, label, kind: 'text', width: 120 };
  const last = table.columns.at(-1);
  const columns = /^commentaire/i.test(last.label) && table.columns.length > 1 ? [...table.columns.slice(0, -1), column, last] : [...table.columns, column];
  return { ...table, columns };
}

// Le nombre de lignes déjà écrites qu'un import remplacerait.
export function replacedRows(tables, imported) {
  return imported.reduce((count, table) => count + (tables.find(item => item.id === table.id)?.rows.length || 0), 0);
}

// Une colonne retirée avec ce qui y est écrit ; la première (les indicateurs, les repères) reste toujours.
export function removeColumn(table, key) {
  if (key === table.columns[0].key) return table;
  const rows = table.rows.map(({ [key]: _removed, ...row }) => row);
  return { ...table, columns: table.columns.filter(column => column.key !== key), rows };
}

// Une ligne vide, sous une ligne donnée ou à la fin du tableau.
export function insertRow(table, afterId) {
  const row = { id: crypto.randomUUID() };
  const index = table.rows.findIndex(item => item.id === afterId);
  const rows = index < 0 ? [...table.rows, row] : [...table.rows.slice(0, index + 1), row, ...table.rows.slice(index + 1)];
  return { table: { ...table, rows }, id: row.id };
}
