import { useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import { Edge, Heading } from '../funding/table/TableMenus.jsx';
import { totalWidth } from '../funding/table/tableMath.js';
import useTableLayout, { PANEL_CHROME } from '../funding/table/useTableLayout.js';
import { Cell } from './ImpactTable.jsx';
import { answerWeek, mondayOf, questionGroups, shiftWeek, weekLabel } from './impact.js';

// Le questionnaire comme dans le fichier Excel : les questions en colonne, les réponses de la semaine choisie à côté.
// Une structure écrit les siennes ; l'équipe, toutes les structures ensemble, lit une colonne par structure.

function WeekPicker({ week, onChange }) {
  const current = mondayOf(new Date());
  return <div className="bilan-month" role="group" aria-label="Semaine du questionnaire">
    <button type="button" className="icon-button" aria-label="Semaine précédente" onClick={() => onChange(shiftWeek(week, -1))}><Icon name="left" size={16} /></button>
    <strong>{weekLabel(week)}</strong>
    <button type="button" className="icon-button" aria-label="Semaine suivante" disabled={week >= current} onClick={() => onChange(shiftWeek(week, 1))}><Icon name="right" size={16} /></button>
  </div>;
}

export default function QuestionnaireWeek({ sheet, rows, onChange, structures, tables, layoutKey }) {
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [dragging, setDragging] = useState(null);
  const [target, setTarget] = useState(null);
  const slot = useRef(null);
  const answers = onChange ? [{ id: 'answer', name: 'Réponse', rows }] : structures.map(structure => ({ ...structure, rows: tables[structure.id]?.[sheet.id] || [] }));
  const layout = useTableLayout(slot, {
    storageKey: layoutKey, columns: [['question', 'Question', 360], ...answers.map(answer => [answer.id, answer.name, onChange ? 600 : 200]), ['card', '', 12]], fixed: ['card'], sortable: [],
  });
  const drag = { dragging, target, setDragging, setTarget, end: () => { setDragging(null); setTarget(null); } };
  const labels = Object.fromEntries([['question', 'Question'], ...answers.map(answer => [answer.id, answer.name])]);
  const ofWeek = answer => answer.rows.find(row => row.week === week) || {};
  const groups = questionGroups(sheet);
  const filled = groups.flatMap(group => group.questions).filter(column => answers.some(answer => ofWeek(answer)[column.key])).length;
  const total = totalWidth(layout.widths);
  const cell = (column, answer) => {
    if (answer === 'question') return <span className="impact-question">{column.question}</span>;
    const answered = answers.find(item => item.id === answer);
    if (!answered) return null;
    return <Cell key={`${week}-${column.key}`} column={column} value={ofWeek(answered)[column.key] || ''} label={`${column.question} · ${weekLabel(week)}`} onSave={onChange && (value => onChange(answerWeek(rows, week, column.key, value)))} />;
  };
  return <div className="funding-table-slot" ref={slot}><section className="panel funding-table-panel impact-panel" style={{ width: layout.chosen ? total + PANEL_CHROME : undefined, minWidth: total + PANEL_CHROME, marginLeft: layout.offset }}>
    <div className="funding-tools"><h3>{sheet.title}</h3><span className="funding-muted">{filled} / {groups.flatMap(group => group.questions).length} questions remplies</span><span className="impact-week"><WeekPicker week={week} onChange={setWeek} /></span></div>
    <table className="funding-table sheet-table impact-questionnaire" style={{ width: total }}>
      <colgroup>{layout.order.map(key => <col key={key} style={{ width: layout.widths[key] }} />)}</colgroup>
      <thead><tr>{layout.order.map(key => <Heading key={key} column={key} label={labels[key]} layout={layout} drag={drag} />)}</tr></thead>
      {groups.map(group => <tbody key={group.title || group.questions[0].key}>
        {group.title && <tr className="impact-part"><th colSpan={layout.order.length} scope="colgroup">{group.title}</th></tr>}
        {group.questions.map(column => <tr key={column.key}>{layout.order.map(key => <td key={key}>{cell(column, key)}</td>)}</tr>)}
      </tbody>)}
    </table>
    <p className="funding-hint">{onChange ? 'Choisissez la semaine en haut, puis cliquez une réponse pour l’écrire : elle est enregistrée automatiquement. Les semaines passées restent consultables avec les flèches. ' : 'Les réponses de chaque structure pour la semaine choisie ; pour en modifier, choisissez la structure au-dessus. '}Glissez le bord d’une colonne pour l’élargir, les bords du cadre pour élargir le tableau.{layout.custom && <> <button type="button" className="text-link" onClick={layout.reset}>Largeurs par défaut</button></>}</p>
    <Edge label="Bord droit du tableau" value={total} step={40} className="funding-table-edge" onDrag={layout.startTable} onResize={layout.resizeTable} onReset={layout.reset} />
  </section></div>;
}
