// The look of a text of the home page, chosen by the team in « Site »: font, size (in points, as in Word), colour, bold, italic.
// Each section keeps them in `styles`: { title: { size: 40, color: '#682a7f' }, items: { title: { … } } } (a list's texts share one
// style). The page draws a text with edit(section, styles, key): its style, and a mark (data-edit) the preview uses to pick it.

export const FONTS = {
  amiamie: { label: 'Amiamie (titres du site)', css: '"Amiamie", "Raleway", sans-serif' },
  round: { label: 'Amiamie arrondie', css: '"Amiamie Round", "Amiamie", sans-serif' },
  raleway: { label: 'Raleway (texte du site)', css: '"Raleway", system-ui, sans-serif' },
  georgia: { label: 'Georgia (avec empattements)', css: 'Georgia, "Times New Roman", serif' },
  arial: { label: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  courier: { label: 'Courier (machine à écrire)', css: '"Courier New", Courier, monospace' },
};

// The site's colours first, then a few neutral ones; any other colour from the picker.
export const COLORS = [
  { value: '#682a7f', label: 'Violet' }, { value: '#f4a6b7', label: 'Rose' }, { value: '#2b1630', label: 'Nuit' },
  { value: '#ffffff', label: 'Blanc' }, { value: '#000000', label: 'Noir' }, { value: '#6b6470', label: 'Gris' },
  { value: '#2f7d6b', label: 'Vert' }, { value: '#1f5ee8', label: 'Bleu' }, { value: '#d8b46a', label: 'Or' },
];

export const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 54, 60, 72, 80, 96];
export const MIN_SIZE = 6;
export const MAX_SIZE = 150;
const HEX = /^#[0-9a-f]{6}$/i;

// The size is the one on a computer screen (1280 px wide). Big titles shrink on a phone so they still fit; text stays readable.
export function fontSize(points) {
  const px = points * (4 / 3);
  if (px <= 22) return `${points}pt`;
  const smallest = Math.max(22, px * 0.5);
  return `clamp(${smallest.toFixed(1)}px, ${(px / 12.8).toFixed(3)}vw, ${px.toFixed(1)}px)`;
}

// The CSS of a chosen look ({} when nothing was chosen).
export function styleOf(look) {
  if (!look || typeof look !== 'object') return {};
  const style = {};
  if (FONTS[look.font]) style.fontFamily = FONTS[look.font].css;
  if (typeof look.size === 'number' && look.size >= MIN_SIZE && look.size <= MAX_SIZE) style.fontSize = fontSize(look.size);
  if (HEX.test(look.color || '')) style.color = look.color;
  if (look.bold === true) style.fontWeight = 800;
  if (look.bold === false) style.fontWeight = 400;
  if (look.italic === true) style.fontStyle = 'italic';
  return style;
}

// Props for the element that draws a text: its look, and where it comes from (« hero.title1 », « involve.items.2.title »).
export function edit(section, styles, key, list) {
  const look = list ? styles?.[list.key]?.[key] : styles?.[key];
  return { 'data-edit': list ? `${section}.${list.key}.${list.index}.${key}` : `${section}.${key}`, style: styleOf(look) };
}

// What the editor shows for a text that has no chosen look: the page's own size (px → pt, to the half point) and colour.
export function measured(computed) {
  const size = Math.round((parseFloat(computed.fontSize) * 0.75) * 2) / 2;
  const rgb = (computed.color.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
  const color = rgb.length === 3 ? `#${rgb.map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}` : '';
  const family = computed.fontFamily.toLowerCase();
  const font = family.startsWith('"amiamie round"') ? 'round' : family.startsWith('"amiamie"') || family.startsWith('amiamie') ? 'amiamie' : family.includes('georgia') ? 'georgia' : family.includes('courier') ? 'courier' : family.startsWith('arial') ? 'arial' : 'raleway';
  return { size, color, font, bold: Number(computed.fontWeight) >= 600, italic: computed.fontStyle === 'italic' };
}
