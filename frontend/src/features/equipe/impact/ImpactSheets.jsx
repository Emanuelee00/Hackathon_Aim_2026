import { useRef, useState } from 'react';
import Icon from '../../../shared/components/Icon.jsx';
import Modal from '../../../shared/components/Modal.jsx';
import ImpactTable from './ImpactTable.jsx';
import { readExcel, replacedRows, saveExcel } from './impact.js';

// The import waits for a yes when it would replace lines already written, as in « Financements ».
function ImportConfirm({ pending, onConfirm, onCancel }) {
  return <Modal title="Remplacer par le fichier ?" subtitle="IMPORT EXCEL" onClose={onCancel}>
    <p>Les tableaux de l’onglet de votre structure dans « {pending.name} » remplacent ceux de la page ({pending.replaced} ligne{pending.replaced > 1 ? 's' : ''} déjà écrite{pending.replaced > 1 ? 's' : ''}).</p>
    <div className="advice-actions"><button type="button" className="button button-dark button-small" onClick={onConfirm}>Oui, remplacer</button><button type="button" className="button button-quiet button-small" onClick={onCancel}>Annuler</button></div>
  </Modal>;
}

// One structure's sheet of the workbook: its tables one under the other on a single page, import and download in
// Excel; every change saved at once.
export default function ImpactSheets({ structure, choices, tables, onChange, notify }) {
  const [pending, setPending] = useState(null);
  const fileInput = useRef(null);
  const apply = imported => {
    imported.tables.forEach(onChange);
    setPending(null);
    notify(`Tableaux importés depuis ${imported.name}.`);
  };
  const importFile = async event => {
    const [file] = event.target.files;
    event.target.value = '';
    try {
      const imported = { tables: await readExcel(structure, file), name: file.name };
      imported.replaced = replacedRows(tables, imported.tables);
      if (imported.replaced) setPending(imported); else apply(imported);
    } catch (error) { notify(error.message); }
  };
  return <>
    <div className="funding-actions impact-actions"><input ref={fileInput} type="file" accept=".xlsx" hidden onChange={importFile} />
      <button type="button" className="button button-quiet button-small" onClick={() => fileInput.current.click()}><Icon name="file" size={16} />Importer depuis Excel</button>
      <button type="button" className="button button-quiet button-small" onClick={() => saveExcel(structure, tables).then(() => notify('Fichier Excel enregistré dans vos téléchargements.'), error => notify(error.message))}><Icon name="download" size={16} />Enregistrer dans Excel</button>
    </div>
    <div className="impact-sheets">{tables.map(table => <ImpactTable key={table.id} table={table} choices={choices} onChange={onChange} layoutKey={`marthe-impact-${structure.id}-${table.id}-v3`} />)}</div>
    {pending && <ImportConfirm pending={pending} onConfirm={() => apply(pending)} onCancel={() => setPending(null)} />}
  </>;
}
