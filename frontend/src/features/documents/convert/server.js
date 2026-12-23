// Le serveur sait-il convertir Word, Excel et PowerPoint (LibreOffice) ? Demandé une fois.
let office = null;
export function officeReady() {
  office ??= fetch('/api/documents/convertir').then(response => (response.ok ? response.json() : {}), () => ({})).then(data => data.office === true);
  return office;
}

// Une conversion faite par le serveur (backend/features/documents/convert.py) : le fichier part, le résultat revient.
export async function serverConvert(file, target, password = '') {
  const form = new FormData();
  form.append('file', file);
  form.append('vers', target);
  if (password) form.append('mot_de_passe', password);
  const response = await fetch('/api/documents/convertir', { method: 'POST', body: form }).catch(() => null);
  if (!response) throw new Error('Le serveur est injoignable : la conversion n’a pas pu se faire.');
  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({}));
    throw new Error(`« ${file.name} » : ${typeof detail === 'string' ? detail : 'la conversion a échoué.'}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}
