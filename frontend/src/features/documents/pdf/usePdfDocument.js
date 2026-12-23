import { useRef, useState } from 'react';
import { shrinkPhoto } from '../../../shared/lib/images.js';
import { A4, imageToPdf, readPdf } from './file/load.js';
import { openPdf } from './file/render.js';
import { convertToPdf, OFFICE } from './file/convert.js';

// Le document en cours : les fichiers ouverts (sources), les pages dans l'ordre voulu, ce qui est posé dessus (items) et les
// champs de formulaire remplis. Rien n'est envoyé au serveur, sauf un fichier Word, Excel… à convertir en PDF (file/convert.js).

export const imageSize = src => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
  image.onerror = () => reject(new Error('Cette image n’a pas pu être lue.'));
  image.src = src;
});

// Un fichier choisi sur l'ordinateur → une source PDF (une photo devient une page A4 ; un fichier Word, Excel… est converti).
async function toSource(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return readPdf(new Uint8Array(await file.arrayBuffer()), file.name);
  if (OFFICE.test(file.name)) return readPdf(await convertToPdf(file), file.name.replace(/\.\w+$/, '.pdf'));
  if (!file.type.startsWith('image/')) throw new Error(`« ${file.name} » n’est ni un PDF, ni une image, ni un document Word, Excel ou PowerPoint.`);
  const jpeg = await shrinkPhoto(file, 2400);
  const { width, height } = await imageSize(jpeg);
  return readPdf(await imageToPdf(jpeg, width, height), file.name.replace(/\.\w+$/, '.pdf'));
}

export default function usePdfDocument() {
  const [sources, setSources] = useState([]);
  const [pages, setPages] = useState([]);
  const [items, setItems] = useState([]);
  const [values, setValues] = useState({});
  const viewers = useRef({});

  const addSource = source => {
    viewers.current[source.id] = openPdf(source.bytes);
    setSources(all => [...all, source]);
    setPages(all => [...all, ...source.pages.map((size, index) => ({ key: crypto.randomUUID(), source: source.id, index, ...size, turn: 0 }))]);
  };
  const addFiles = async files => { for (const file of files) addSource(await toSource(file)); };
  const addBlank = () => setPages(all => [...all, { key: crypto.randomUUID(), source: null, index: 0, width: A4[0], height: A4[1], rotate: 0, turn: 0 }]);
  // change : 'remove', 'turn' (un quart de tour) ou -1 / +1 (monter, descendre). Tourner une page garde ce qui est posé dessus
  // à la même place sur la page tournée, pas sur le contenu : on tourne d'abord, on pose ensuite.
  const changePage = (key, change) => {
    if (change === 'remove') {
      setItems(list => list.filter(item => item.page !== key));
      setPages(all => all.filter(page => page.key !== key));
      return;
    }
    setPages(all => {
      if (change === 'turn') return all.map(page => (page.key === key ? { ...page, turn: (page.turn + 90) % 360 } : page));
      const at = all.findIndex(page => page.key === key);
      const to = at + change;
      if (to < 0 || to >= all.length) return all;
      const next = [...all];
      [next[at], next[to]] = [next[to], next[at]];
      return next;
    });
  };
  const reset = () => { viewers.current = {}; setSources([]); setPages([]); setItems([]); setValues({}); };
  const setValue = (source, name, value) => setValues(all => ({ ...all, [source]: { ...all[source], [name]: value } }));
  return {
    sources, pages, items, values, viewer: id => viewers.current[id], addSource, addFiles, addBlank, changePage, reset, setValue,
    addItem: item => setItems(all => [...all, item]),
    updateItem: (id, change) => setItems(all => all.map(item => (item.id === id ? { ...item, ...change } : item))),
    removeItem: id => setItems(all => all.filter(item => item.id !== id)),
    // Change ou retire (null) chaque élément ; sert quand la liste des personnes qui signent change.
    mapItems: change => setItems(all => all.map(change).filter(Boolean)),
  };
}
