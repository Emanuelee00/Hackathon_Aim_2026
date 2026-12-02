import { useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import Modal from '../../../shared/components/Modal.jsx';
import ImpactTable from './ImpactTable.jsx';
import { readExcel, replacedRows, saveExcel } from './impact.js';

// The import waits for a yes when it would replace lines already written, as in « Financements ».
function ImportConfirm({ pending, sheets, onConfirm, onCancel }) {
  const titles = sheets.filter(sheet => pending.tables[sheet.id]).map(sheet => `« ${sheet.title} » (${pending.tables[sheet.id].length} lignes)`);
  return <Modal title="Remplacer par le fichier ?" subtitle="IMPORT EXCEL" onClose={onCancel}>
    <p>Le fichier « {pending.name} » remplace {pending.replaced} ligne{pending.replaced > 1 ? 's' : ''} déjà écrite{pending.replaced > 1 ? 's' : ''} dans : {titles.join(', ')}. Les autres onglets ne changent pas.</p>
    <div className="advice-actions"><button type="button" className="button button-dark button-small" onClick={onConfirm}>Oui, remplacer</button><button type="button" className="button button-quiet button-small" onClick={onCancel}>Annuler</button></div>
  </Modal>;
}

// One structure's tables: a tab for each sheet of the file, import and download in Excel; every change saved at once.
export default function ImpactSheets({ structure, sheets, tables, onChange, notify }) {
  const [tab, setTab] = useState(sheets[0].id);
  const [pending, setPending] = useState(null);
  const fileInput = useRef(null);
  const sheet = sheets.find(item => item.id === tab);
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
    <div className="doc-tabs impact-tabs" role="tablist">{sheets.map(item => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={`doc-tab${tab === item.id ? ' active' : ''}`} onClick={() => setTab(item.id)}>
      {item.title}<small> {tables[item.id]?.length || 0}</small>
    </button>)}</div>
    <ImpactTable key={sheet.id} sheet={sheet} rows={tables[sheet.id] || []} onChange={rows => onChange(sheet.id, rows)} layoutKey={`marthe-impact-${sheet.id}-v1`} />
    {pending && <ImportConfirm pending={pending} sheets={sheets} onConfirm={() => apply(pending)} onCancel={() => setPending(null)} />}
  </>;
}
