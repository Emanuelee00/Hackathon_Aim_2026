// « Modifier le texte » : retrouver les lignes de texte d'une page PDF (position, taille, police) pour les réécrire. Le texte
// d'origine n'est pas modifié dans le fichier : il est recouvert de la couleur du fond, et la nouvelle ligne est écrite par-dessus,
// dans une police standard proche (sans empattement, avec empattement ou à chasse fixe ; gras, italique).

// Les polices standard des PDF, sûres d'exister partout, et leur équivalent à l'écran.
export const FAMILIES = {
  sans: { label: 'Sans empattement', css: 'Arial, Helvetica, sans-serif', pdf: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'] },
  serif: { label: 'Avec empattement', css: '"Times New Roman", Times, serif', pdf: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'] },
  mono: { label: 'Machine à écrire', css: '"Courier New", Courier, monospace', pdf: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique'] },
};
export const DEFAULT_FONT = { family: 'sans', bold: false, italic: false };
export const pdfFontName = ({ family = 'sans', bold, italic } = DEFAULT_FONT) => FAMILIES[family].pdf[(bold ? 1 : 0) + (italic ? 2 : 0)];
export const cssFont = ({ family = 'sans', bold, italic } = DEFAULT_FONT, size) => `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px ${FAMILIES[family].css}`;

// Le nom d'une police (« ABCDEF+Calibri-BoldItalic », « TimesNewRomanPS-BoldMT »…) → la famille standard la plus proche et son style.
export function fontFromName(name = '', flags = {}) {
  const family = /courier|mono|consol|typewriter/i.test(name) ? 'mono' : /times|serif(?!.*sans)|georgia|garamond|cambria|roman|minion|palatino|book ?antiqua|baskerville/i.test(name) && !/sans/i.test(name) ? 'serif' : 'sans';
  return { family, bold: Boolean(flags.bold) || /bold|black|heavy|semibold|demi|[-,]bd\b/i.test(name), italic: Boolean(flags.italic) || /italic|oblique|[-,]it\b/i.test(name) };
}

// Produit de deux matrices PDF [a b c d e f] (la même chose que pdf.js Util.transform).
export const transform = (m1, m2) => [
  m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
];

// Des morceaux de texte (x, base = ligne de base depuis le haut, largeur, taille, police) → des lignes : les morceaux sur la même
// ligne de base, de taille proche, assez rapprochés. Un grand blanc (colonnes, tabulation) commence une autre ligne.
export function groupLines(runs) {
  const sorted = [...runs].sort((a, b) => a.base - b.base || a.x - b.x);
  const lines = [];
  for (const run of sorted) {
    const line = lines.findLast(one => Math.abs(one.base - run.base) < Math.min(one.size, run.size) * 0.35
      && Math.max(one.size, run.size) / Math.min(one.size, run.size) < 1.3
      && run.x - (one.x + one.w) < run.size * 1.2 && run.x - (one.x + one.w) > -run.size * 0.5);
    if (!line) { lines.push({ ...run, text: run.text }); continue; }
    const gap = run.x - (line.x + line.w);
    const space = gap > run.size * 0.12 && !line.text.endsWith(' ') && !run.text.startsWith(' ') ? ' ' : '';
    line.text += space + run.text;
    line.w = Math.max(line.w, run.x + run.w - line.x);
    line.top = Math.min(line.top, run.top);
    line.bottom = Math.max(line.bottom, run.bottom);
    if (run.text.trim().length > line.mainLength) Object.assign(line, { font: run.font, size: run.size, mainLength: run.text.trim().length });
  }
  return lines.map(({ mainLength, ...line }, index) => ({ ...line, text: line.text.trim(), key: `${index}:${Math.round(line.x)}:${Math.round(line.base)}`, h: line.bottom - line.top }))
    .filter(line => line.text);
}

// Les lignes d'une page, en points depuis le coin haut gauche de la page telle qu'on la voit (tournée de `rotation`).
// Seul le texte horizontal à l'écran est proposé (pas le texte vertical ou en biais).
export async function textLines(doc, index, rotation) {
  const page = await doc.getPage(index + 1);
  const viewport = page.getViewport({ scale: 1, rotation });
  const content = await page.getTextContent();
  const runs = [];
  for (const item of content.items) {
    if (!item.str?.trim()) continue;
    const matrix = transform(viewport.transform, item.transform);
    const size = Math.hypot(matrix[2], matrix[3]);
    if (size < 3 || matrix[0] <= 0 || Math.abs(matrix[1]) > Math.abs(matrix[0]) * 0.02) continue;
    const style = content.styles[item.fontName] || {};
    const loaded = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : null;
    const ascent = style.ascent > 0.5 && style.ascent < 1.2 ? style.ascent : 0.8;
    const descent = style.descent < 0 && style.descent > -0.5 ? style.descent : -0.2;
    runs.push({
      x: matrix[4], base: matrix[5], w: item.width, size, text: item.str,
      top: matrix[5] - size * ascent, bottom: matrix[5] - size * descent,
      font: fontFromName(`${loaded?.name || ''} ${style.fontFamily || ''}`, loaded || {}),
      mainLength: item.str.trim().length,
    });
  }
  return groupLines(runs);
}

const hex = ([r, g, b]) => `#${[r, g, b].map(value => value.toString(16).padStart(2, '0')).join('')}`;

// La couleur du fond autour d'une ligne (la plus fréquente sur son pourtour) et celle de l'écriture (la plus éloignée du fond),
// lues sur la page dessinée à l'écran. `scale` : pixels du canevas par point.
export function sampleColors(canvas, box, scale) {
  const fallback = { ink: '#1a1729', paper: '#ffffff' };
  try {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const left = Math.max(0, Math.floor((box.x - 2) * scale));
    const top = Math.max(0, Math.floor((box.y - 2) * scale));
    const width = Math.min(canvas.width - left, Math.ceil((box.w + 4) * scale));
    const height = Math.min(canvas.height - top, Math.ceil((box.h + 4) * scale));
    if (width < 2 || height < 2) return fallback;
    const { data } = context.getImageData(left, top, width, height);
    const at = (x, y) => { const i = (y * width + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
    const counts = new Map();
    const edge = [];
    for (let x = 0; x < width; x += 1) edge.push(at(x, 0), at(x, height - 1));
    for (let y = 0; y < height; y += 1) edge.push(at(0, y), at(width - 1, y));
    for (const color of edge) { const key = color.map(value => value >> 3).join(); counts.set(key, [(counts.get(key)?.[0] || 0) + 1, color]); }
    const paper = [...counts.values()].sort((a, b) => b[0] - a[0])[0][1];
    let ink = paper;
    let far = 0;
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const color = at(x, y);
        const distance = Math.abs(color[0] - paper[0]) + Math.abs(color[1] - paper[1]) + Math.abs(color[2] - paper[2]);
        if (distance > far) { far = distance; ink = color; }
      }
    }
    return { paper: hex(paper), ink: far > 60 ? hex(ink) : fallback.ink };
  } catch {
    return fallback;
  }
}
