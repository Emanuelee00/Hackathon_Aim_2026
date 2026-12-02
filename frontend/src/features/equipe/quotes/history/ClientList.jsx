// The suggestions under a field (a native list: the browser shows them while one types).
export default function ClientList({ id, clients, field }) {
  return <datalist id={id}>{clients.filter(client => client[field]).map(client => <option key={`${client.name}-${client[field]}`} value={client[field]}>{field === 'email' ? client.name : client.city}</option>)}</datalist>;
}
