import { useEffect, useRef, useState } from 'react';
import { VIEWS, startChapel } from './scene.js';
import './chapel.css';

// /chapelle : la chapelle du premier lieu en 3D, plein écran. La page (three.js) et le modèle (2 Mo) ne se chargent que quand on
// vient ici : la page d'accueil n'en porte que le lien (le pastille « Visite 3D »).
const MODEL = '/chapelle/cappella.glb';

export default function Chapel() {
  const stage = useRef(null);
  const viewer = useRef(null);
  const [progress, setProgress] = useState(0);
  const [state, setState] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    document.title = 'La chapelle en 3D · Chez Marthe';
    let started;
    try {
      started = startChapel(stage.current, {
        model: MODEL,
        onProgress: setProgress,
        onReady: () => { setState('ready'); const start = window.location.hash.slice(1); if (VIEWS[start]) started.goTo(start); },
        onError: () => setState('error'),
      });
    } catch { setState('no-3d'); return undefined; }
    viewer.current = started;
    return () => started.dispose();
  }, [attempt]);
  const go = name => { viewer.current?.goTo(name); history.replaceState(null, '', `#${name}`); };
  return <main className="chapel">
    <div ref={stage} className="chapel-stage" aria-label="La chapelle en 3D : faites glisser pour regarder autour" />
    <div className="chapel-vignette" aria-hidden="true" />
    <a className="chapel-back" href="/">← Chez Marthe</a>
    <div className={`chapel-poster${state === 'ready' ? ' is-gone' : ''}`}>
      <div className="chapel-card">
        <p className="chapel-kicker">VISITE 3D</p>
        <h1>La chapelle</h1>
        {state === 'loading' && <><p>Chargement… (environ 2 Mo)</p><div className="chapel-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><i style={{ width: `${Math.round(progress * 100)}%` }} /></div></>}
        {state === 'error' && <><p>Le modèle n’a pas pu se charger.</p><button type="button" onClick={() => { setState('loading'); setProgress(0); setAttempt(count => count + 1); }}>Réessayer</button></>}
        {state === 'no-3d' && <p>Ce navigateur ne sait pas afficher la 3D (WebGL). Essayez avec un autre navigateur ou un ordinateur.</p>}
      </div>
    </div>
    {state === 'ready' && <div className="chapel-ui">
      <div className="chapel-views">{Object.entries(VIEWS).map(([id, view]) => <button key={id} type="button" onClick={() => go(id)}>{view.label}</button>)}</div>
      <p className="chapel-hint"><span className="chapel-hint-wide">Glissez pour regarder autour · double-cliquez pour avancer · molette pour marcher</span><span className="chapel-hint-touch">Glissez pour regarder · touchez pour avancer</span></p>
    </div>}
  </main>;
}
