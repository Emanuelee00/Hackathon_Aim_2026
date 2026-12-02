import { useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import Modal from '../../../shared/components/Modal.jsx';
import ImpactTable from './ImpactTable.jsx';
import QuestionnaireWeek from './QuestionnaireWeek.jsx';
import { readExcel, replacedRows, saveExcel } from './impact.js';

// The import waits for a yes when it would replace lines already written, as in « Financements ».
function ImportConfirm({ pending, sheets, onConfirm, onCancel }) {
  const titles = sheets.filter(sheet => pending.tables[sheet.id]).map(sheet => `« ${sheet.title} » (${pending.tables[sheet.id].length} lignes)`);
  return <Modal title="Remplacer par le fichier ?" subtitle="IMPORT EXCEL" onClose={onCancel}>
    <p>Le fichier « {pending.name} » remplace {pending.replaced} ligne{pending.replaced > 1 ? 's' : ''} déjà écrite{pending.replaced > 1 ? 's' : ''} dans : {titles.join(', ')}. Les autres onglets ne changent pas.</p>
    <div className="advice-actions"><button type="button" className="button button-dark button-small" onClick={onConfirm}>Oui, remplacer</button><button type="button" className="button button-quiet button-small" onClick={onCancel}>Annuler</button></div>
  </Modal>;
}

// One structure's tables, one under the other on a single page (the questionnaire week by week), import and download
// in Excel; every change saved at once.
export default function ImpactSheets({ structure, sheets, tables, onChange, notify }) {
  const [pending, setPending] = useState(null);
  const fileInput = useRef(null);
  const apply = imported => {
    Object.entries(imported.tables).forEach(([sheetId, rows]) => onChange(sheetId, rows));
    setPending(null);
    notify(`Tableaux importés depuis ${imported.name}.`);
  };
  const importFile = async event => {
    const [file] = event.target.files;
    event.target.value = '';
    try {
      const imported = { tables: await readExcel(file), name: file.name };
      imported.replaced = replacedRows(tables, imported.tables);
      if (imported.replaced) setPending(imported); else apply(imported);
    } catch (error) { notify(error.message); }
  };
  return <>
    <div className="funding-actions impact-actions"><input ref={fileInput} type="file" accept=".xlsx" hidden onChange={importFile} />
      <button type="button" className="button button-quiet button-small" onClick={() => fileInput.current.click()}><Icon name="file" size={16} />Importer depuis Excel</button>
      <button type="button" className="button button-quiet button-small" onClick={() => saveExcel(structure, tables).then(() => notify('Fichier Excel enregistré dans vos téléchargements.'), error => notify(error.message))}><Icon name="download" size={16} />Enregistrer dans Excel</button>
    </div>
    <div className="impact-sheets">{sheets.map(sheet => {
      const props = { sheet, rows: tables[sheet.id] || [], onChange: rows => onChange(sheet.id, rows), layoutKey: `marthe-impact-${sheet.id}-v2` };
      return sheet.id === 'questionnaire' ? <QuestionnaireWeek key={sheet.id} {...props} /> : <ImpactTable key={sheet.id} {...props} />;
    })}</div>
    {pending && <ImportConfirm pending={pending} sheets={sheets} onConfirm={() => apply(pending)} onCancel={() => setPending(null)} />}
  </>;
}
