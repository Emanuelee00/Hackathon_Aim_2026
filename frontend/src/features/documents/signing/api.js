// Les demandes de signature (backend/features/documents) : côté équipe, puis côté personne qui signe (lien personnel).

async function call(url, options = {}) {
  const response = await fetch(url, options.body ? { ...options, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) } : options).catch(() => null);
  if (!response) throw new Error('Le serveur est injoignable. Réessayez dans un instant.');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Vérifiez les informations et réessayez.');
  return data;
}

// Les octets d'un PDF en base64 (par morceaux : un PDF de plusieurs Mo dépasserait la taille permise d'un seul appel).
export function toBase64(bytes) {
  let text = '';
  for (let start = 0; start < bytes.length; start += 0x8000) text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  return btoa(text);
}

export const listRequests = () => call('/api/documents/signatures');
export const sendRequest = body => call('/api/documents/signatures', { method: 'POST', body });
export const remind = id => call(`/api/documents/signatures/${id}/relance`, { method: 'POST' });
export const cancel = id => call(`/api/documents/signatures/${id}/annuler`, { method: 'POST' });
export const requestPdf = id => `/api/documents/signatures/${id}/document`;

export const readSigning = token => call(`/api/signature/${token}`);
export const signingPdf = token => `/api/signature/${token}/document`;
export const sign = (token, signature) => call(`/api/signature/${token}`, { method: 'POST', body: { signature, consent: true } });
