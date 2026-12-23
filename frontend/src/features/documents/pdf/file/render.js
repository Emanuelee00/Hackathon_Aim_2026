// Montrer les pages à l'écran avec pdf.js (le lecteur PDF de Firefox). Chargé seulement quand on ouvre « Documents ».
let library;

async function pdfjs() {
  if (!library) {
    library = import('pdfjs-dist').then(async lib => {
      lib.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
      return lib;
    });
  }
  return library;
}

// pdf.js garde les octets qu'on lui donne : il reçoit une copie, l'original sert encore à écrire le PDF final.
export async function openPdf(bytes) {
  const { getDocument } = await pdfjs();
  return getDocument({ data: bytes.slice() }).promise;
}

// Dessine une page (tournée de `rotation` degrés au total) dans le canevas, à `width` pixels de large ; renvoie de quoi annuler.
export function drawPage(doc, index, rotation, canvas, width) {
  let task = null;
  let stopped = false;
  (async () => {
    const page = await doc.getPage(index + 1);
    if (stopped) return;
    const base = page.getViewport({ scale: 1, rotation });
    const ratio = window.devicePixelRatio || 1;
    const viewport = page.getViewport({ scale: (width / base.width) * ratio, rotation });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    task = page.render({ canvas, viewport });
    await task.promise.catch(() => {});
  })();
  return () => { stopped = true; task?.cancel(); };
}
