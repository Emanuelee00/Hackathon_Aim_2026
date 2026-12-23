import { useEffect, useRef, useState } from 'react';
import { spaceUrl } from '../../../shared/lib/spaces.js';
import { PREVIEW } from '../../public/landing/preview.js';

// La vraie page d'accueil dans un cadre, avec le brouillon de l'éditeur : on voit le changement avant de le publier.
// La page est dessinée à la taille d'un vrai écran (ses hauteurs se règlent sur l'écran), puis réduite pour tenir dans le cadre.
const SCREENS = { ordinateur: { label: 'Ordinateur', width: 1280, height: 800 }, telephone: { label: 'Téléphone', width: 390, height: 780 } };

export default function SitePreview({ content, section, focus, onPick, onMeasured }) {
  const frame = useRef(null);
  const box = useRef(null);
  const [device, setDevice] = useState('ordinateur');
  const [ready, setReady] = useState(false);
  const [room, setRoom] = useState(0);
  const site = spaceUrl(null);
  const origin = new URL(site).origin;
  const send = message => frame.current?.contentWindow?.postMessage({ type: PREVIEW, ...message }, origin);

  // La page du cadre dit quand elle écoute (au premier chargement et à chaque changement d'appareil).
  useEffect(() => {
    const hear = event => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow || event.data?.type !== PREVIEW) return;
      if (event.data.ready) setReady(true);
      if (event.data.pick) onPick?.(event.data.pick);
      if (event.data.measured) onMeasured?.(event.data.measured);
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [origin, onPick, onMeasured]);
  // À chaque changement : le brouillon, puis l'aspect mesuré des textes de la section (pour les réglages « Aa »).
  useEffect(() => { if (ready) { send({ content }); send({ measure: section }); } }, [ready, JSON.stringify(content)]);
  useEffect(() => { if (ready) send({ section, measure: section }); }, [ready, section]);
  useEffect(() => { if (ready) send({ focus }); }, [ready, focus]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const { width, height } = SCREENS[device];
  const scale = room ? Math.min(1, room / width) : 1;
  const choose = next => { if (next !== device) { setReady(false); setDevice(next); } };
  return <aside className="site-preview" aria-label="Aperçu de la page d’accueil">
    <div className="site-preview-head">
      <strong>Aperçu</strong>
      <span>Cliquez sur un texte pour le modifier. Rien n’est publié avant « Enregistrer et publier ».</span>
      <div className="site-preview-devices" role="group" aria-label="Taille de l’écran">
        {Object.entries(SCREENS).map(([id, screen]) => <button key={id} type="button" className={`button button-small ${device === id ? 'button-dark' : 'button-quiet'}`} aria-pressed={device === id} onClick={() => choose(id)}>{screen.label}</button>)}
      </div>
    </div>
    <div className="site-preview-box" ref={box} style={{ height: height * scale }}>
      <iframe key={device} ref={frame} title="Aperçu de la page d’accueil" src={`${site}?apercu`}
        style={{ width, height, transform: `scale(${scale})`, left: Math.max(0, (room - width * scale) / 2) }} />
    </div>
  </aside>;
}
