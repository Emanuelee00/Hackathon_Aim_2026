// Un fichier Word, LibreOffice, Excel ou PowerPoint devient un PDF sur le serveur (LibreOffice, backend/features/documents/convert.py).
export const OFFICE = /\.(docx?|odt|rtf|txt|xlsx?|ods|csv|pptx?|odp)$/i;
export const ACCEPT = 'application/pdf,image/*,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.ods,.csv,.ppt,.pptx,.odp';

export async function convertToPdf(file) {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch('/api/documents/convertir', { method: 'POST', body: form }).catch(() => null);
  if (!response) throw new Error('Le serveur est injoignable : la conversion n’a pas pu se faire.');
  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({}));
    throw new Error(`« ${file.name} » : ${typeof detail === 'string' ? detail : 'la conversion en PDF a échoué.'}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}
