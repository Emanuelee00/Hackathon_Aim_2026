import { useState } from 'react';
import { savePdf } from '../pdf/file/save.js';
import { sendRequest, toBase64 } from './api.js';
import { PERSON_COLORS } from './People.jsx';

// Faire signer d'autres personnes : qui signe (chacune avec sa couleur), pour qui on place les cadres, et l'envoi. Le PDF envoyé
// est celui de l'éditeur (avec ce qui est déjà écrit ou signé dessus) ; les cadres partent à part, en points sur chaque page.
export default function useSigning(doc, sender, onSent) {
  const [people, setPeople] = useState([]);
  const [person, setPerson] = useState(0);
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);

  // Après « Qui doit signer ? » : chaque cadre suit sa personne (même si l'ordre a changé), ceux d'une personne retirée partent.
  const applyPeople = next => {
    doc.mapItems(item => {
      if (item.type !== 'field') return item;
      const at = next.findIndex(one => one.old === item.signer);
      return at < 0 ? null : { ...item, signer: at };
    });
    setPeople(next.map(({ name, email }) => ({ name, email })));
    setPerson(current => Math.max(0, Math.min(current, next.length - 1)));
    setEditing(false);
  };
  const send = async ({ title, message }) => {
    const bytes = await savePdf(doc);
    const fields = doc.items.filter(item => item.type === 'field').map(({ signer, page, x, y, w, h }) => ({ signer, page: doc.pages.findIndex(one => one.key === page), x, y, w, h }));
    const missing = people.find((_, index) => !fields.some(field => field.signer === index));
    if (missing) throw new Error(`Placez au moins une signature pour ${missing.name}.`);
    const result = await sendRequest({ title, message, sender, pdf: toBase64(bytes), signers: people, fields });
    onSent?.();
    return result;
  };
  return {
    people: people.map((one, index) => ({ ...one, color: PERSON_COLORS[index % PERSON_COLORS.length] })),
    person, setPerson, editing, setEditing, sending, setSending, applyPeople, send,
    canSend: doc.items.some(item => item.type === 'field'),
  };
}
