import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../../auth/api.js';

async function call(path, options) {
  const response = await fetch(`/api/auth/requests${path}`, options);
  if (!response.ok) throw new Error(await errorMessage(response));
  return response.status === 204 ? null : response.json();
}

// Resident and association sign-ups waiting for a team member to open their access; an association is linked to
// its structure (chosen from the list, or new) when its access opens.
export default function useAccessRequests() {
  const [requests, setRequests] = useState([]);
  const [structures, setStructures] = useState([]);
  const [error, setError] = useState('');
  const load = useCallback(() => call('').then(list => { setRequests(list); setError(''); }).catch(failure => setError(failure.message)), []);
  const loadStructures = useCallback(() => fetch('/api/auth/structures').then(response => (response.ok ? response.json() : [])).then(setStructures, () => setStructures([])), []);
  useEffect(() => { loadStructures(); }, [loadStructures]);
  useEffect(() => {
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);
  const approve = (id, choice = {}) => call(`/${id}/approve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(choice) });
  const decide = (id, approved, choice) => (approved ? approve(id, choice) : call(`/${id}`, { method: 'DELETE' }))
    .then(() => { setRequests(current => current.filter(request => request.id !== id)); if (choice?.newStructure) loadStructures(); })
    .catch(failure => setError(failure.message));
  return { requests, structures, error, decide };
}
