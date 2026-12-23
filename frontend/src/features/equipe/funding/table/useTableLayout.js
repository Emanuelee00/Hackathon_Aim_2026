import { useEffect, useState } from 'react';
import { moveColumn, resizeWithNeighbour, scaleWidths as scaleTo, totalWidth } from './tableMath.js';

// The table's columns: key, heading, starting share of the width (in pixels at 1212 px).
export const columns = [['name', 'Financeur', 200], ['type', 'Type', 100], ['amount', 'Montant', 140], ['deadline', 'Échéance', 160], ['obtained', 'Obtenu le', 160], ['followup', 'Relance le', 160], ['status', 'État', 150], ['owner', 'Resp.', 70], ['next', 'Prochaine action', 170], ['card', '', 110]];
// The funders table; other tables (« Financeurs potentiels ») give their own: where the layout is kept, columns, fixed widths, sortable columns.
const FUNDERS = { storageKey: 'marthe-funding-table-v4', columns, fixed: ['deadline', 'status', 'card'] };
const MIN_TABLE = 480;
// A border dropped this close to its usual place snaps back in line with the other panels.
const SNAP = 16;
// The table's panel around it: padding and border, left and right.
export const PANEL_CHROME = 50;

// The order chosen in this browser, without the columns that no longer exist; a new column goes right after the one before it in
// the usual order (so the choices made keep their place).
export function mergedOrder(saved, movable) {
  const order = (saved || []).filter(key => movable.includes(key));
  if (!order.length) return movable;
  movable.forEach((key, index) => {
    if (order.includes(key)) return;
    const before = movable.slice(0, index).reverse().find(other => order.includes(other));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, key);
  });
  return order;
}

function savedLayout(KEY, movable, defaults) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    const order = mergedOrder(saved.order, movable);
    // A column added since the layout was saved gets its usual width; the row actions never get narrower than their buttons need.
    const widths = saved.widths && { ...defaults, ...saved.widths, card: Math.max(saved.widths.card || 0, defaults.card) };
    return { ...saved, widths, order };
  } catch { return { order: movable }; }
}

// Widths, order and column colours chosen in this browser; until then the table fills the page's width.
export default function useTableLayout(slot, config = FUNDERS) {
  const { storageKey: KEY, fixed } = config;
  const defaults = Object.fromEntries(config.columns.map(([key, , width]) => [key, width]));
  const movable = config.columns.map(([key]) => key).filter(key => key !== 'card');
  const scaleWidths = (from, total) => scaleTo(from, total, fixed);
  const [layout, setLayout] = useState(() => savedLayout(KEY, movable, defaults));
  const [available, setAvailable] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailable(Math.floor(entry.contentRect.width)));
    observer.observe(slot.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(layout)); }
    catch { /* The layout remains for this visit. */ }
  }, [layout]);
  // A table with many columns (fit: false) keeps its widths and scrolls sideways instead of squeezing them.
  const widths = layout.widths || (available && config.fit !== false ? scaleWidths(defaults, available - PANEL_CHROME) : defaults);
  const change = patch => setLayout(current => ({ ...current, ...patch }));
  const drag = (event, resize) => {
    event.preventDefault();
    const startX = event.clientX;
    const move = moveEvent => resize(moveEvent.clientX - startX);
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };
  // The neighbouring column gives or takes the difference: the table keeps its width.
  const resizeColumn = (key, width, from = widths) => change({ widths: resizeWithNeighbour(from, [...layout.order, 'card'], key, width) });
  const offset = layout.offset || 0;
  const near = (value, target) => Math.abs(value - target) <= SNAP;
  const resizeTable = (width, from = widths) => {
    const usual = available - PANEL_CHROME - offset;
    change({ widths: scaleWidths(from, Math.max(MIN_TABLE, near(width, usual) ? usual : width)) });
  };
  // The left border moves the panel's left side: its right side stays where it is.
  const resizeFromLeft = (width, minOffset = -Infinity, from = widths, fromOffset = offset) => {
    const right = fromOffset + totalWidth(from);
    const target = Math.max(MIN_TABLE, Math.min(width, right - minOffset));
    const next = scaleWidths(from, near(right - target, 0) ? right : target);
    change({ widths: next, offset: right - totalWidth(next) });
  };
  return {
    widths, chosen: Boolean(layout.widths), order: [...layout.order, 'card'], colors: layout.colors || {}, custom: Boolean(layout.widths) || layout.order.join() !== movable.join(),
    offset, resizeColumn, resizeTable, resizeFromLeft, reset: () => change({ widths: undefined, order: movable, offset: undefined }),
    startColumn: (key, event) => { const from = widths; drag(event, delta => resizeColumn(key, from[key] + delta, from)); },
    startTable: event => { const from = widths; drag(event, delta => resizeTable(totalWidth(from) + delta, from)); },
    startLeft: (event, minOffset) => { const [from, fromOffset] = [widths, offset]; drag(event, delta => resizeFromLeft(totalWidth(from) - delta, minOffset, from, fromOffset)); },
    move: (key, target) => change({ order: moveColumn(layout.order, key, target) }),
    sort: layout.sort || null,
    sortable: config.sortable,
    // Like a shop listing: ascending, then descending, then the table's own order.
    sortBy: key => change({ sort: layout.sort?.key !== key ? { key, direction: 'asc' } : layout.sort.direction === 'asc' ? { key, direction: 'desc' } : null }),
    colorColumn: (key, color) => change({ colors: { ...layout.colors, [key]: color } }),
  };
}
